/** Generated from ondevice model family plugins. Do not edit. */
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

export const ONDEVICE_MODEL_ROWS: OnDeviceModelRow[] = [
  {
    id: "qwen35-08b",
    familyId: "qwen35",
    kind: "vision",
    titleKey: "settings.ondevice.model.qwen35_08b",
    summaryKey: "settings.ondevice.model.qwen35_08b.summary",
    promptFamily: "qwen35_chatml",
    capabilityTier: "standard",
    license: "Apache-2.0",
    minTotalRamMb: 3500,
    minAvailMb: 1200,
    kvPerTokenKb: 10,
    context: [
      { minTotalRamMb: 10000, nCtx: 1024 },
      { minTotalRamMb: 1, maxTotalRamMb: 5999, nCtx: 384 },
      { nCtx: 512 },
    ],
    modelScopeId: "unsloth/Qwen3.5-0.8B-GGUF",
    replyDefault: 256,
    replyCap: 512,
    emptyThinkPrefill: true,
    files: [
      { path: "Qwen3.5-0.8B-Q4_K_M.gguf", role: "llm", sha256: "bd258782e35f7f458f8aced1adc053e6e92e89bc735ba3be89d38a06121dc517", sizeBytes: 532517120 },
      { path: "mmproj-BF16.gguf", role: "mmproj", sha256: "d312c4d02fd46eea7a16e4f3bbb58840e6222209322ca1e33ca03247ad8935d6", sizeBytes: 207346528 },
    ],
  },
  {
    id: "qwen35-2b",
    familyId: "qwen35",
    kind: "vision",
    titleKey: "settings.ondevice.model.qwen35_2b",
    summaryKey: "settings.ondevice.model.qwen35_2b.summary",
    promptFamily: "qwen35_chatml",
    capabilityTier: "high",
    license: "Apache-2.0",
    minTotalRamMb: 6500,
    minAvailMb: 2500,
    kvPerTokenKb: 8,
    context: [
      { minTotalRamMb: 8000, nCtx: 1024 },
      { nCtx: 512 },
    ],
    modelScopeId: "unsloth/Qwen3.5-2B-GGUF",
    replyDefault: 256,
    replyCap: 512,
    emptyThinkPrefill: true,
    userSlotContext: true,
    files: [
      { path: "Qwen3.5-2B-Q4_K_M.gguf", role: "llm", sha256: "aaf42c8b7c3cab2bf3d69c355048d4a0ee9973d48f16c731c0520ee914699223", sizeBytes: 1280835840 },
      { path: "mmproj-BF16.gguf", role: "mmproj", sha256: "f17196c0d8fc756bc65be60075bd4a359917eee8a438505639511727c585d3c2", sizeBytes: 671372992 },
    ],
  },
  {
    id: "qwen35-4b",
    familyId: "qwen35",
    kind: "vision",
    titleKey: "settings.ondevice.model.qwen35_4b",
    summaryKey: "settings.ondevice.model.qwen35_4b.summary",
    promptFamily: "qwen35_chatml",
    capabilityTier: "high",
    license: "Apache-2.0",
    minTotalRamMb: 10000,
    minAvailMb: 4000,
    kvPerTokenKb: 10,
    context: [
      { minTotalRamMb: 16000, nCtx: 4096 },
      { nCtx: 2048 },
    ],
    modelScopeId: "unsloth/Qwen3.5-4B-GGUF",
    skipPocketHost: true,
    studioEligible: true,
    replyDefault: 256,
    replyCap: 512,
    emptyThinkPrefill: true,
    files: [
      { path: "Qwen3.5-4B-Q4_K_M.gguf", role: "llm", sha256: "00fe7986ff5f6b463e62455821146049db6f9313603938a70800d1fb69ef11a4", sizeBytes: 2740937888 },
      { path: "mmproj-BF16.gguf", role: "mmproj", sha256: "302b92d565080b9cc0281186979ae75a7429ec23d14f6f7607a035539b21f3a6", sizeBytes: 675569344 },
    ],
  },
  {
    id: "qwen35-9b",
    familyId: "qwen35",
    kind: "vision",
    titleKey: "settings.ondevice.model.qwen35_9b",
    summaryKey: "settings.ondevice.model.qwen35_9b.summary",
    promptFamily: "qwen35_chatml",
    capabilityTier: "high",
    license: "Apache-2.0",
    minTotalRamMb: 10000,
    minAvailMb: 8000,
    kvPerTokenKb: 10,
    context: [
      { minTotalRamMb: 20000, nCtx: 4096 },
      { minTotalRamMb: 16000, nCtx: 2048 },
      { nCtx: 1024 },
    ],
    modelScopeId: "unsloth/Qwen3.5-9B-GGUF",
    skipPocketHost: true,
    studioEligible: true,
    replyDefault: 256,
    replyCap: 512,
    emptyThinkPrefill: true,
    files: [
      { path: "Qwen3.5-9B-Q4_K_M.gguf", role: "llm", sha256: "03b74727a860a56338e042c4420bb3f04b2fec5734175f4cb9fa853daf52b7e8", sizeBytes: 5680522464 },
      { path: "mmproj-BF16.gguf", role: "mmproj", sha256: "853698ce7aa6c7ba732478bad280240969ddf7b0fcbf93900046f63903a83383", sizeBytes: 921705024 },
    ],
  },
  {
    id: "smollm-135m",
    familyId: "smollm",
    kind: "text",
    titleKey: "settings.ondevice.model.smollm_135m",
    summaryKey: "settings.ondevice.model.smollm_135m.summary",
    promptFamily: "qwen35_chatml",
    capabilityTier: "fast",
    license: "Apache-2.0",
    minTotalRamMb: 1024,
    minAvailMb: 400,
    kvPerTokenKb: 3,
    context: [
      { minTotalRamMb: 1, maxTotalRamMb: 3999, nCtx: 256 },
      { nCtx: 512 },
    ],
    modelScopeId: "unsloth/SmolLM2-135M-Instruct-GGUF",
    replyDefault: 256,
    replyCap: 512,
    files: [
      { path: "SmolLM2-135M-Instruct-Q4_K_M.gguf", role: "llm", sha256: "ed5fa30c487b282ec156c29062f1222e5c20875a944ac98289dbd242e947f747", sizeBytes: 105454144 },
    ],
  },
  {
    id: "needle2",
    familyId: "needle",
    kind: "tool",
    titleKey: "settings.ondevice.model.needle2",
    summaryKey: "settings.ondevice.model.needle2.summary",
    promptFamily: "action_tools",
    license: "Apache-2.0",
    minTotalRamMb: 256,
    minAvailMb: 64,
    kvPerTokenKb: 3,
    context: [
      { nCtx: 256 },
    ],
    modelScopeId: "",
    skipCnMirror: true,
    replyDefault: 64,
    replyCap: 256,
    settings: false,
    files: [
      { path: "needle2.cact", role: "llm", sha256: "b43aabfcaf1a6db6acf488076eab71d823c08697c7af4521fc1d174b60ede5ba", sizeBytes: 13737807 },
    ],
  },
  {
    id: "minicpm5-2b",
    familyId: "minicpm5",
    kind: "text",
    titleKey: "settings.ondevice.model.minicpm5_2b",
    summaryKey: "settings.ondevice.model.minicpm5_2b.summary",
    promptFamily: "minicpm5_chatml",
    capabilityTier: "high",
    license: "Apache-2.0",
    minTotalRamMb: 6500,
    minAvailMb: 2500,
    kvPerTokenKb: 8,
    context: [
      { minTotalRamMb: 12000, nCtx: 4096 },
      { minTotalRamMb: 8000, nCtx: 1024 },
      { nCtx: 512 },
    ],
    modelScopeId: "OpenBMB/MiniCPM5-2B-GGUF",
    skipPocketHost: true,
    studioEligible: true,
    shortContext: true,
    emptyThinkPrefill: true,
    files: [
      { path: "MiniCPM5-2B-Q4_K_M.gguf", role: "llm", sha256: "ec2d5801640099e97d8d7e8003ad4d81f336e757811f03a26173dddf386602fd", sizeBytes: 1561318368 },
    ],
  },
]

