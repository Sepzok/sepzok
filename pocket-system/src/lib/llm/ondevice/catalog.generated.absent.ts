/** Shipping builds that omit on-device LLM engines resolve here. */
export type OnDeviceModelFileRow = {
  path: string
  role: 'llm' | 'mmproj'
  sha256: string
  sizeBytes: number
}

export type OnDeviceContextStep = {
  minTotalRamMb?: number
  maxTotalRamMb?: number
  nCtx: number
}

export type OnDeviceModelRow = {
  id: string
  familyId: string
  kind: 'vision' | 'text' | 'tool'
  titleKey: string
  summaryKey: string
  promptFamily: string
  capabilityTier?: string
  license: string
  minTotalRamMb: number
  minAvailMb: number
  kvPerTokenKb: number
  context: OnDeviceContextStep[]
  modelScopeId: string
  skipPocketHost?: boolean
  skipCnMirror?: boolean
  studioEligible?: boolean
  shortContext?: boolean
  replyDefault?: number
  replyCap?: number
  emptyThinkPrefill?: boolean
  userSlotContext?: boolean
  settings?: boolean
  files: OnDeviceModelFileRow[]
}

export const ONDEVICE_MODEL_ROWS: OnDeviceModelRow[] = []

export const ONDEVICE_MODEL_SETTINGS: Array<{
  id: string
  slot: 'llm'
  titleKey: string
  install: 'pack'
  packId: string
  dependsOnPackIds: readonly string[]
  capability: string
  whenOnDeviceSettings: boolean
}> = []
