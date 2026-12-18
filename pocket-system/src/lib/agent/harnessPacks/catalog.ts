import { resolveMinicpmShortCtx } from '../minicpmShortCtx.ts'
import { parseStudioHarnessPack } from './parse.ts'
import {
  loadMinicpmShortCtxOverlay,
  loadStudioHarnessPrefs,
  saveStudioHarnessPrefs,
  type MinicpmShortCtxPrefKey,
  type StudioHarnessPrefs,
} from './prefs.ts'
import { assertSurfaceMapAllowed, findHarnessPack } from './resolve.ts'
import {
  isOfficialHarnessId,
  isSuiteHarnessId,
  OFFICIAL_HARNESS_IDS,
  type StudioHarnessPack,
  type StudioHarnessSurface,
} from './types.ts'

function persist(
  mutate: (prefs: StudioHarnessPrefs) => StudioHarnessPrefs,
): StudioHarnessPrefs {
  const next = mutate(loadStudioHarnessPrefs())
  saveStudioHarnessPrefs(next)
  return next
}

export function importCommunityHarnessPack(
  input: unknown,
): StudioHarnessPack {
  const pack = parseStudioHarnessPack(input)
  persist((prefs) => ({
    ...prefs,
    communityPacks: [
      ...prefs.communityPacks.filter((p) => p.id !== pack.id),
      pack,
    ],
    disabledIds: prefs.disabledIds.filter((id) => id !== pack.id),
  }))
  return pack
}

export function removeCommunityHarnessPack(id: string): void {
  if (isOfficialHarnessId(id)) return
  persist((prefs) => ({
    ...prefs,
    surfaceMap: Object.fromEntries(
      Object.entries(prefs.surfaceMap).filter(([, mapped]) => mapped !== id),
    ),
    disabledIds: prefs.disabledIds.filter((item) => item !== id),
    communityPacks: prefs.communityPacks.filter((p) => p.id !== id),
  }))
}

export function setMinicpmShortCtxFlag(
  key: MinicpmShortCtxPrefKey,
  value: boolean,
  packId: string = OFFICIAL_HARNESS_IDS.suite,
): void {
  if (!isSuiteHarnessId(packId)) return
  persist((prefs) => ({
    ...prefs,
    packSettings: {
      ...prefs.packSettings,
      [OFFICIAL_HARNESS_IDS.suite]: {
        shortCtx: {
          ...prefs.packSettings?.[OFFICIAL_HARNESS_IDS.suite]?.shortCtx,
          [key]: value,
        },
      },
    },
  }))
}

export function applyMinicpmShortCtxOverlay(
  pack: StudioHarnessPack,
): StudioHarnessPack {
  const flags = resolveMinicpmShortCtx(pack, loadMinicpmShortCtxOverlay(pack.id))
  if (!flags) return pack
  return { ...pack, loop: { ...pack.loop, shortCtx: flags } }
}

export function setCommunityHarnessEnabled(
  id: string,
  enabled: boolean,
): void {
  if (isOfficialHarnessId(id)) return
  persist((prefs) => {
    const disabled = new Set(prefs.disabledIds)
    if (enabled) disabled.delete(id)
    else disabled.add(id)
    const surfaceMap = { ...prefs.surfaceMap }
    if (!enabled) {
      for (const [surface, mapped] of Object.entries(surfaceMap)) {
        if (mapped === id) delete surfaceMap[surface as StudioHarnessSurface]
      }
    }
    return {
      ...prefs,
      disabledIds: [...disabled],
      surfaceMap,
    }
  })
}

export function setSurfaceHarness(
  surface: StudioHarnessSurface,
  packId: string,
): boolean {
  const pack = findHarnessPack(packId)
  if (!pack) return false
  if (isOfficialHarnessId(pack.id) === false) {
    const prefs = loadStudioHarnessPrefs()
    if (prefs.disabledIds.includes(pack.id)) return false
  }
  if (!assertSurfaceMapAllowed(surface, pack)) return false
  persist((prefs) => ({
    ...prefs,
    surfaceMap: { ...prefs.surfaceMap, [surface]: pack.id },
  }))
  return true
}
