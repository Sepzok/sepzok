/** Generated from ondevice model family plugins. Do not edit. */
export const ONDEVICE_MODEL_FAMILIES = [
  {
    id: "qwen35",
    titleKey: "settings.ondevice.family.qwen35",
    hintKey: "settings.ondevice.family.qwen35Hint",
    order: 10,
  },
  {
    id: "minicpm5",
    titleKey: "settings.ondevice.family.minicpm5",
    hintKey: "settings.ondevice.family.minicpm5Hint",
    order: 12,
  },
  {
    id: "needle",
    titleKey: "settings.ondevice.family.needle",
    hintKey: "settings.ondevice.family.needleHint",
    order: 15,
  },
  {
    id: "gemma3n-vl",
    titleKey: "settings.ondevice.family.gemma3nVl",
    hintKey: "settings.ondevice.family.gemma3nVlHint",
    order: 20,
  },
  {
    id: "smollm",
    titleKey: "settings.ondevice.family.smollm",
    hintKey: "settings.ondevice.family.smollmHint",
    order: 30,
  },
] as const

export type OnDeviceModelFamily = (typeof ONDEVICE_MODEL_FAMILIES)[number]
export type OnDeviceModelFamilyId = OnDeviceModelFamily['id']

export const ONDEVICE_MODEL_QWEN35_08B_ID = "qwen35-08b"
export const ONDEVICE_MODEL_QWEN35_2B_ID = "qwen35-2b"
export const ONDEVICE_MODEL_QWEN35_4B_ID = "qwen35-4b"
export const ONDEVICE_MODEL_QWEN35_9B_ID = "qwen35-9b"
export const ONDEVICE_MODEL_SMOLLM_135M_ID = "smollm-135m"
export const ONDEVICE_MODEL_MINICPM5_2B_ID = "minicpm5-2b"
export const ONDEVICE_MODEL_GEMMA3N_E2B_VL_ID = "gemma3n-e2b-vl"

export const ONDEVICE_MODEL_IDS = [
  "qwen35-08b",
  "qwen35-2b",
  "qwen35-4b",
  "qwen35-9b",
  "smollm-135m",
  "needle2",
  "minicpm5-2b",
] as const

export type OnDeviceModelId = (typeof ONDEVICE_MODEL_IDS)[number]

export const ONDEVICE_CATALOG_MIGRATION_KEYS = ["sepzok.llm.ondevice.migrated-qwen35.v1"] as const
