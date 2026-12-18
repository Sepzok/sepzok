/** postMessage contract: DSH phone-frame home iframe → SepzokScopeView parent. */

export const DSH_HOME_MESSAGE_SOURCE = 'sepzok-dsh-home' as const

export type DshHomeOpenMessage = {
  source: typeof DSH_HOME_MESSAGE_SOURCE
  type: 'open'
  appId: string
}

export type DshHomeOpenMineCloudMessage = {
  source: typeof DSH_HOME_MESSAGE_SOURCE
  type: 'open-mine-cloud'
}

/** Desktop phone Edit →「我的」3栏 and select this light app (mid chat = AI). */
export type DshHomeSelectMineAppMessage = {
  source: typeof DSH_HOME_MESSAGE_SOURCE
  type: 'select-mine-app'
  appId: string
}

export function isDshHomeOpenMessage(data: unknown): data is DshHomeOpenMessage {
  if (!data || typeof data !== 'object') return false
  const row = data as Record<string, unknown>
  return (
    row.source === DSH_HOME_MESSAGE_SOURCE &&
    row.type === 'open' &&
    typeof row.appId === 'string' &&
    Boolean(row.appId.trim())
  )
}

export function isDshHomeOpenMineCloudMessage(
  data: unknown,
): data is DshHomeOpenMineCloudMessage {
  if (!data || typeof data !== 'object') return false
  const row = data as Record<string, unknown>
  return (
    row.source === DSH_HOME_MESSAGE_SOURCE && row.type === 'open-mine-cloud'
  )
}

export function isDshHomeSelectMineAppMessage(
  data: unknown,
): data is DshHomeSelectMineAppMessage {
  if (!data || typeof data !== 'object') return false
  const row = data as Record<string, unknown>
  return (
    row.source === DSH_HOME_MESSAGE_SOURCE &&
    row.type === 'select-mine-app' &&
    typeof row.appId === 'string' &&
    Boolean(row.appId.trim())
  )
}

export function postDshHomeOpen(appId: string, target: Window | null = window.parent): void {
  const id = String(appId || '').trim()
  if (!id || !target || target === window) return
  const message: DshHomeOpenMessage = {
    source: DSH_HOME_MESSAGE_SOURCE,
    type: 'open',
    appId: id,
  }
  target.postMessage(message, '*')
}

/** Plugin home: jump to「我的服务」3栏 (left cloud apps / mid chat / right admin). */
export function postDshOpenMineCloud(
  target: Window | null = typeof window !== 'undefined' ? window.parent : null,
): void {
  if (!target) return
  try {
    if (typeof window !== 'undefined' && target === window) return
  } catch {
    /* non-browser */
  }
  const message: DshHomeOpenMineCloudMessage = {
    source: DSH_HOME_MESSAGE_SOURCE,
    type: 'open-mine-cloud',
  }
  target.postMessage(message, '*')
}

/** Desktop Edit: open「我的」3栏 and select the light app for AI chat. */
export function postDshHomeSelectMineApp(
  appId: string,
  target: Window | null = typeof window !== 'undefined' ? window.parent : null,
): void {
  const id = String(appId || '').trim()
  if (!id || !target) return
  try {
    if (typeof window !== 'undefined' && target === window) return
  } catch {
    /* non-browser */
  }
  const message: DshHomeSelectMineAppMessage = {
    source: DSH_HOME_MESSAGE_SOURCE,
    type: 'select-mine-app',
    appId: id,
  }
  target.postMessage(message, '*')
}
