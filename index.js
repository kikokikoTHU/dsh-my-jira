/**
 * Jira panel bundle - host half.
 *
 * Owns one exact Fetch route inside the shared `/api` channel. The browser
 * half of this package posts a small JSON request to it, and every Jira call
 * runs here over the Jira Server REST API v2 with the personal access token
 * kept in the DSH credential store. The route is registered for the plugin's
 * lifetime, so unloading the bundle removes it with the panel.
 */
import { readFileSync } from 'node:fs'
import { JiraFailure, normalizeIssueKey, readComments, readIssue } from './lib/jira.js'
import { RPC_PATH, handleRpc } from './lib/rpc.js'
import { readConnection } from './lib/connection.js'

/** Largest request body the panel may post. */
const MAX_BODY_BYTES = 64 * 1024

/** Exact Fetch route the panel's inline images and attachment downloads load from. */
const ATTACHMENT_PATH = '/api/dsh-my-jira/attachment'

/** Name of the bundled analysis skill, which the panel's prompt tells the agent to load. */
const SKILL_NAME = 'jira-issue-analysis'

/** One-line description of the bundled analysis skill. */
const SKILL_DESCRIPTION = 'Analyze a Jira issue from its key: pull live details, assess impact, reproduce it, locate the likely cause, and propose a fix without modifying Jira.'

/** When the bundled analysis skill applies. */
const SKILL_WHEN = 'Use when the user asks to analyze, triage, reproduce, or propose a fix for a Jira issue, or when an issue snapshot is pasted into the conversation.'

/**
 * Read the bundled skill body. The Markdown file carries frontmatter for readers;
 * the registry takes the description and title as separate fields, so the body
 * is what registration needs.
 * @returns {string} the body, or an empty string when the file is missing.
 */
function readSkillBody() {
  try {
    const text = readFileSync(new URL('./skills/jira-issue-analysis/SKILL.md', import.meta.url), 'utf8')
    return text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '').trim()
  } catch {
    return ''
  }
}

/**
 * Format one issue and its latest comments as the text the `jira_issue` tool returns.
 * @param {object} credentials host credential service.
 * @param {unknown} rawKey issue key from the tool call.
 * @param {unknown} commentLimit recent comments the caller asked for.
 * @param {AbortSignal} signal caller cancellation.
 * @returns {Promise<string>} the issue as Markdown.
 */
async function issueToolText(credentials, rawKey, commentLimit, signal) {
  const key = normalizeIssueKey(rawKey)
  const connection = await readConnection(credentials)
  if (connection === undefined) throw new JiraFailure('not-connected', 'Connect Jira in the Jira panel first.')
  const issue = await readIssue(connection, key, signal)
  const comments = await readComments(connection, key, signal).catch(() => null)
  const requested = Number.isSafeInteger(commentLimit) && Number(commentLimit) >= 0
    ? Math.min(Number(commentLimit), 50)
    : 10
  const lines = []
  lines.push(`# ${issue.key}: ${issue.summary}`)
  lines.push(`Status: ${issue.status?.name ?? ''} | Type: ${issue.issuetype || '-'} | Priority: ${issue.priority?.name ?? '-'}`)
  lines.push(`Assignee: ${issue.assignee || '-'} | Reporter: ${issue.reporter || '-'} | Updated: ${issue.updated || '-'}`)
  lines.push(`URL: ${connection.siteUrl}/browse/${issue.key}`)
  lines.push('', '## Description', issue.description || '(no description)')
  const list = comments !== null && Array.isArray(comments.comments) ? comments.comments : []
  if (list.length > 0) {
    const shown = list.slice(-Math.max(1, requested))
    lines.push('', `## Comments (latest ${shown.length} of ${comments.total ?? list.length})`)
    shown.forEach(comment => {
      lines.push(`- ${comment.author || 'unknown'} (${comment.created || ''}): ${comment.body}`)
    })
  }
  if (Array.isArray(issue.attachments) && issue.attachments.length > 0) {
    lines.push('', '## Attachments')
    issue.attachments.forEach(attachment => {
      lines.push(`- ${attachment.filename} (id ${attachment.id}, ${attachment.mimeType || 'unknown type'}, ${attachment.size} bytes)`)
    })
  }
  return lines.join('\n')
}

/**
 * Build one JSON response that no cache may keep.
 * @param {number} status HTTP status.
 * @param {unknown} value response body.
 * @returns {Response} the response.
 */
function json(status, value) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

/**
 * Turn a thrown value into the error shape the panel reads.
 * @param {unknown} error thrown value.
 * @returns {{code: string, message: string, details?: unknown}} machine code and readable text.
 */
function failureOf(error) {
  if (error instanceof JiraFailure) {
    return error.details === undefined
      ? { code: error.code, message: error.message }
      : { code: error.code, message: error.message, details: error.details }
  }
  return { code: 'jira-failed', message: error instanceof Error ? error.message : String(error) }
}

/**
 * Create the one route this bundle registers.
 *
 * The shared `/api` handler admits only the owner and applies the browser
 * source checks before dispatch, so this handler answers panel requests only.
 * @param {object} ctx host plugin context.
 * @returns {object} the route.
 */
