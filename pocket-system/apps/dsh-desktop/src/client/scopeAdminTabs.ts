import { buildLinkedAdminUrl, buildMineAdminUrl } from './bridgeClient.ts'
import { t } from './i18n.ts'
import type { OpenRightTabResult } from './safeOpenRightTab.ts'

/** Rightbar: 「我的」— 本人设备 + 汇合服务（kind id 保持 cloud-admin 以免打散已开 tab）. */
export const CLOUD_ADMIN_TAB_KIND = 'sepzok-cloud-admin'
export const CLOUD_ADMIN_TAB_ID = 'sepzok-dsh-desktop/cloud-admin'
export const MINE_ADMIN_TAB_KIND = CLOUD_ADMIN_TAB_KIND
export const MINE_ADMIN_TAB_ID = CLOUD_ADMIN_TAB_ID

/** Rightbar: 别人互联（配对 / 目录）；本人设备在设置，不进此 tab. */
export const LINKED_ADMIN_TAB_KIND = 'sepzok-linked-admin'
export const LINKED_ADMIN_TAB_ID = 'sepzok-dsh-desktop/linked-admin'

/** @deprecated alias */
export const MINE_CLOUD_ADMIN_TAB_KIND = CLOUD_ADMIN_TAB_KIND
/** @deprecated alias */
export const MINE_CLOUD_ADMIN_TAB_ID = CLOUD_ADMIN_TAB_ID

export function cloudAdminTabDefinition() {
  return {
    id: CLOUD_ADMIN_TAB_ID,
    kind: CLOUD_ADMIN_TAB_KIND,
    priority: 'extension',
    title: () => t('tab.mine'),
    guide: [],
  }
}

export function mineAdminTabDefinition() {
  return cloudAdminTabDefinition()
}

export function linkedAdminTabDefinition() {
  return {
    id: LINKED_ADMIN_TAB_ID,
    kind: LINKED_ADMIN_TAB_KIND,
    priority: 'extension',
    title: () => t('tab.linked'),
    guide: [],
  }
}

/** @deprecated */
export function mineCloudAdminTabDefinition() {
  return cloudAdminTabDefinition()
}

export function cloudAdminUrl(): string {
  return buildMineAdminUrl()
}

export function linkedAdminUrl(): string {
  return buildLinkedAdminUrl()
}

type OpenTab = () => Promise<OpenRightTabResult>

let openCloudImpl: OpenTab | null = null
let openLinkedImpl: OpenTab | null = null

export function setCloudAdminTabOpener(fn: OpenTab | null): void {
  openCloudImpl = fn
}

export function setLinkedAdminTabOpener(fn: OpenTab | null): void {
  openLinkedImpl = fn
}

export function openCloudAdminTab(): Promise<OpenRightTabResult> {
  if (!openCloudImpl) {
    return Promise.resolve({ ok: false, error: 'cloud admin tab opener unset' })
  }
  return openCloudImpl()
}

export function openLinkedAdminTab(): Promise<OpenRightTabResult> {
  if (!openLinkedImpl) {
    return Promise.resolve({ ok: false, error: 'linked admin tab opener unset' })
  }
  return openLinkedImpl()
}

/** @deprecated */
export function setMineCloudAdminTabOpener(fn: OpenTab | null): void {
  setCloudAdminTabOpener(fn)
}

/** @deprecated */
export function openMineCloudAdminTab(): void {
  openCloudAdminTab()
}

export function mineAdminUrl(): string {
  return cloudAdminUrl()
}
