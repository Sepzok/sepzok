/** Query flag: open a single light app in the host for the DSH desktop runtime pane. */
export const DSH_DESKTOP_RUN_QUERY = 'pocket-dsh-run'

/** Query flag: open Studio / create process for one light app (DSH overlay iframe). */
export const DSH_DESKTOP_STUDIO_QUERY = 'pocket-dsh-studio'

/** Query flag: host home icon grid inside the DSH phone frame (real web home, not letter stubs). */
export const DSH_DESKTOP_HOME_QUERY = 'pocket-dsh-home'

/**
 * Query flag: full host DesktopCompositor inside the DSH Sepzok desktop view
 * (same grid as macOS native / `?pocket-desktop-grid=1`).
 */
export const DSH_DESKTOP_DESKTOP_QUERY = 'pocket-dsh-desktop'

/** Query flag: cloud app list for Sepzok「云端」folder left rail. */
export const DSH_DESKTOP_MINE_RAIL_QUERY = 'pocket-dsh-mine-rail'

/** Query flag: cloud start guide (local/server prompts) for Sepzok「云端」admin tab. */
export const DSH_DESKTOP_MINE_ADMIN_QUERY = 'pocket-dsh-mine-admin'

/** Query flag: linked app / nearby list for Sepzok「互联」left rail. */
export const DSH_DESKTOP_LINKED_RAIL_QUERY = 'pocket-dsh-linked-rail'

/** Query flag: mine devices + other-peer link for Sepzok「互联」admin tab. */
export const DSH_DESKTOP_LINKED_ADMIN_QUERY = 'pocket-dsh-linked-admin'

/** Query flag: DEV lab for DSH「随造节点」SaasView (e2e / illustrated docs). */
export const DSH_SAAS_LAB_QUERY = 'pocket-saas-lab'

function readQueryAppId(
  key: string,
  search = typeof location !== 'undefined' ? location.search : '',
): string | null {
  try {
    const id = new URLSearchParams(search).get(key)
    const trimmed = typeof id === 'string' ? id.trim() : ''
    return trimmed || null
  } catch {
    return null
  }
}

export function readDshDesktopRunAppId(
  search = typeof location !== 'undefined' ? location.search : '',
): string | null {
  return readQueryAppId(DSH_DESKTOP_RUN_QUERY, search)
}

export function readDshDesktopStudioAppId(
  search = typeof location !== 'undefined' ? location.search : '',
): string | null {
  return readQueryAppId(DSH_DESKTOP_STUDIO_QUERY, search)
}

export function isDshDesktopRunBoot(
  search = typeof location !== 'undefined' ? location.search : '',
): boolean {
  return Boolean(readDshDesktopRunAppId(search))
}

export function isDshDesktopStudioBoot(
  search = typeof location !== 'undefined' ? location.search : '',
): boolean {
  return Boolean(readDshDesktopStudioAppId(search))
}

function isTruthyQueryFlag(
  key: string,
  search = typeof location !== 'undefined' ? location.search : '',
): boolean {
  try {
    const raw = new URLSearchParams(search).get(key)
    if (raw == null) return false
    const v = raw.trim().toLowerCase()
    return v === '' || v === '1' || v === 'true' || v === 'yes'
  } catch {
    return false
  }
}

export function isDshDesktopHomeBoot(
  search = typeof location !== 'undefined' ? location.search : '',
): boolean {
  return isTruthyQueryFlag(DSH_DESKTOP_HOME_QUERY, search)
}

export function isDshDesktopDesktopBoot(
  search = typeof location !== 'undefined' ? location.search : '',
): boolean {
  return isTruthyQueryFlag(DSH_DESKTOP_DESKTOP_QUERY, search)
}

export function isDshDesktopMineRailBoot(
  search = typeof location !== 'undefined' ? location.search : '',
): boolean {
  return isTruthyQueryFlag(DSH_DESKTOP_MINE_RAIL_QUERY, search)
}

export function isDshDesktopMineAdminBoot(
  search = typeof location !== 'undefined' ? location.search : '',
): boolean {
  return isTruthyQueryFlag(DSH_DESKTOP_MINE_ADMIN_QUERY, search)
}

export function isDshDesktopLinkedRailBoot(
  search = typeof location !== 'undefined' ? location.search : '',
): boolean {
  return isTruthyQueryFlag(DSH_DESKTOP_LINKED_RAIL_QUERY, search)
}

export function isDshDesktopLinkedAdminBoot(
  search = typeof location !== 'undefined' ? location.search : '',
): boolean {
  return isTruthyQueryFlag(DSH_DESKTOP_LINKED_ADMIN_QUERY, search)
}

export function isDshSaasLabBoot(
  search = typeof location !== 'undefined' ? location.search : '',
): boolean {
  return isTruthyQueryFlag(DSH_SAAS_LAB_QUERY, search)
}

/**
 * DSH plugin iframes that can show LinkedHomePanel (rail, admin, phone home,
 * desktop compositor). Probe web `/__sepzok_replica` when no SepzokMac bridge.
 * When replica is unavailable, Linked uses the DSH empty state (need-desktop
 * test id) — not library.runStore.unavailable.
 */
export function isDshDesktopLinkedHostBoot(
  search = typeof location !== 'undefined' ? location.search : '',
): boolean {
  return (
    isDshDesktopLinkedRailBoot(search) ||
    isDshDesktopLinkedAdminBoot(search) ||
    isDshDesktopHomeBoot(search) ||
    isDshDesktopDesktopBoot(search)
  )
}
