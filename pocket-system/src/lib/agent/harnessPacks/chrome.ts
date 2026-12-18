import {
  getOfficialHarnessPack,
  localizeOfficialHarnessPack,
  officialPackForStudioMode,
} from './official.ts'
import { getLocale } from '../../i18n/runtime.ts'
import { resolveStudioHarness } from './resolve.ts'
import {
  OFFICIAL_HARNESS_IDS,
  type StudioHarnessPack,
  type StudioHarnessSurface,
} from './types.ts'

/** Official light-app onboarding only. Community packs stay off unless they opt in. */
export function packAllowsOfficialCreateGuide(pack: StudioHarnessPack): boolean {
  if (pack.workspace !== 'light-app') return false
  if (pack.chrome?.createGuide === true) return true
  if (pack.chrome?.createGuide === false) return false
  return pack.official === true
}

export function resolvePackForStudioChrome(input: {
  surface: StudioHarnessSurface
  studioHarnessId?: string
}): { pack: StudioHarnessPack | null; allowOfficialCreateGuide: boolean } {
  const resolved = resolveStudioHarness({
    surface: input.surface,
    studioHarnessId: input.studioHarnessId,
  })
  if (resolved.ok) {
    return {
      pack: resolved.pack,
      allowOfficialCreateGuide: packAllowsOfficialCreateGuide(resolved.pack),
    }
  }
  if (input.studioHarnessId?.trim()) {
    return { pack: null, allowOfficialCreateGuide: false }
  }
  const locale = getLocale()
  if (input.surface === 'skin' || input.surface === 'scene') {
    return { pack: null, allowOfficialCreateGuide: false }
  }
  const fallback =
    input.surface === 'voxel'
      ? localizeOfficialHarnessPack(
          getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.voxel)!,
          locale,
        )
      : officialPackForStudioMode('app', locale)
  return {
    pack: fallback,
    allowOfficialCreateGuide: packAllowsOfficialCreateGuide(fallback),
  }
}
