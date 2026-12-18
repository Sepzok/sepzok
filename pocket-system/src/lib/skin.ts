import type {
  BuiltinSkinId,
  HomePresetId,
  SkinId,
  SkinShellNav,
  UserSkinRecord,
} from '../types.ts'
import {
  injectUserSkinStyle,
  type HostTokens,
  validateHostTokens,
} from './hostTokens.ts'
import { collatorLocale, t } from './i18n/runtime.ts'
import { applyHostAppearance, themeColorForScheme } from './hostAppearance.ts'
import { pushNativeSystemUi } from './systemUiSync.ts'
import { resolveShellTabs, type ShellNavConfig } from './shellNav.ts'
import { hostStorageGet, hostStorageRemove, hostStorageSet } from './hostStorage.ts'
import { rewriteOfficialAppId } from './officialAppIds.ts'
import { SKIN_STORAGE_KEY } from './storageKeys.ts'

export type { SkinId, BuiltinSkinId }

export { SKIN_STORAGE_KEY }
export const SKIN_FOUC_KEY = 'sepzok.skin.fouc.v1'
export const SKIN_CHANGE_EVENT = 'sepzap-skin-change'
/** Factory default: logo brand (cobalt) light. Dark via display mode → cobalt-dark. */
export const DEFAULT_SKIN_ID: SkinId = 'cobalt'

export interface SkinMeta {
  id: SkinId
  label: string
  description: string
  /**
   * Legacy pairing / FOUC / atomic scene seed default — not a runtime lock.
   * Free-mix uses LayoutId + SkinId independently; user skins omit this.
   */
  homePresetId?: HomePresetId
  /** Legacy paired home app id (migration / seeds); appearance select does not switch home. */
  homeAppId: string
  colorScheme: 'light' | 'dark'
  themeColor: string
  kind: 'builtin' | 'user'
  hostTokens?: HostTokens
  /** Optional host bottom tabs; omit → DEFAULT_SHELL_TABS. Nav belongs to layout axis. */
  nav?: SkinShellNav
}

/** Builtin catalog: id-only display fields; UI resolves via skinLabel / skinDescription. */
export const SKIN_CATALOG: readonly SkinMeta[] = [
  {
    id: 'plain',
    label: 'plain',
    description: '',
    homePresetId: 'home-v1',
    homeAppId: 'sepzok-home-v1',
    colorScheme: 'light',
    themeColor: '#f2f2f7',
    kind: 'builtin',
  },
  {
    id: 'plain-dark',
    label: 'plain-dark',
    description: '',
    homePresetId: 'home-v1',
    homeAppId: 'sepzok-home-v1',
    colorScheme: 'dark',
    themeColor: '#000000',
    kind: 'builtin',
  },
  {
    id: 'hum',
    label: 'hum',
    description: '',
    homePresetId: 'home-v1',
    homeAppId: 'sepzok-home-v1',
    colorScheme: 'light',
    themeColor: '#ededed',
    kind: 'builtin',
  },
  {
    id: 'cobalt',
    label: 'cobalt',
    description: '',
    homePresetId: 'home-v2',
    homeAppId: 'sepzok-home-v2',
    colorScheme: 'light',
    themeColor: '#f3f6fb',
    kind: 'builtin',
  },
  {
    id: 'cobalt-dark',
    label: 'cobalt-dark',
    description: '',
    homePresetId: 'home-v2',
    homeAppId: 'sepzok-home-v2',
    colorScheme: 'dark',
    themeColor: '#0b1220',
    kind: 'builtin',
  },
  {
    id: 'editorial',
    label: 'editorial',
    description: '',
    homePresetId: 'home-v3',
    homeAppId: 'sepzok-home-v3',
    colorScheme: 'light',
    themeColor: '#fafaf8',
    kind: 'builtin',
  },
  {
    id: 'bloom',
    label: 'bloom',
    description: '',
    homePresetId: 'home-v4',
    homeAppId: 'sepzok-home-v4',
    colorScheme: 'dark',
    themeColor: '#2a221c',
    kind: 'builtin',
  },
  {
    id: 'terminal',
    label: 'terminal',
    description: '',
    homePresetId: 'home-v5',
    homeAppId: 'sepzok-home-v5',
    colorScheme: 'light',
    themeColor: '#f7f7f8',
    kind: 'builtin',
  },
  {
    id: 'terminal-dark',
    label: 'terminal-dark',
    description: '',
    homePresetId: 'home-v6',
    homeAppId: 'sepzok-home-v6',
    colorScheme: 'dark',
    themeColor: '#0b1210',
    kind: 'builtin',
  },
] as const

