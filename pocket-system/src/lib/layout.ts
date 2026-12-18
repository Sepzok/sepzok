/**
 * Layout axis: home iframe + host bottom nav (nav.tabs).
 * All builtin layouts mix freely with all free appearances; optional atomic
 * scenes still lock a curated layout+appearance pair when selected.
 */

import type { HomePresetId, SkinShellNav } from '../types.ts'
import { t } from './i18n/runtime.ts'
import { DEFAULT_HOME_PLUGIN_ID, saveHomePluginId } from './hostHome.ts'
import { HOME_PRESETS } from './presets/homes/catalog.ts'
import { setActiveSceneId } from './scene/activeScene.ts'
import { resolveShellTabs, type ShellNavConfig, type ShellTab } from './shellNav.ts'
import { injectHostSpace } from './capability/context.ts'
import { HOST_SPACES } from './capability/hostSpaces.ts'
import { hostStorageGet, hostStorageSet } from './hostStorage.ts'
import { rewriteOfficialAppId } from './officialAppIds.ts'
import { LAYOUT_STORAGE_KEY } from './storageKeys.ts'
import {
  isUserSkinId,
  listAllSkinMetas,
  type SkinId,
  type SkinMeta,
} from './skin.ts'

export { LAYOUT_STORAGE_KEY }
export const LAYOUT_CHANGE_EVENT = 'sepzok-layout-change'

export type LayoutId =
  | 'layout-home-in-use'
  | 'layout-home-v1'
  | 'layout-home-v2'
  | 'layout-home-v3'
  | 'layout-home-v4'
  | 'layout-home-v5'
  | 'layout-home-v6'

export interface LayoutMeta {
  id: LayoutId
  homePluginId: string
  homePresetId?: HomePresetId
  homeAppId?: string
  /** Shown in layout picker (free mix). */
  mixable: boolean
  /** Optional bottom tabs; omit → DEFAULT_SHELL_TABS. */
  nav?: SkinShellNav
}

/** Free appearances: chrome tokens only (no home / nav switch). All builtins. */
export const FREE_APPEARANCE_IDS = new Set<string>([
  'plain',
  'plain-dark',
  'hum',
  'editorial',
  'terminal',
  'cobalt',
  'cobalt-dark',
  'bloom',
  'terminal-dark',
])

export const LAYOUT_CATALOG: readonly LayoutMeta[] = [
  {
    id: 'layout-home-in-use',
    homePluginId: DEFAULT_HOME_PLUGIN_ID,
    mixable: true,
  },
  {
    id: 'layout-home-v1',
    homePluginId: 'home-v1',
    homePresetId: 'home-v1',
    homeAppId: 'sepzok-home-v1',
    mixable: true,
  },
  {
    id: 'layout-home-v2',
    homePluginId: 'home-v2',
    homePresetId: 'home-v2',
    homeAppId: 'sepzok-home-v2',
    mixable: true,
  },
  {
    id: 'layout-home-v3',
    homePluginId: 'home-v3',
    homePresetId: 'home-v3',
    homeAppId: 'sepzok-home-v3',
    mixable: true,
  },
  {
    id: 'layout-home-v4',
    homePluginId: 'home-v4',
    homePresetId: 'home-v4',
    homeAppId: 'sepzok-home-v4',
    mixable: true,
  },
  {
    id: 'layout-home-v5',
    homePluginId: 'home-v5',
    homePresetId: 'home-v5',
    homeAppId: 'sepzok-home-v5',
    mixable: true,
  },
  {
    id: 'layout-home-v6',
    homePluginId: 'home-v6',
    homePresetId: 'home-v6',
    homeAppId: 'sepzok-home-v6',
    mixable: true,
  },
] as const

/**
 * Optional curated home scenes (layout + appearance bundles).
 * Selecting these locks both axes; free-mix layouts/appearances remain available separately.
 */
export const ATOMIC_HOME_SCENE_SEEDS: readonly {
  homePresetId: HomePresetId
  homeAppId: string
  skinId: SkinId
  sceneKey: string
}[] = [
  {
    homePresetId: 'home-v2',
    homeAppId: 'sepzok-home-v2',
    skinId: 'cobalt',
    sceneKey: 'pocket.scene.home.home-v2',
  },
  {
    homePresetId: 'home-v4',
    homeAppId: 'sepzok-home-v4',
    skinId: 'bloom',
    sceneKey: 'pocket.scene.home.home-v4',
  },
  {
    homePresetId: 'home-v6',
    homeAppId: 'sepzok-home-v6',
    skinId: 'terminal-dark',
    sceneKey: 'pocket.scene.home.home-v6',
  },
]

const LAYOUT_BY_ID = new Map(LAYOUT_CATALOG.map((l) => [l.id, l]))
const LAYOUT_BY_PRESET = new Map(
  LAYOUT_CATALOG.filter((l) => l.homePresetId).map((l) => [l.homePresetId!, l]),
)
const LAYOUT_BY_HOME_APP = new Map(
  LAYOUT_CATALOG.filter((l) => l.homeAppId).map((l) => [l.homeAppId!, l]),
)

/** Presets that have an optional atomic scene seed (curated bundle). */
const ATOMIC_HOME_PRESETS = new Set(
  ATOMIC_HOME_SCENE_SEEDS.map((s) => s.homePresetId),
)

/**
 * Layout-only presets: mixable and not also registered as an atomic scene seed.
 * Used by syncHomeScenes to drop legacy auto-created scenes for these presets.
 */
