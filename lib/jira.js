/**
 * Jira Server REST API v2 client for the Jira panel bundle.
 *
 * Only the calls the panel needs exist here: the signed-in account, one saved
 * filter's JQL, a JQL issue search page, one issue with its comments and
 * available transitions, and the two write calls — adding a comment and
 * applying a transition. Personal access tokens travel in the Authorization
 * header and never enter a response body or a log line.
 */

/** Site the connect form starts from; empty so no customer instance is baked in. */
export const DEFAULT_SITE = ''

/** The list JQL used while the user has pasted nothing. */
export const DEFAULT_JQL = 'assignee = currentUser() ORDER BY updated DESC'

/** Prefix of every Jira Server REST endpoint this bundle calls. */
const API = '/rest/api/2'

/** How long one Jira request may take before it is cancelled. */
const REQUEST_TIMEOUT_MS = 20_000

/** Fields the list rows draw. */
const LIST_FIELDS = 'summary,status,priority,updated,assignee,issuetype,project'

/** Fields the detail view draws. */
const DETAIL_FIELDS = 'summary,description,status,priority,updated,created,assignee,reporter,issuetype,project,labels,attachment'

/** Comments read per request; the panel shows the latest page of a long thread. */
const COMMENTS_PER_PAGE = 100

/** A request Jira refused, a request that never arrived, or input this bundle refused. */
export class JiraFailure extends Error {
  /**
   * @param {string} code machine-readable reason the browser localizes.
   * @param {string} message human-readable explanation.
   * @param {number} [status] HTTP status when Jira answered at all.
   * @param {Record<string, unknown>} [details] extra data for the panel, never a secret.
   */
  constructor(code, message, status, details) {
    super(message)
    this.name = 'JiraFailure'
    this.code = code
    if (status !== undefined) this.status = status
    if (details !== undefined) this.details = details
  }
}

/**
 * Reject input this bundle cannot use.
 * @param {string} message user-facing reason.
 * @returns {JiraFailure} the failure to throw.
 */
function invalid(message) {
  return new JiraFailure('invalid-input', message)
}

/**
 * Read a string field of a Jira object without trusting its type.
 * @param {unknown} value candidate field.
 * @returns {string} the string, or an empty one.
 */
function text(value) {
  return typeof value === 'string' ? value : ''
}

/**
 * Normalize a Jira timestamp into an ISO instant the browser parses everywhere.
 *
 * Jira Server writes offsets without a colon (`+0800`), which not every
 * JavaScript engine accepts, so the offset gains its colon before parsing.
 * @param {unknown} value candidate timestamp.
 * @returns {string} ISO instant, the original text when unreadable, or an empty string.
 */
function isoDate(value) {
  const raw = text(value).trim()
  if (raw === '') return ''
  const normalized = raw.replace(/([+-]\d{2})(\d{2})$/, '$1:$2')
  const millis = Date.parse(normalized)
  return Number.isFinite(millis) ? new Date(millis).toISOString() : raw
}

/**
 * Whether a host name names this machine, where plain HTTP is acceptable.
 * @param {string} hostname parsed URL host name.
 * @returns {boolean} true for a loopback name or address.
 */
function isLoopbackHost(hostname) {
  const lowered = hostname.toLowerCase()
  return lowered === 'localhost'
    || lowered.endsWith('.localhost')
    || lowered === '::1'
    || lowered === '[::1]'
    || /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(lowered)
}

/**
 * Normalize the Jira site address a user typed.
 *
 * `jira.example.com` gains `https://`; a remote site must use HTTPS because the
 * personal access token travels in a header; a trailing slash and any query,
 * fragment, or embedded credentials are dropped. A context path is kept, since
 * Jira Server is often served under one.
 * @param {unknown} raw form value.
 * @returns {string} `origin` plus optional context path, without a trailing slash.
 */
