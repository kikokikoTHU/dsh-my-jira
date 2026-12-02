/**
 * Operations behind the Jira panel's browser RPC route.
 *
 * One function per request the panel can make. Each returns a plain JSON value
 * the browser draws, or throws a {@link JiraFailure} the route turns into
 * `{ok: false, error: {code, message}}`. The personal access token is read from
 * the credential store per operation and never leaves this module.
 */
import {
  DEFAULT_JQL,
  DEFAULT_SITE,
  JiraFailure,
  addComment,
  applyTransition,
  normalizeIssueKey,
  normalizePat,
  normalizeSite,
  normalizeTransitionId,
  readComments,
  readFilter,
  readFilterMetadata,
  readIssue,
  readMyself,
  readTransitions,
  searchIssues,
} from './jira.js'
import { readConnection, saveConnection } from './connection.js'

/** Exact Fetch route the browser half posts to, inside the shared `/api` channel. */
export const RPC_PATH = '/api/dsh-my-jira/rpc'

/** Issues read per search page. */
const PAGE_SIZE = 50

/** Highest comment length Jira Server accepts for one comment. */
const MAX_COMMENT_CHARS = 32_767

/** A filter id beyond this is not a Jira filter this bundle asked for. */
const FILTER_ID_PATTERN = /^[0-9]{1,12}$/

/**
 * Read the stored connection or explain that none exists.
 * @param {object} credentials host credential service.
 * @returns {Promise<{siteUrl: string, pat: string}>} the stored connection.
 */
async function requireConnection(credentials) {
  const connection = await readConnection(credentials)
  if (connection === undefined) throw new JiraFailure('not-connected', 'Connect a Jira site first.')
  return connection
}

/**
 * Quote one JQL value, escaping backslashes and double quotes so a name from
 * the filter bar cannot change the query's structure.
 * @param {string} value raw value.
 * @returns {string} the quoted JQL literal.
 */