export const ONDEVICE_MODEL_SETTINGS: Array<{
  id: string
  slot: 'llm'
  titleKey: string
  install: 'pack'
  packId: string
  dependsOnPackIds: readonly string[]
  capability: string
  whenOnDeviceSettings: boolean
}> = [
  {
    id: "qwen35-08b",
    slot: 'llm',
    titleKey: "settings.ondevice.model.qwen35_08b",
    install: 'pack',
    packId: "qwen35-08b",
    dependsOnPackIds: ['llm-engine-ondevice'],
    capability: 'ondevice.llm',
    whenOnDeviceSettings: true,
  },
  {
    id: "qwen35-2b",
    slot: 'llm',
    titleKey: "settings.ondevice.model.qwen35_2b",
    install: 'pack',
    packId: "qwen35-2b",
    dependsOnPackIds: ['llm-engine-ondevice'],
    capability: 'ondevice.llm',
    whenOnDeviceSettings: true,
  },
  {
    id: "qwen35-4b",
    slot: 'llm',
    titleKey: "settings.ondevice.model.qwen35_4b",
    install: 'pack',
    packId: "qwen35-4b",
    dependsOnPackIds: ['llm-engine-ondevice'],
    capability: 'ondevice.llm',
    whenOnDeviceSettings: true,
  },
  {
    id: "qwen35-9b",
    slot: 'llm',
    titleKey: "settings.ondevice.model.qwen35_9b",
    install: 'pack',
    packId: "qwen35-9b",
    dependsOnPackIds: ['llm-engine-ondevice'],
    capability: 'ondevice.llm',
    whenOnDeviceSettings: true,
  },
  {
    id: "smollm-135m",
    slot: 'llm',
    titleKey: "settings.ondevice.model.smollm_135m",
    install: 'pack',
    packId: "smollm-135m",
    dependsOnPackIds: ['llm-engine-ondevice'],
    capability: 'ondevice.llm',
    whenOnDeviceSettings: true,
  },
  {
    id: "minicpm5-2b",
    slot: 'llm',
    titleKey: "settings.ondevice.model.minicpm5_2b",
    install: 'pack',
    packId: "minicpm5-2b",
    dependsOnPackIds: ['llm-engine-ondevice'],
    capability: 'ondevice.llm',
    whenOnDeviceSettings: true,
  },
]