export function normalizeSite(raw) {
  const value = typeof raw === 'string' ? raw.trim() : ''
  if (value === '') throw invalid('Enter the Jira site address.')
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`
  let url
  try {
    url = new URL(withScheme)
  } catch {
    throw invalid('The Jira site address is not a valid URL.')
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw invalid('The Jira site address must use https.')
  }
  if (url.protocol === 'http:' && !isLoopbackHost(url.hostname)) {
    throw invalid('A remote Jira site must use https so the token is not sent in plain text.')
  }
  const contextPath = url.pathname.replace(/\/+$/, '')
  url.search = ''
  url.hash = ''
  url.username = ''
  url.password = ''
  return `${url.origin}${contextPath}`
}

/**
 * Normalize a personal access token from the connection form.
 *
 * A token is a single opaque header value: surrounding whitespace and a pasted
 * `Bearer ` prefix are removed, and whitespace or control characters inside it
 * are refused because no HTTP header can carry them.
 * @param {unknown} raw form value.
 * @returns {string} the token to send and store.
 */
export function normalizePat(raw) {
  const trimmed = typeof raw === 'string' ? raw.trim() : ''
  if (trimmed === '') throw invalid('Enter a Jira personal access token.')
  const value = trimmed.replace(/^bearer\s+/i, '')
  if (value === '') throw invalid('Enter a Jira personal access token.')
  if (value.length > 4096) throw invalid('The personal access token is too long.')
  if (/[\s\u0000-\u001f\u007f]/.test(value)) {
    throw invalid('The personal access token contains characters a header cannot carry.')
  }
  return value
}

/**
 * Validate and normalize one issue key such as `ABC-123`.
 * @param {unknown} raw request value.
 * @returns {string} the key, trimmed.
 */
export function normalizeIssueKey(raw) {
  const value = typeof raw === 'string' ? raw.trim() : ''
  if (!/^[A-Za-z][A-Za-z0-9_]*-[0-9]{1,9}$/.test(value)) throw invalid('The issue key is not valid.')
  // Jira keys are upper case in every address and listing; normalize a typed or
  // pasted lower-case key so the same issue is one address.
  return value.toUpperCase()
}

/**
 * Validate one transition id from the issue's available transitions.
 * @param {unknown} raw request value.
 * @returns {string} the numeric id as text.
 */
export function normalizeTransitionId(raw) {
  const value = typeof raw === 'string' ? raw.trim() : ''
  if (!/^[0-9]{1,9}$/.test(value)) throw invalid('Choose an available transition.')
  return value
}

/**
 * Map a Jira status into what the panel draws.
 * @param {unknown} status Jira status object.
 * @returns {{name: string, category: string}} name and Jira's own category key.
 */
function mapStatus(status) {
  const record = status !== null && typeof status === 'object' ? status : {}
  return {
    name: text(record.name),
    category: text(record.statusCategory?.key),
  }
}

/**
 * Map a Jira priority into what the panel draws.
 * @param {unknown} priority Jira priority object.
 * @returns {{name: string} | null} the priority, or null when the issue has none.
 */
function mapPriority(priority) {
  return priority !== null && typeof priority === 'object' ? { name: text(priority.name) } : null
}

/**
 * Map a Jira user into the display name the panel shows.
 * @param {unknown} user Jira user object.
 * @returns {string} the display name, or an empty string.
 */
function displayNameOf(user) {
  return user !== null && typeof user === 'object' ? text(user.displayName) : ''
}

/**
 * Map a Jira issue into the small record the browser draws.
 * @param {unknown} issue Jira issue object.
 * @returns {Record<string, unknown>} the issue record.
 */
export function mapIssue(issue) {
  const record = issue !== null && typeof issue === 'object' ? issue : {}
  const fields = record.fields !== null && typeof record.fields === 'object' ? record.fields : {}
  const project = fields.project !== null && typeof fields.project === 'object' ? fields.project : {}
  const issueType = fields.issuetype !== null && typeof fields.issuetype === 'object' ? fields.issuetype : {}
  return {
    key: text(record.key),
    summary: text(fields.summary),
    status: mapStatus(fields.status),
    priority: mapPriority(fields.priority),
    updated: isoDate(fields.updated),
    created: isoDate(fields.created),
    assignee: displayNameOf(fields.assignee),
    reporter: displayNameOf(fields.reporter),
    issuetype: text(issueType.name),
    project: { key: text(project.key), name: text(project.name) },
    description: text(fields.description),
    labels: Array.isArray(fields.labels) ? fields.labels.filter(label => typeof label === 'string').slice(0, 50) : [],
    attachments: Array.isArray(fields.attachment)
      ? fields.attachment
          .map(attachment => {
            const record = attachment !== null && typeof attachment === 'object' ? attachment : {}
            return {
              id: text(record.id),
              filename: text(record.filename),
              mimeType: text(record.mimeType),
              size: Number.isFinite(Number(record.size)) ? Number(record.size) : 0,
              created: isoDate(record.created),
              author: displayNameOf(record.author),
            }
          })
          .filter(attachment => attachment.id !== '' && attachment.filename !== '')
      : [],
  }
}

/**
 * Map a Jira comment into what the panel draws.
 * @param {unknown} comment Jira comment object.
 * @returns {Record<string, unknown>} the comment record.
 */
function mapComment(comment) {
  const record = comment !== null && typeof comment === 'object' ? comment : {}
  return {
    id: text(record.id),
    author: displayNameOf(record.author),
    created: isoDate(record.created),
    updated: isoDate(record.updated),
    body: text(record.body),
    bodyHtml: text(record.renderedBody),
  }
}

/**
 * Compose Jira's error text from the shapes Jira Server and Jira Cloud return.
 * @param {unknown} data parsed error body.
 * @returns {string} the joined messages, or an empty string.
 */
function errorTextOf(data) {
  const record = data !== null && typeof data === 'object' ? data : {}
  const parts = []
  if (Array.isArray(record.errorMessages)) {
    for (const message of record.errorMessages) if (typeof message === 'string' && message.trim() !== '') parts.push(message.trim())
  }
  if (record.errors !== null && typeof record.errors === 'object' && !Array.isArray(record.errors)) {
    for (const [field, message] of Object.entries(record.errors)) {
      if (typeof message === 'string' && message.trim() !== '') parts.push(`${field}: ${message.trim()}`)
    }
  }
  if (parts.length === 0 && typeof record.message === 'string' && record.message.trim() !== '') parts.push(record.message.trim())
  return parts.join('; ')
}

/**
 * Turn one non-success Jira answer into a failure the browser localizes.
 * @param {number} status HTTP status.
 * @param {unknown} data parsed body, when there was one.
 * @param {string} raw body text, when it was not JSON.
 * @returns {JiraFailure} the failure to throw.
 */
function httpFailure(status, data, raw) {
  const detail = errorTextOf(data) || raw.trim().slice(0, 300)
  if (status === 401) {
    return new JiraFailure('unauthorized', detail === '' ? 'Jira refused the token (HTTP 401).' : `Jira refused the token (HTTP 401): ${detail}`, status)
  }
  if (status === 403) {
    return new JiraFailure('forbidden', detail === '' ? 'Jira refused the request (HTTP 403).' : `Jira refused the request (HTTP 403): ${detail}`, status)
  }
  if (status === 404) {
    return new JiraFailure('not-found', detail === '' ? 'Jira could not find that item (HTTP 404).' : detail, status)
  }
  return new JiraFailure('jira', `Jira answered HTTP ${status}${detail === '' ? '.' : `: ${detail}`}`, status)
}

/**
 * Run one authenticated Jira request and parse its JSON answer.
 * @param {{siteUrl: string, pat: string}} connection stored connection.
 * @param {string} path REST path beginning with `/rest/api/2`.
 * @param {RequestInit} init method, body, and extra headers.
 * @param {AbortSignal} [signal] caller cancellation.
 * @returns {Promise<unknown>} parsed JSON, or null for an empty body.
 */
async function request(connection, path, init, signal) {
  const controller = new AbortController()
  const timer = setTimeout(() => { controller.abort() }, REQUEST_TIMEOUT_MS)
  const abort = () => { controller.abort() }
  if (signal !== undefined) {
    if (signal.aborted) controller.abort()
    else signal.addEventListener('abort', abort, { once: true })
  }
  let response
  let body
  try {
    response = await fetch(`${connection.siteUrl}${path}`, {
      ...init,
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        accept: 'application/json',
        authorization: `Bearer ${connection.pat}`,
        ...(init.body === undefined ? {} : { 'content-type': 'application/json' }),
        ...init.headers,
      },
    })
    body = await response.text()
  } catch (error) {
    if (error !== null && typeof error === 'object' && error.name === 'AbortError') {
      if (signal?.aborted === true) throw new JiraFailure('cancelled', 'The request was cancelled.')
      throw new JiraFailure('timeout', `The Jira server did not answer within ${REQUEST_TIMEOUT_MS / 1000} seconds.`)
    }
    throw new JiraFailure('network', `Could not reach ${connection.siteUrl}: ${error instanceof Error ? error.message : String(error)}`)
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
  }
  let data = null
  if (body !== '') {
    try {
      data = JSON.parse(body)
    } catch {
      data = null
    }
  }
  if (!response.ok) throw httpFailure(response.status, data, body)
  if (body.trim() !== '' && data === null) {
    // A 2xx page that is not JSON is what an SSO login page looks like: the
    // token was not accepted by the reverse proxy, not by the REST API.
    throw new JiraFailure(
      'jira',
      `Jira answered with a non-JSON page (HTTP ${response.status}); the token may be refused or the site may have redirected to a login page.`,
      response.status,
    )
  }
  return data
}

/**
 * Read what the signed-in account is, which also proves the stored token still works.
 * @param {{siteUrl: string, pat: string}} connection stored connection.
 * @param {AbortSignal} [signal] caller cancellation.
 * @returns {Promise<{name: string, displayName: string, key: string}>} the account.
 */
export async function readMyself(connection, signal) {
  const data = await request(connection, `${API}/myself`, {}, signal)
  if (data === null || typeof data !== 'object') throw new JiraFailure('jira', 'Jira returned no account information.')
  const record = /** @type {Record<string, unknown>} */ (data)
  return {
    name: text(record.name),
    displayName: text(record.displayName) || text(record.name),
    key: text(record.key),
  }
}

/**
 * Read the option lists the filter bar offers: projects, issue types, statuses,
 * and priorities of the connected site.
 * @param {{siteUrl: string, pat: string}} connection stored connection.
 * @param {AbortSignal} [signal] caller cancellation.
 * @returns {Promise<Record<string, unknown>>} the option lists, sorted for display.
 */
export async function readFilterMetadata(connection, signal) {
  const [projects, issueTypes, statuses, priorities] = await Promise.all([
    request(connection, `${API}/project`, {}, signal),
    request(connection, `${API}/issuetype`, {}, signal),
    request(connection, `${API}/status`, {}, signal),
    request(connection, `${API}/priority`, {}, signal),
  ])
  const list = value => (Array.isArray(value) ? value : [])
  const byName = (left, right) => text(left.name).localeCompare(text(right.name))
  return {
    projects: list(projects)
      .map(project => ({ key: text(project.key), name: text(project.name) }))
      .filter(project => project.key !== '')
      .sort((left, right) => left.key.localeCompare(right.key)),
    issueTypes: list(issueTypes)
      .map(type => ({ name: text(type.name), subtask: type.subtask === true }))
      .filter(type => type.name !== '')
      .sort(byName),
    statuses: list(statuses)
      .map(status => ({ name: text(status.name) }))
      .filter(status => status.name !== '')
      .sort(byName),
    priorities: list(priorities)
      .map(priority => ({ name: text(priority.name) }))
      .filter(priority => priority.name !== '')
      .sort(byName),
  }
}

/**
 * Read one saved filter's name and JQL.
 * @param {{siteUrl: string, pat: string}} connection stored connection.
 * @param {string} id numeric filter id.
 * @param {AbortSignal} [signal] caller cancellation.
 * @returns {Promise<{id: string, name: string, jql: string}>} the filter.
 */
export async function readFilter(connection, id, signal) {
  const data = await request(connection, `${API}/filter/${encodeURIComponent(id)}`, {}, signal)
  if (data === null || typeof data !== 'object') throw new JiraFailure('jira', 'Jira returned no filter.')
  const record = /** @type {Record<string, unknown>} */ (data)
  const jql = text(record.jql).trim()
  if (jql === '') throw new JiraFailure('invalid-input', 'The saved filter holds no JQL.')
  return {
    id: text(record.id) || id,
    name: text(record.name) || text(record.id) || id,
    jql,
  }
}

/**
 * Read one page of a JQL search.
 * @param {{siteUrl: string, pat: string}} connection stored connection.
 * @param {string} jql the query to run.
 * @param {number} startAt zero-based first issue.
 * @param {number} maxResults page size.
 * @param {AbortSignal} [signal] caller cancellation.
 * @returns {Promise<{issues: Record<string, unknown>[], total: number, startAt: number, maxResults: number}>} the page.
 */
export async function searchIssues(connection, jql, startAt, maxResults, signal) {
  const params = new URLSearchParams({
    jql,
    startAt: String(startAt),
    maxResults: String(maxResults),
    fields: LIST_FIELDS,
  })
  const data = await request(connection, `${API}/search?${params.toString()}`, {}, signal)
  if (data === null || typeof data !== 'object') throw new JiraFailure('jira', 'Jira returned no search result.')
  const record = /** @type {Record<string, unknown>} */ (data)
  const issues = Array.isArray(record.issues) ? record.issues : []
  const total = Number(record.total)
  return {
    issues: issues.map(issue => mapIssue(issue)),
    total: Number.isFinite(total) ? total : issues.length,
    startAt: Number.isFinite(Number(record.startAt)) ? Number(record.startAt) : startAt,
    maxResults: Number.isFinite(Number(record.maxResults)) ? Number(record.maxResults) : maxResults,
  }
}

/**
 * Read one issue with the fields the detail view draws.
 * @param {{siteUrl: string, pat: string}} connection stored connection.
 * @param {string} key issue key.
 * @param {AbortSignal} [signal] caller cancellation.
 * @returns {Promise<Record<string, unknown>>} the issue.
 */
export async function readIssue(connection, key, signal) {
  const data = await request(
    connection,
    `${API}/issue/${encodeURIComponent(key)}?fields=${DETAIL_FIELDS}&expand=renderedFields`,
    {},
    signal,
  )
  if (data === null || typeof data !== 'object') throw new JiraFailure('jira', 'Jira returned no issue.')
  const issue = mapIssue(data)
  const record = /** @type {Record<string, unknown>} */ (data)
  const rendered = record.renderedFields !== null && typeof record.renderedFields === 'object'
    ? /** @type {Record<string, unknown>} */ (record.renderedFields)
    : {}
  issue.descriptionHtml = text(rendered.description)
  return issue
}

/**
 * Read the latest page of one issue's comments, which is the end of a long thread.
 * @param {{siteUrl: string, pat: string}} connection stored connection.
 * @param {string} key issue key.
 * @param {AbortSignal} [signal] caller cancellation.
 * @returns {Promise<{comments: Record<string, unknown>[], total: number, omitted: number}>} the page.
 */
export async function readComments(connection, key, signal) {
  const base = `${API}/issue/${encodeURIComponent(key)}/comment`
  const first = await request(connection, `${base}?startAt=0&maxResults=${COMMENTS_PER_PAGE}&expand=renderedBody`, {}, signal)
  const firstRecord = first !== null && typeof first === 'object' ? /** @type {Record<string, unknown>} */ (first) : {}
  const firstComments = Array.isArray(firstRecord.comments) ? firstRecord.comments : []
  const total = Number.isFinite(Number(firstRecord.total)) ? Number(firstRecord.total) : firstComments.length
  if (total <= COMMENTS_PER_PAGE) {
    return { comments: firstComments.map(comment => mapComment(comment)), total, omitted: Math.max(0, total - firstComments.length) }
  }
  const startAt = Math.max(0, total - COMMENTS_PER_PAGE)
  const last = await request(connection, `${base}?startAt=${startAt}&maxResults=${COMMENTS_PER_PAGE}&expand=renderedBody`, {}, signal)
  const lastRecord = last !== null && typeof last === 'object' ? /** @type {Record<string, unknown>} */ (last) : {}
  const lastComments = Array.isArray(lastRecord.comments) ? lastRecord.comments : firstComments
  return {
    comments: lastComments.map(comment => mapComment(comment)),
    total,
    omitted: Math.max(0, total - lastComments.length),
  }
}

/**
 * Read the transitions the current account may apply to one issue.
 * @param {{siteUrl: string, pat: string}} connection stored connection.
 * @param {string} key issue key.
 * @param {AbortSignal} [signal] caller cancellation.
 * @returns {Promise<{id: string, name: string, to: {name: string, category: string}}[]>} available transitions.
 */
export async function readTransitions(connection, key, signal) {
  const data = await request(connection, `${API}/issue/${encodeURIComponent(key)}/transitions`, {}, signal)
  const record = data !== null && typeof data === 'object' ? /** @type {Record<string, unknown>} */ (data) : {}
  const transitions = Array.isArray(record.transitions) ? record.transitions : []
  return transitions
    .map(transition => {
      const entry = transition !== null && typeof transition === 'object' ? transition : {}
      return {
        id: text(entry.id),
        name: text(entry.name),
        to: mapStatus(entry.to),
      }
    })
    .filter(transition => transition.id !== '' && transition.name !== '')
}

/**
 * Add one comment to an issue.
 * @param {{siteUrl: string, pat: string}} connection stored connection.
 * @param {string} key issue key.
 * @param {string} body comment text, sent as Jira wiki markup.
 * @param {AbortSignal} [signal] caller cancellation.
 * @returns {Promise<{id: string}>} the created comment's id.
 */
export async function addComment(connection, key, body, signal) {
  const data = await request(connection, `${API}/issue/${encodeURIComponent(key)}/comment`, {
    method: 'POST',
    body: JSON.stringify({ body }),
  }, signal)
  const record = data !== null && typeof data === 'object' ? /** @type {Record<string, unknown>} */ (data) : {}
  return { id: text(record.id) }
}

/**
 * Apply one available transition to an issue.
 * @param {{siteUrl: string, pat: string}} connection stored connection.
 * @param {string} key issue key.
 * @param {string} transitionId id from {@link readTransitions}.
 * @param {AbortSignal} [signal] caller cancellation.
 * @returns {Promise<{applied: boolean}>} whether Jira accepted the transition.
 */
export async function applyTransition(connection, key, transitionId, signal) {
  await request(connection, `${API}/issue/${encodeURIComponent(key)}/transitions`, {
    method: 'POST',
    body: JSON.stringify({ transition: { id: transitionId } }),
  }, signal)
  return { applied: true }
}
