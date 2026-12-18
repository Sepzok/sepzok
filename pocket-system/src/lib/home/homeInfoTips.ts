/** Show one short suggestion while the home info bar is idle. */

export const HOME_INFO_TIP_MS = 8000

/** Keep the swipe page label on the home info bar after the finger lifts. */
export const HOME_PAGING_LABEL_LINGER_MS = 2400

export const HOME_INFO_TIP_KEYS = [
  'chrome.home.info.tip.favorite',
  'chrome.home.info.tip.browse',
  'chrome.home.info.tip.scope',
  'chrome.home.info.tip.search',
  'chrome.home.info.tip.holdTalk',
  'chrome.home.info.tip.parked',
  'chrome.home.info.tip.swipe',
] as const

export type HomeInfoTipKey = (typeof HOME_INFO_TIP_KEYS)[number]

export function pickHomeInfoTipStartIndex(
  count = HOME_INFO_TIP_KEYS.length,
  random = Math.random,
): number {
  if (count <= 0) return 0
  return Math.floor(random() * count) % count
}