function jqlValue(value) {
  return `"${String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
}

/**
 * Compose the JQL of the panel's structured filters. Empty lists are ignored;
 * an empty assignee means every account; with no conditions at all the panel
 * falls back to the current user's issues.
 * @param {unknown} raw filter object from the panel.
 * @returns {string} the query, ordered newest first.
 */
function buildFilterJql(raw) {
  const filters = raw !== null && typeof raw === 'object' ? raw : {}
  const listOf = value => (Array.isArray(value)
    ? value.filter(item => typeof item === 'string' && item.trim() !== '').map(item => item.trim())
    : [])
  const parts = []
  const projects = listOf(filters.projects)
  if (projects.length > 0) parts.push(`project in (${projects.map(jqlValue).join(', ')})`)
  const issueTypes = listOf(filters.issueTypes)
  if (issueTypes.length > 0) parts.push(`issuetype in (${issueTypes.map(jqlValue).join(', ')})`)
  const statuses = listOf(filters.statuses)
  if (statuses.length > 0) parts.push(`status in (${statuses.map(jqlValue).join(', ')})`)
  const priorities = listOf(filters.priorities)
  if (priorities.length > 0) parts.push(`priority in (${priorities.map(jqlValue).join(', ')})`)
  const assignee = typeof filters.assignee === 'string' ? filters.assignee.trim() : ''
  if (assignee === 'currentUser') parts.push('assignee = currentUser()')
  else if (assignee !== '' && assignee !== 'all') parts.push(`assignee = ${jqlValue(assignee)}`)
  const search = typeof filters.text === 'string' ? filters.text.trim() : ''
  if (search !== '') parts.push(`text ~ ${jqlValue(search)}`)
  if (parts.length === 0) parts.push('assignee = currentUser()')
  return `${parts.join(' AND ')} ORDER BY updated DESC`
}

/**
 * Read the option lists and account the filter bar draws.
 * @param {object} credentials host credential service.
 * @param {AbortSignal} signal caller cancellation.
 * @returns {Promise<Record<string, unknown>>} account plus projects, issue types, statuses, priorities.
 */
async function meta(credentials, signal) {
  const connection = await requireConnection(credentials)
  const account = await readMyself(connection, signal)
  const metadata = await readFilterMetadata(connection, signal)
  return { account, ...metadata }
}

/**
 * Read the panel's opening state: whether a connection exists and which account it speaks for.
 * @param {object} credentials host credential service.
 * @param {AbortSignal} signal caller cancellation.
 * @returns {Promise<Record<string, unknown>>} connection state for the panel.
 */
/**
 * The default JQL configured for this profile, or an empty string.
 * @param {unknown} config the plugin row's config.
 * @returns {string} the configured query, trimmed.
 */
function defaultJqlOf(config) {
  return config !== null && typeof config === 'object' && typeof config.defaultJql === 'string'
    ? config.defaultJql.trim()
    : ''
}

async function status(credentials, signal, config) {
  const connection = await readConnection(credentials)
  if (connection === undefined) {
    return { configured: false, defaultSite: DEFAULT_SITE, defaultJql: defaultJqlOf(config) }
  }
  try {
    const account = await readMyself(connection, signal)
    return { configured: true, siteUrl: connection.siteUrl, account, defaultJql: defaultJqlOf(config) }
  } catch (error) {
    if (error instanceof JiraFailure && (error.code === 'unauthorized' || error.code === 'forbidden')) {
      // The stored token is refused: the panel reopens its connection form with
      // the site it already knows instead of pretending nothing is configured.
      throw new JiraFailure('invalid-credentials', 'The stored Jira token is no longer accepted.', error.status, {
        siteUrl: connection.siteUrl,
      })
    }
    throw error
  }
}

/**
 * Verify a newly entered site and token, then store them.
 * @param {object} credentials host credential service.
 * @param {Record<string, unknown>} body request input.
 * @param {AbortSignal} signal caller cancellation.
 * @returns {Promise<Record<string, unknown>>} the confirmed connection state.
 */
async function connect(credentials, body, signal, config) {
  const siteUrl = normalizeSite(body.siteUrl)
  const pat = normalizePat(body.pat)
  const connection = { siteUrl, pat }
  // Verify before storing, so a wrong token never replaces a working one.
  const account = await readMyself(connection, signal)
  try {
    await saveConnection(credentials, connection)
  } catch (error) {
    throw new JiraFailure('credentials-failed', error instanceof Error ? error.message : String(error))
  }
  return { configured: true, siteUrl, account, defaultJql: defaultJqlOf(config) }
}

/**
 * Extract a saved filter id from a pasted filter address, or a bare id.
 *
 * The panel's filter box accepts a JQL string, a saved filter's browser URL
 * (`.../issues/?filter=12345`), or the filter id alone. Anything else is JQL.
 * @param {string} raw trimmed filter box value.
 * @returns {string | undefined} the filter id, when the value names one.
 */
function filterIdOf(raw) {
  const fromUrl = /[?&](?:filter|filterId)=([0-9]{1,12})(?:&|$)/.exec(raw)
  if (fromUrl !== null) return fromUrl[1]
  return FILTER_ID_PATTERN.test(raw) ? raw : undefined
}

/**
 * Resolve what the user pasted into a concrete JQL query and a display name.
 * @param {{siteUrl: string, pat: string}} connection stored connection.
 * @param {string} raw the filter box value.
 * @param {AbortSignal} signal caller cancellation.
 * @returns {Promise<{jql: string, filterName: string | null}>} the effective query.
 */
async function resolveQuery(connection, raw, signal, config) {
  const value = raw.trim()
  if (value === '') {
    const configured = defaultJqlOf(config)
    return { jql: configured !== '' ? configured : DEFAULT_JQL, filterName: null }
  }
  const filterId = filterIdOf(value)
  if (filterId === undefined) return { jql: value, filterName: null }
  const filter = await readFilter(connection, filterId, signal)
  return { jql: filter.jql, filterName: filter.name }
}

/**
 * List one page of issues for the panel's current query.
 * @param {object} credentials host credential service.
 * @param {Record<string, unknown>} body request input.
 * @param {AbortSignal} signal caller cancellation.
 * @returns {Promise<Record<string, unknown>>} the query and its page.
 */
async function search(credentials, body, signal, config) {
  const connection = await requireConnection(credentials)
  let jql
  let filterName = null
  const explicitJql = typeof body.jql === 'string' ? body.jql.trim() : ''
  if (explicitJql !== '') {
    // A page beyond the first repeats the effective JQL instead of re-resolving
    // the pasted filter, so one query keeps one meaning while it pages.
    jql = explicitJql
    filterName = typeof body.filterName === 'string' && body.filterName !== '' ? body.filterName : null
  } else if (body.filters !== undefined && body.filters !== null && typeof body.filters === 'object') {
    // The structured filter bar sends its state instead of a JQL string; the
    // host composes the query so one spelling of the rules lives here.
    jql = buildFilterJql(body.filters)
  } else {
    const resolved = await resolveQuery(connection, typeof body.query === 'string' ? body.query : '', signal, config)
    jql = resolved.jql
    filterName = resolved.filterName
  }
  const startAt = Number.isSafeInteger(body.startAt) && Number(body.startAt) > 0 ? Math.min(Number(body.startAt), 5000) : 0
  const page = await searchIssues(connection, jql, startAt, PAGE_SIZE, signal)
  return { jql, filterName, ...page }
}

/**
 * Read one issue with its comments and available transitions.
 * @param {object} credentials host credential service.
 * @param {Record<string, unknown>} body request input.
 * @param {AbortSignal} signal caller cancellation.
 * @returns {Promise<Record<string, unknown>>} the issue, its comments, and its transitions.
 */
async function issue(credentials, body, signal) {
  const connection = await requireConnection(credentials)
  const key = normalizeIssueKey(body.key)
  return readIssue(connection, key, signal)
}

/**
 * Read the latest comments of one issue.
 * @param {object} credentials host credential service.
 * @param {Record<string, unknown>} body request input.
 * @param {AbortSignal} signal caller cancellation.
 * @returns {Promise<Record<string, unknown>>} the comment page and how many older ones it omits.
 */
async function comments(credentials, body, signal) {
  const connection = await requireConnection(credentials)
  return readComments(connection, normalizeIssueKey(body.key), signal)
}

/**
 * Read the transitions one account may apply to one issue.
 * @param {object} credentials host credential service.
 * @param {Record<string, unknown>} body request input.
 * @param {AbortSignal} signal caller cancellation.
 * @returns {Promise<Record<string, unknown>[]>} available transitions.
 */
async function transitions(credentials, body, signal) {
  const connection = await requireConnection(credentials)
  return readTransitions(connection, normalizeIssueKey(body.key), signal)
}

/**
 * Add one comment to one issue.
 * @param {object} credentials host credential service.
 * @param {Record<string, unknown>} body request input.
 * @param {AbortSignal} signal caller cancellation.
 * @returns {Promise<Record<string, unknown>>} the created comment's id.
 */
async function comment(credentials, body, signal) {
  const connection = await requireConnection(credentials)
  const key = normalizeIssueKey(body.key)
  const text = typeof body.body === 'string' ? body.body.trim() : ''
  if (text === '') throw new JiraFailure('invalid-input', 'The comment is empty.')
  if (text.length > MAX_COMMENT_CHARS) {
    throw new JiraFailure('invalid-input', `A comment may hold at most ${MAX_COMMENT_CHARS} characters.`)
  }
  return addComment(connection, key, text, signal)
}

/**
 * Apply one available transition to one issue.
 * @param {object} credentials host credential service.
 * @param {Record<string, unknown>} body request input.
 * @param {AbortSignal} signal caller cancellation.
 * @returns {Promise<Record<string, unknown>>} whether Jira accepted it.
 */
async function transition(credentials, body, signal) {
  const connection = await requireConnection(credentials)
  const key = normalizeIssueKey(body.key)
  const id = normalizeTransitionId(body.transitionId)
  return applyTransition(connection, key, id, signal)
}

/**
 * Dispatch one panel request.
 * @param {object} credentials host credential service.
 * @param {Record<string, unknown>} body request input carrying `op`.
 * @param {AbortSignal} signal caller cancellation.
 * @returns {Promise<unknown>} the operation's JSON value.
 */
export async function handleRpc(credentials, body, signal, config) {
  const op = typeof body.op === 'string' ? body.op : ''
  switch (op) {
    case 'status': return status(credentials, signal, config)
    case 'connect': return connect(credentials, body, signal, config)
    case 'meta': return meta(credentials, signal)
    case 'search': return search(credentials, body, signal, config)
    case 'issue': return issue(credentials, body, signal)
    case 'comments': return comments(credentials, body, signal)
    case 'transitions': return transitions(credentials, body, signal)
    case 'comment': return comment(credentials, body, signal)
    case 'transition': return transition(credentials, body, signal)
    default: throw new JiraFailure('invalid-input', 'Unknown operation.')
  }
}