const BUILTIN_SKIN_MSG_KEY: Record<BuiltinSkinId, string> = {
  plain: 'plain',
  'plain-dark': 'plainDark',
  hum: 'hum',
  cobalt: 'cobalt',
  'cobalt-dark': 'cobaltDark',
  editorial: 'editorial',
  bloom: 'bloom',
  terminal: 'terminal',
  'terminal-dark': 'terminalDark',
}

/** Localized display label for a skin (builtin via chrome.skin.*; user as stored). */
export function skinLabel(id: SkinId): string {
  if (isBuiltinSkinId(id)) {
    return t(`chrome.skin.${BUILTIN_SKIN_MSG_KEY[id]}.label`)
  }
  return tryGetSkinMeta(id)?.label ?? id
}

/** Localized description for a skin (builtin via chrome.skin.*; user as stored). */
export function skinDescription(id: SkinId): string {
  if (isBuiltinSkinId(id)) {
    return t(`chrome.skin.${BUILTIN_SKIN_MSG_KEY[id]}.description`)
  }
  return tryGetSkinMeta(id)?.description ?? ''
}

const BUILTIN_IDS = new Set<string>(SKIN_CATALOG.map((s) => s.id))

const PRESET_TO_SKIN: Record<HomePresetId, BuiltinSkinId> = {
  'home-v1': 'hum',
  'home-v2': 'cobalt',
  'home-v3': 'editorial',
  'home-v4': 'bloom',
  'home-v5': 'terminal',
  'home-v6': 'terminal-dark',
}

/** First catalog hit wins so light packs are not overwritten by *-dark twins. */
const HOME_APP_TO_SKIN: Record<string, BuiltinSkinId> = (() => {
  const out: Record<string, BuiltinSkinId> = {}
  for (const s of SKIN_CATALOG) {
    if (!(s.homeAppId in out)) out[s.homeAppId] = s.id as BuiltinSkinId
  }
  return out
})()

/** In-memory user skin registry (hydrated from IDB). */
const userSkinCache = new Map<string, SkinMeta>()

export function isBuiltinSkinId(value: unknown): value is BuiltinSkinId {
  return typeof value === 'string' && BUILTIN_IDS.has(value)
}

export function isUserSkinId(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith('user_') && value.length > 5
}

/** True for builtin catalog ids or user_… ids (even if not yet in cache). */
export function isSkinId(value: unknown): value is SkinId {
  return isBuiltinSkinId(value) || isUserSkinId(value)
}

export function userSkinRecordToMeta(record: UserSkinRecord): SkinMeta {
  return {
    id: record.id,
    label: record.label,
    description: record.description,
    homeAppId: record.homeAppId,
    colorScheme: record.colorScheme,
    themeColor: record.themeColor,
    kind: 'user',
    hostTokens: validateHostTokens(record.hostTokens),
    nav: record.nav,
  }
}

/**
 * @deprecated Prefer `resolveActiveShellNav` from `layout.ts` — host bottom tabs
 * follow the active **layout**, not the appearance skin.
 */
export function resolveSkinShellNav(skinId?: SkinId | null): ShellNavConfig {
  const id = skinId ?? loadSkinId()
  const meta = tryGetSkinMeta(id)
  return { tabs: resolveShellTabs(meta?.nav) }
}

export function setUserSkinCache(records: UserSkinRecord[]): void {
  userSkinCache.clear()
  for (const r of records) {
    try {
      userSkinCache.set(r.id, userSkinRecordToMeta(r))
    } catch {
      /* skip corrupt rows in cache; activate will re-validate */
    }
  }
}

