import { buildRunUrl } from './bridgeClient.ts'
import { t } from './i18n.ts'
import type { OpenRightTabResult } from './safeOpenRightTab.ts'

/** Rightbar tab kind — peer of 详情 / Files / Terminal. */
export const LIGHT_APP_RUN_TAB_KIND = 'sepzok-light-app-run'
export const LIGHT_APP_RUN_TAB_ID = 'sepzok-dsh-desktop/light-app-run'

export function lightAppRunTabDefinition() {
  return {
    id: LIGHT_APP_RUN_TAB_ID,
    kind: LIGHT_APP_RUN_TAB_KIND,
    priority: 'extension',
    title: () => t('tab.run'),
    guide: [],
  }
}

export function appIdFromRunParams(
  params: Record<string, unknown> | null | undefined,
): string | null {
  if (!params || typeof params !== 'object') return null
  const raw = params.appId
  if (typeof raw !== 'string') return null
  const id = raw.trim()
  return id || null
}

export function runUrlForAppId(appId: string): string {
  return buildRunUrl(appId)
}

type OpenRunTab = (appId: string, title?: string) => Promise<OpenRightTabResult>

let openRunTabImpl: OpenRunTab | null = null

export function setLightAppRunTabOpener(fn: OpenRunTab | null): void {
  openRunTabImpl = fn
}

/** Open (or focus) the 运行 rightbar tab for an app. Never throws. */
export function openLightAppRunTab(
  appId: string,
  title?: string,
): Promise<OpenRightTabResult> {
  const id = String(appId || '').trim()
  if (!id) {
    return Promise.resolve({ ok: false, error: 'missing app id' })
  }
  if (!openRunTabImpl) {
    return Promise.resolve({ ok: false, error: 'run tab opener unset' })
  }
  return openRunTabImpl(id, typeof title === 'string' ? title.trim() : undefined)
}

export function titleFromRunParams(
  params: Record<string, unknown> | null | undefined,
): string {
  if (!params || typeof params !== 'object') return ''
  const raw = params.title
  return typeof raw === 'string' ? raw.trim() : ''
}
