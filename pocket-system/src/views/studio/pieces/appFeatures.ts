import type { StudioHarnessPack } from '../../../lib/agent/harnessPacks/types.ts'
import type { StudioWorkbenchFeatures } from './features.ts'

export function appWorkbenchFeatures(
  composerPlaceholder: string,
): StudioWorkbenchFeatures {
  return {
    composerPlaceholder,
    emptyLead: 'create-guide',
    showCreateGuide: true,
    showGrantPrompt: true,
    showPortPicker: true,
    showCapabilities: true,
    onDeviceOnlyModels: false,
    applyAppChrome: true,
    preview: {
      hostBridge: false,
      capability: true,
      share: true,
      ports: true,
      lan: true,
    },
  }
}

export function appWorkbenchFeaturesForPack(
  pack: StudioHarnessPack | null,
  allowOfficialCreateGuide: boolean,
  fallbackPlaceholder: string,
): StudioWorkbenchFeatures {
  const packPlaceholder = pack?.composerPlaceholder
  const base = appWorkbenchFeatures(
    packPlaceholder || (allowOfficialCreateGuide ? '' : fallbackPlaceholder),
  )
  if (allowOfficialCreateGuide) return base
  return {
    ...base,
    showCreateGuide: false,
    emptyLead: pack?.emptyNotice ? 'notice' : 'none',
    noticeText: pack?.emptyNotice,
  }
}
