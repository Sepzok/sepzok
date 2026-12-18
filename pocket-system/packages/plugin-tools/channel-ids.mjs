/**
 * Current shipping identifiers. Generated documents and on-device readers use these strings.
 * A previous-generation value belongs in assembly channel data, not in this module.
 */

export const RUNTIME_APP_ID = 'app.sepzok.runtime'
export const DEV_SESSION_FILE_NAME = 'dev-session.json'
export const CHANNEL_ID_ENV = 'VITE_CHANNEL_ID'

const STOP_KINDS = new Set(['llm', 'image'])

export function downloadStopAction(kind) {
  if (!STOP_KINDS.has(kind)) throw new Error(`unknown download stop kind ${kind}`)
  return `${RUNTIME_APP_ID}.${kind}.STOP`
}
