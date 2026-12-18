import type { StudioHarnessSurface } from '../../../lib/agent/harnessPacks/types.ts'

export type StudioPreviewBridges = {
  hostBridge: boolean
  capability: boolean
  share: boolean
  ports: boolean
  lan: boolean
}

export type StudioEmptyLead = 'create-guide' | 'notice' | 'none'

/** Opt-in chrome. No surface names required. */
export type StudioWorkbenchFeatures = {
  composerPlaceholder: string
  /** Live plus-menu harness. Omit → app (matches default useAppStudioRun). */
  harnessSurface?: StudioHarnessSurface
  emptyLead: StudioEmptyLead
  noticeText?: string
  showCreateGuide: boolean
  showGrantPrompt: boolean
  showPortPicker: boolean
  showCapabilities: boolean
  onDeviceOnlyModels: boolean
  applyAppChrome: boolean
  preview: StudioPreviewBridges
}
