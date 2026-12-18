import { parseStudioHarnessPack } from './parse.ts'
import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../../hostStorage.ts'
import {
  DEFAULT_SURFACE_HARNESS,
  isOfficialHarnessId,
  isSuiteHarnessId,
  OFFICIAL_HARNESS_IDS,
  STUDIO_HARNESS_SURFACES,
  type StudioHarnessPack,
  type StudioHarnessSurface,
} from './types.ts'

const SHORT_CTX_PREF_KEYS = [
  'fitBudgetToNctx',
  'capToolReceipts',
  'pairTrimHistory',
  'compactOnPressure',
  'discloseToolsByTurn',
] as const

export type MinicpmShortCtxPrefKey = (typeof SHORT_CTX_PREF_KEYS)[number]

export type MinicpmShortCtxPrefOverlay = Partial<
  Record<MinicpmShortCtxPrefKey, boolean>
>

export type StudioHarnessPackSettings = {
  shortCtx?: MinicpmShortCtxPrefOverlay
}

const STORAGE_KEY = 'sepzok.studioHarness.v1'

export interface StudioHarnessPrefs {
  surfaceMap: Partial<Record<StudioHarnessSurface, string>>
  disabledIds: string[]
  communityPacks: StudioHarnessPack[]
  /** Only official.suite shortCtx is kept (legacy official.minicpm2b is remapped). */
  packSettings?: Record<string, StudioHarnessPackSettings>
}

const EMPTY_PREFS: StudioHarnessPrefs = {
  surfaceMap: {},
  disabledIds: [],
  communityPacks: [],
}

function canUseStorage(): boolean {
  return typeof localStorage !== 'undefined'
}

function sanitizePrefs(raw: unknown): StudioHarnessPrefs {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return EMPTY_PREFS
  const o = raw as Record<string, unknown>
  const surfaceMap: StudioHarnessPrefs['surfaceMap'] = {}
  if (o.surfaceMap && typeof o.surfaceMap === 'object' && !Array.isArray(o.surfaceMap)) {
    const map = o.surfaceMap as Record<string, unknown>
    for (const surface of STUDIO_HARNESS_SURFACES) {
      const id = map[surface]
      if (typeof id === 'string' && id.trim()) surfaceMap[surface] = id.trim()
    }
  }
  const disabledIds = Array.isArray(o.disabledIds)
    ? o.disabledIds.filter(
        (id): id is string => typeof id === 'string' && id.trim().length > 0,
      )
    : []
  const communityPacks: StudioHarnessPack[] = []
  if (Array.isArray(o.communityPacks)) {
    for (const item of o.communityPacks) {
      try {
        communityPacks.push(parseStudioHarnessPack(item))
      } catch {
        /* drop invalid stored packs */
      }
    }
  }
  const packSettings = sanitizePackSettings(o.packSettings)
  return packSettings
    ? { surfaceMap, disabledIds, communityPacks, packSettings }
    : { surfaceMap, disabledIds, communityPacks }
}

function sanitizeShortCtx(raw: unknown): MinicpmShortCtxPrefOverlay | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const shortMap = raw as Record<string, unknown>
  const shortCtx: MinicpmShortCtxPrefOverlay = {}
  for (const key of SHORT_CTX_PREF_KEYS) {
    if (typeof shortMap[key] === 'boolean') shortCtx[key] = shortMap[key]
  }
  return Object.keys(shortCtx).length ? shortCtx : undefined
}

function sanitizePackSettings(
  raw: unknown,
): StudioHarnessPrefs['packSettings'] {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const src = raw as Record<string, unknown>
  let shortCtx: MinicpmShortCtxPrefOverlay | undefined
  for (const [id, row] of Object.entries(src)) {
    if (!isSuiteHarnessId(id)) continue
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue
    shortCtx = sanitizeShortCtx((row as { shortCtx?: unknown }).shortCtx)
    if (shortCtx) break
  }
  if (!shortCtx) return undefined
  return { [OFFICIAL_HARNESS_IDS.suite]: { shortCtx } }
}

export function loadMinicpmShortCtxOverlay(
  packId: string = OFFICIAL_HARNESS_IDS.suite,
): MinicpmShortCtxPrefOverlay {
  const canonical = isSuiteHarnessId(packId)
    ? OFFICIAL_HARNESS_IDS.suite
    : packId
  return loadStudioHarnessPrefs().packSettings?.[canonical]?.shortCtx ?? {}
}

export function loadStudioHarnessPrefs(): StudioHarnessPrefs {
  if (!canUseStorage()) return { ...EMPTY_PREFS }
  try {
    const raw = hostStorageGet(STORAGE_KEY)
    if (!raw) return { ...EMPTY_PREFS }
    return sanitizePrefs(JSON.parse(raw) as unknown)
  } catch {
    return { ...EMPTY_PREFS }
  }
}

export function saveStudioHarnessPrefs(prefs: StudioHarnessPrefs): void {
  if (!canUseStorage()) return
  hostStorageSet(STORAGE_KEY, JSON.stringify(prefs))
}

export function resetStudioHarnessPrefsForTests(): void {
  if (canUseStorage()) hostStorageRemove(STORAGE_KEY)
}

export function resolvedSurfaceHarnessId(
  surface: StudioHarnessSurface,
  prefs: StudioHarnessPrefs = loadStudioHarnessPrefs(),
): string {
  return prefs.surfaceMap[surface] || DEFAULT_SURFACE_HARNESS[surface]
}

export function isCommunityPackEnabled(
  id: string,
  prefs: StudioHarnessPrefs = loadStudioHarnessPrefs(),
): boolean {
  if (isOfficialHarnessId(id)) return true
  return !prefs.disabledIds.includes(id)
}
