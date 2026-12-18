/**
 * Channels that ship points-subscription must embed the real offers client
 * (`/v1/points/offers`), not the kernel Absent stub. Vite aliases are keyed by
 * absolute path; a miss across the sepzok-plugins/src symlink leaves the stub.
 */

export const POINTS_OFFERS_ABSENT_MARKER = 'points subscription plugin is not installed'
export const POINTS_OFFERS_PATH_MARKER = '/v1/points/offers'
export const POINTS_SUBSCRIPTION_PLUGIN_ID = 'points-subscription'

/**
 * @param {string[]} pluginIds
 * @returns {boolean}
 */
export function channelShipsPointsOffers(pluginIds) {
  return Array.isArray(pluginIds) && pluginIds.includes(POINTS_SUBSCRIPTION_PLUGIN_ID)
}

/**
 * @param {string} assetsText concatenated JS (and optionally CSS) from the synced assets tree
 * @param {{ channelId?: string, pluginIds?: string[] }} opts
 * @returns {string[]} failure messages (empty = ok / not applicable)
 */
export function collectPointsOffersAssetFailures(assetsText, opts = {}) {
  const pluginIds = opts.pluginIds
  if (pluginIds != null && !channelShipsPointsOffers(pluginIds)) return []
  if (pluginIds == null && !assetsText.includes('fetchPointsOffers') && !assetsText.includes('QuotaTopUp')) {
    return []
  }
  /** @type {string[]} */
  const failures = []
  const channel = opts.channelId ? ` (channel ${opts.channelId})` : ''
  if (!assetsText.includes(POINTS_OFFERS_PATH_MARKER)) {
    failures.push(
      `points-subscription assets missing ${POINTS_OFFERS_PATH_MARKER}${channel} — kernel pointsOffers was not aliased to the plugin client`,
    )
  }
  if (assetsText.includes(POINTS_OFFERS_ABSENT_MARKER)) {
    failures.push(
      `points-subscription assets still embed Absent stub (${POINTS_OFFERS_ABSENT_MARKER})${channel}`,
    )
  }
  return failures
}
