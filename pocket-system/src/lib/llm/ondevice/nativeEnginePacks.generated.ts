/** Generated from the on-device engine plugins (plugins/ondevice-engine-needle/needle-packs.json). Do not edit. */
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

export const NATIVE_LLM_ENGINE_ROWS: readonly NativeLlmEngineDataRow[] = [
  {
    packId: "needle-engine-ondevice",
    titleKey: "settings.ondevice.actionEngine",
    modelRole: "tool",
    version: "needle2",
    archive: "sepzap-needle-needle2-arm64.tar.bz2",
    bytes: 14765564,
    sha256: "1f5bd2f010a9c040979b25b177884a551ab72b9a71f4505e3bca0d0b1b6db2dd",
    minAvailMb: 80,
  },
]