export function upsertUserSkinCache(record: UserSkinRecord): SkinMeta {
  const meta = userSkinRecordToMeta(record)
  userSkinCache.set(record.id, meta)
  return meta
}

export function removeUserSkinCache(id: string): void {
  userSkinCache.delete(id)
}

export function listCachedUserSkins(): SkinMeta[] {
  return [...userSkinCache.values()].sort((a, b) =>
    a.label.localeCompare(b.label, collatorLocale()),
  )
}

export function listAllSkinMetas(): SkinMeta[] {
  return [...SKIN_CATALOG, ...listCachedUserSkins()]
}

export function getSkinMeta(id: SkinId): SkinMeta {
  if (isBuiltinSkinId(id)) {
    const hit = SKIN_CATALOG.find((s) => s.id === id)
    if (!hit) throw new Error(`未知皮肤：${id}`)
    return hit
  }
  const cached = userSkinCache.get(id)
  if (cached) return cached
  throw new Error(`未知用户皮肤：${id}（尚未加载或已删除）`)
}

export function tryGetSkinMeta(id: SkinId): SkinMeta | undefined {
  try {
    return getSkinMeta(id)
  } catch {
    return undefined
  }
}

export function skinIdFromHomePreset(presetId: string): BuiltinSkinId | undefined {
  if (presetId in PRESET_TO_SKIN) {
    return PRESET_TO_SKIN[presetId as HomePresetId]
  }
  return undefined
}

export function skinIdFromHomeAppId(
  appId: string | null | undefined,
): SkinId | undefined {
  if (!appId) return undefined
  const current = rewriteOfficialAppId(appId)
  if (HOME_APP_TO_SKIN[current]) return HOME_APP_TO_SKIN[current]
  if (HOME_APP_TO_SKIN[appId]) return HOME_APP_TO_SKIN[appId]
  for (const meta of userSkinCache.values()) {
    if (meta.homeAppId === current || meta.homeAppId === appId) return meta.id
  }
  return undefined
}

export interface SkinFoucCache {
  id: string
  colorScheme: 'light' | 'dark'
  themeColor: string
  tokens?: HostTokens
}

export function saveSkinFoucCache(cache: SkinFoucCache): void {
  try {
    hostStorageSet(SKIN_FOUC_KEY, JSON.stringify(cache))
  } catch {
    /* ignore quota */
  }
}

export function loadSkinFoucCache(): SkinFoucCache | null {
  try {
    const raw = hostStorageGet(SKIN_FOUC_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as SkinFoucCache
    if (!parsed || typeof parsed.id !== 'string') return null
    if (parsed.colorScheme !== 'light' && parsed.colorScheme !== 'dark') {
      return null
    }
    if (typeof parsed.themeColor !== 'string') return null
    return parsed
  } catch {
    return null
  }
}

/** After workspace chrome restore: drop FOUC that belongs to another skin id. */
export function clearSkinFoucIfStale(): void {
  const fouc = loadSkinFoucCache()
  if (!fouc) return
  if (fouc.id === loadSkinId()) return
  try {
    hostStorageRemove(SKIN_FOUC_KEY)
  } catch {
    /* ignore */
  }
}

function migrateSkinId(): SkinId | null {
  try {
    const homeId = hostStorageGet('sepzok.activeHomeAppId')
    const fromHome = skinIdFromHomeAppId(homeId)
    if (fromHome) return fromHome
  } catch {
    /* ignore */
  }
  return null
}

export function loadSkinId(): SkinId {
  try {
    const raw = hostStorageGet(SKIN_STORAGE_KEY)
    if (isSkinId(raw)) return raw
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as unknown
        if (isSkinId(parsed)) return parsed
        if (
          parsed &&
          typeof parsed === 'object' &&
          isSkinId((parsed as { id?: unknown }).id)
        ) {
          return (parsed as { id: SkinId }).id
        }
      } catch {
        /* ignore corrupt json */
      }
    }
  } catch {
    /* ignore storage */
  }
  return migrateSkinId() ?? DEFAULT_SKIN_ID
}