function createRoute(ctx, config) {
  return {
    path: RPC_PATH,
    methods: ['POST'],
    requestBody: 'buffered',
    async fetch(request) {
      const declared = request.headers.get('content-length')
      if (declared !== null && Number(declared) > MAX_BODY_BYTES) {
        return json(413, { ok: false, error: { code: 'too-large', message: 'The request is too large.' } })
      }
      let body
      try {
        body = await request.json()
      } catch {
        return json(400, { ok: false, error: { code: 'invalid-input', message: 'The request body is not valid JSON.' } })
      }
      if (body === null || typeof body !== 'object' || Array.isArray(body)) {
        return json(400, { ok: false, error: { code: 'invalid-input', message: 'The request body must be an object.' } })
      }
      try {
        const value = await handleRpc(ctx.credentials, body, request.signal, config)
        return json(200, { ok: true, value })
      } catch (error) {
        return json(200, { ok: false, error: failureOf(error) })
      }
    },
  }
}

/**
 * Create the attachment route: inline images and downloads stream from Jira
 * through the host with the stored token, so the browser never needs it.
 * @param {object} ctx host plugin context.
 * @returns {object} the route.
 */
function createAttachmentRoute(ctx) {
  return {
    path: ATTACHMENT_PATH,
    methods: ['GET'],
    requestBody: 'buffered',
    async fetch(request) {
      const url = new URL(request.url)
      const id = url.searchParams.get('id') ?? ''
      if (!/^[0-9]{1,20}$/.test(id)) {
        return new Response('bad attachment id', { status: 400 })
      }
      const connection = await readConnection(ctx.credentials)
      if (connection === undefined) {
        return new Response('not connected', { status: 400 })
      }
      const download = url.searchParams.get('download') === '1'
      const rawName = url.searchParams.get('name') ?? 'attachment'
      const name = rawName.replace(/[^\w.\- ]+/g, '_').slice(0, 120) || 'attachment'
      let upstream
      try {
        // Jira Server serves attachment bytes under /secure/attachment; the REST
        // v2 content route answers 404 on some installations even though the
        // attachment exists, so the URL Jira puts in rendered HTML is the one.
        upstream = await fetch(`${connection.siteUrl}/secure/attachment/${id}/${encodeURIComponent(rawName || 'attachment')}`, {
          headers: { authorization: `Bearer ${connection.pat}` },
          redirect: 'follow',
        })
      } catch {
        return new Response('attachment unavailable', { status: 502 })
      }
      if (!upstream.ok) {
        return new Response('attachment unavailable', { status: 502 })
      }
      const headers = new Headers()
      headers.set('content-type', upstream.headers.get('content-type') ?? 'application/octet-stream')
      headers.set('content-disposition', `${download ? 'attachment' : 'inline'}; filename="${name}"`)
      headers.set('cache-control', 'private, max-age=300')
      return new Response(upstream.body, { status: 200, headers })
    },
  }
}

/** Host services the panel's route needs before it can serve. */
export const inject = ['connection', 'credentials']

/**
 * Mount the bundle: register the browser RPC route for as long as this plugin
 * is loaded, so unloading it removes the route with the panel.
 * @param {object} ctx host context providing Connection and Credentials.
 */
export function apply(ctx, config) {
  ctx.effect(() => ctx.connection.fetch.register(createRoute(ctx, config ?? {})), 'dsh-my-jira: Jira RPC route')
  ctx.effect(() => ctx.connection.fetch.register(createAttachmentRoute(ctx)), 'dsh-my-jira: attachment route')

  ctx.inject(['tools'], (sub) => {
    sub.effect(() => sub.tools.register({
      name: 'jira_issue',
      description: 'Read one Jira issue from the connected Jira Server: summary, description, comments and attachment list. Read-only.',
      parameters: {
        type: 'object',
        properties: {
          key: { type: 'string', description: 'Issue key such as PROJ-123.' },
          comments: { type: 'integer', description: 'How many recent comments to include, 0 to 50. Defaults to 10.' },
        },
        required: ['key'],
        additionalProperties: false,
      },
      output: {
        schema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] },
        render(args, value) {
          return [{
            type: 'text',
            text: value !== null && typeof value === 'object' && typeof value.text === 'string' ? value.text : '',
          }]
        },
      },
      async execute(args, exec) {
        const input = args !== null && typeof args === 'object' ? args : {}
        return { text: await issueToolText(ctx.credentials, input.key, input.comments, exec.signal) }
      },
    }), 'dsh-my-jira: jira_issue tool')
  })

  const skillBody = readSkillBody()
  if (skillBody !== '') {
    ctx.inject(['skills'], (sub) => {
      sub.effect(() => sub.skills.register({
        name: SKILL_NAME,
        description: SKILL_DESCRIPTION,
        whenToUse: SKILL_WHEN,
        content: skillBody,
        source: 'runtime',
        invocation: { modelInvocable: true, userInvocable: true },
      }), 'dsh-my-jira: jira-issue-analysis skill')
    })
  }
}
