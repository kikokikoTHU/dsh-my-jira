/**
 * The Jira connection record this bundle owns in the DSH credential store.
 *
 * A personal access token has no ambient fallback, so it lives in one stored
 * credential record addressed by an owner scope and an id. The record is the
 * only durable thing the panel keeps: the site address and the token. Nothing
 * is written to disk here, and no value is ever returned to the browser.
 */

/** Owner scope of this bundle's record, under which the payload format is ours. */
const SCOPE = 'dsh-my-jira'

/** The one record this bundle addresses. */
const ID = 'connection'

/** Address of the stored connection record: `<scope>/<id>`. */
export const CREDENTIAL_KEY = `${SCOPE}/${ID}`

/**
 * Read the stored connection.
 * @param {object} credentials host credential service.
 * @returns {Promise<{siteUrl: string, pat: string} | undefined>} the connection, or undefined while unset.
 */
export async function readConnection(credentials) {
  const record = await credentials.readRecord(CREDENTIAL_KEY)
  if (record === undefined || record.kind !== 'grant') return undefined
  const payload = record.payload
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) return undefined
  const siteUrl = typeof payload.siteUrl === 'string' ? payload.siteUrl : ''
  const pat = typeof payload.pat === 'string' ? payload.pat : ''
  if (siteUrl === '' || pat === '') return undefined
  return { siteUrl, pat }
}

/**
 * Replace the stored connection with the one the user just confirmed.
 *
 * `modifyRecord` is the credential store's only record write path; returning
 * the new record always overwrites the previous site and token, which is what
 * lets the connection form also rotate an expired token.
 * @param {object} credentials host credential service.
 * @param {{siteUrl: string, pat: string}} connection verified connection.
 * @returns {Promise<void>} resolves after the record is written.
 */
export async function saveConnection(credentials, connection) {
  await credentials.modifyRecord(CREDENTIAL_KEY, async () => ({
    kind: 'grant',
    payload: { siteUrl: connection.siteUrl, pat: connection.pat },
  }))
}
