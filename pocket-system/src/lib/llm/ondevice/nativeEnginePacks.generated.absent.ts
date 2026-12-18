/** Shipping builds that omit every contributed native LLM engine resolve here. */
export type NativeLlmEngineDataRow = {
  packId: string
  titleKey: string
  modelRole: 'tool' | null
  version: string
  archive: string
  bytes: number
  sha256: string
  minAvailMb: number
}

export const NATIVE_LLM_ENGINE_ROWS: readonly NativeLlmEngineDataRow[] = []