export function saveSkinId(id: SkinId): void {
  if (!isSkinId(id)) {
    throw new Error(`无效皮肤：${String(id)}`)
  }
  hostStorageSet(SKIN_STORAGE_KEY, id)
}

export function applySkin(id: SkinId, metaOverride?: SkinMeta): void {
  if (typeof document === 'undefined') return
  const meta = metaOverride ?? tryGetSkinMeta(id)
  const root = document.documentElement
  root.dataset.skin = id
  delete root.dataset.theme

  if (meta?.kind === 'user' && meta.hostTokens) {
    injectUserSkinStyle(id, meta.hostTokens)
    root.style.colorScheme = meta.colorScheme
    const themeMeta = document.querySelector('meta[name="theme-color"]')
    if (themeMeta) themeMeta.setAttribute('content', meta.themeColor)
    saveSkinFoucCache({
      id,
      colorScheme: meta.colorScheme,
      themeColor: meta.themeColor,
      tokens: meta.hostTokens,
    })
    applyHostAppearance()
    pushNativeSystemUi({
      themeColor: meta.themeColor,
      colorScheme: meta.colorScheme,
    })
    return
  }

  injectUserSkinStyle(null, null)
  if (meta) {
    root.style.colorScheme = meta.colorScheme
    const themeMeta = document.querySelector('meta[name="theme-color"]')
    if (themeMeta) themeMeta.setAttribute('content', meta.themeColor)
  }
  const scheme = applyHostAppearance()
  if (meta) {
    const humChrome = id === 'hum'
    const themeColor = humChrome ? themeColorForScheme(scheme) : meta.themeColor
    const colorScheme = humChrome ? scheme : meta.colorScheme
    saveSkinFoucCache({
      id,
      colorScheme,
      themeColor,
    })
    pushNativeSystemUi({ themeColor, colorScheme })
  }
}

export function setSkinId(id: SkinId, metaOverride?: SkinMeta): void {
  saveSkinId(id)
  applySkin(id, metaOverride)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(SKIN_CHANGE_EVENT, { detail: { id } }),
    )
  }
}

/** Apply draft host tokens in Studio without persisting skin id (preview). */
export function previewUserHostTokens(
  draftId: string,
  tokens: HostTokens,
  colorScheme: 'light' | 'dark',
  themeColor: string,
): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.dataset.skin = draftId
  delete root.dataset.theme
  injectUserSkinStyle(draftId, tokens)
  root.style.colorScheme = colorScheme
  const themeMeta = document.querySelector('meta[name="theme-color"]')
  if (themeMeta) themeMeta.setAttribute('content', themeColor)
  pushNativeSystemUi({ themeColor, colorScheme })
}

export function subscribeSkinId(callback: (id: SkinId) => void): () => void {
  if (typeof window === 'undefined') return () => {}
  const handler = (event: Event) => {
    const detail = (event as CustomEvent<{ id?: unknown }>).detail
    if (detail && isSkinId(detail.id)) {
      callback(detail.id)
      return
    }
    callback(loadSkinId())
  }
  window.addEventListener(SKIN_CHANGE_EVENT, handler)
  return () => window.removeEventListener(SKIN_CHANGE_EVENT, handler)
}

/** Apply current skin on boot (after user skin cache hydrate when possible). */
export function installSkinRuntime(resolveActiveSkinId: () => SkinId): () => void {
  const id = resolveActiveSkinId()
  const fouc = loadSkinFoucCache()
  if (isUserSkinId(id) && fouc?.id === id && fouc.tokens) {
    try {
      const tokens = validateHostTokens(fouc.tokens)
      applySkin(id, {
        id,
        label: id,
        description: '',
        homeAppId: '',
        colorScheme: fouc.colorScheme,
        themeColor: fouc.themeColor,
        kind: 'user',
        hostTokens: tokens,
      })
    } catch {
      applySkin(id)
    }
  } else {
    applySkin(id)
  }
  return subscribeSkinId((next) => {
    applySkin(next)
  })
}