export function isFreeHomePreset(presetId: string | undefined): boolean {
  if (!presetId) return false
  const layout = LAYOUT_BY_PRESET.get(presetId as HomePresetId)
  if (!layout?.mixable) return false
  return !ATOMIC_HOME_PRESETS.has(presetId as HomePresetId)
}

export function hasAtomicHomeScene(presetId: string | undefined): boolean {
  return Boolean(presetId && ATOMIC_HOME_PRESETS.has(presetId as HomePresetId))
}

export function getLayoutMeta(id: LayoutId): LayoutMeta {
  const hit = LAYOUT_BY_ID.get(id)
  if (!hit) throw new Error(`未知布局：${id}`)
  return hit
}

export function tryGetLayoutMeta(id: string | null | undefined): LayoutMeta | undefined {
  if (!id) return undefined
  return LAYOUT_BY_ID.get(id as LayoutId)
}

export function layoutFromHomePreset(
  presetId: string | undefined,
): LayoutMeta | undefined {
  if (!presetId) return undefined
  return LAYOUT_BY_PRESET.get(presetId as HomePresetId)
}

export function layoutFromHomeAppId(
  homeAppId: string | undefined,
): LayoutMeta | undefined {
  if (!homeAppId) return undefined
  return (
    LAYOUT_BY_HOME_APP.get(rewriteOfficialAppId(homeAppId)) ||
    LAYOUT_BY_HOME_APP.get(homeAppId)
  )
}

export function listMixableLayouts(): LayoutMeta[] {
  return LAYOUT_CATALOG.filter((l) => l.mixable)
}

export function isFreeAppearanceId(id: SkinId): boolean {
  if (isUserSkinId(id)) return true
  return FREE_APPEARANCE_IDS.has(id)
}

export function listFreeAppearanceMetas(): SkinMeta[] {
  return listAllSkinMetas().filter((m) => isFreeAppearanceId(m.id))
}

export function layoutLabel(id: LayoutId): string {
  const meta = getLayoutMeta(id)
  if (!meta.homePresetId) return t('chrome.home.inUseLayout')
  const preset = HOME_PRESETS.find((p) => p.presetId === meta.homePresetId)
  return preset?.name ?? id
}

export function layoutDescription(id: LayoutId): string {
  const meta = getLayoutMeta(id)
  if (!meta.homePresetId) return t('chrome.home.inUseLayoutHint')
  const preset = HOME_PRESETS.find((p) => p.presetId === meta.homePresetId)
  const base = preset?.description ?? ''
  const hint = t('chrome.nav.layoutHint')
  return base ? `${base} ${hint}` : hint
}

export function loadLayoutId(): LayoutId {
  try {
    const raw = hostStorageGet(LAYOUT_STORAGE_KEY)
    if (raw && LAYOUT_BY_ID.has(raw as LayoutId)) return raw as LayoutId
  } catch {
    /* ignore */
  }
  return 'layout-home-in-use'
}

export function saveLayoutId(id: LayoutId): void {
  try {
    hostStorageSet(LAYOUT_STORAGE_KEY, id)
  } catch {
    /* ignore */
  }
}

export function setLayoutId(id: LayoutId): void {
  saveLayoutId(id)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(LAYOUT_CHANGE_EVENT, { detail: { id } }),
    )
  }
}

export function subscribeLayoutId(
  callback: (id: LayoutId) => void,
): () => void {
  if (typeof window === 'undefined') return () => {}
  const handler = (ev: Event) => {
    const id = (ev as CustomEvent<{ id: LayoutId }>).detail?.id
    if (id) callback(id)
    else callback(loadLayoutId())
  }
  window.addEventListener(LAYOUT_CHANGE_EVENT, handler)
  return () => window.removeEventListener(LAYOUT_CHANGE_EVENT, handler)
}

/**
 * Host seats are fixed (首页 / 应用 / 发现 / 我).
 * Changing a home preset must not rewrite the bottom bar.
 */
export function resolveActiveShellNav(
  _layoutId?: LayoutId | null,
): ShellNavConfig {
  const injected = injectHostSpace<{ tabs?: ShellTab[] }>(HOST_SPACES.uiShellTabs)
  if (injected?.tabs?.length) return { tabs: injected.tabs }
  return { tabs: resolveShellTabs(undefined) }
}

/** Ensure a layout id exists in storage (first run / migration). */
export function ensureDefaultLayout(): LayoutId {
  try {
    const raw = hostStorageGet(LAYOUT_STORAGE_KEY)
    if (raw && LAYOUT_BY_ID.has(raw as LayoutId)) return raw as LayoutId
  } catch {
    /* ignore */
  }
  const id: LayoutId = 'layout-home-in-use'
  saveLayoutId(id)
  return id
}

/**
 * Select a free-mix layout: home iframe + bottom nav; exit atomic scene.
 * Does not change appearance tokens.
 */
export async function selectLayout(id: LayoutId): Promise<void> {
  const meta = getLayoutMeta(id)
  setActiveSceneId(null)
  setLayoutId(id)
  saveHomePluginId(meta.homePluginId)
}

/**
 * Select a free appearance: chrome tokens only; exit atomic scene.
 * Does not change home or bottom nav.
 */
export async function selectAppearance(id: SkinId): Promise<void> {
  if (!isFreeAppearanceId(id)) {
    throw new Error(`外观「${id}」不可用`)
  }
  setActiveSceneId(null)
  const { activateSkin } = await import('./activateSkin.ts')
  await activateSkin(id)
}
