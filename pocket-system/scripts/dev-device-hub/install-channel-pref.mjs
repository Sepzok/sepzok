/**
 * Which install-channel option the device page should select.
 * No query: first listed channel (the bench default).
 * Query present but absent from the catalog: missing, do not snap to another channel.
 *
 * @param {string[]} channelIds
 * @param {string} search location.search, with or without leading ?
 */
export function preferredInstallChannel(channelIds, search) {
  const ids = (channelIds || []).map((id) => String(id || '')).filter(Boolean)
  const raw = String(search || '').replace(/^\?/, '')
  const requested = new URLSearchParams(raw).get('channel')
  if (!requested) {
    return { channelId: ids[0] || '', missing: false }
  }
  if (ids.includes(requested)) {
    return { channelId: requested, missing: false }
  }
  return { channelId: '', missing: true }
}
