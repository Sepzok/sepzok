/** Generated from on-device engine plugins. Do not edit. */
export type OnDeviceEngineCatalog = {
  groupId: string
  groupOrder: number
  order: number
  facadeOrder: number
  settingsPage: string
  manageMode: string
  parentId: string
}

export type OnDeviceEngineDecl = {
  pluginId: string
  slotBackendId: string
  backendId: string
  modality: string
  format: string
  nativeChannel: string
  nativeMethodPrefix: string
  kernelFacadeId: string
  slotId: string
  catalog: OnDeviceEngineCatalog | null
  archive: string
  wasmFile: string
  wasmRoot: string
  wasmGlue: readonly string[]
}

export const ONDEVICE_ENGINES: readonly OnDeviceEngineDecl[] = [
  {
    pluginId: "ondevice-engine-laya",
    slotBackendId: "decision-ondevice-ort",
    backendId: "ort",
    modality: "decision",
    format: "onnx",
    nativeChannel: "decisionRpc",
    nativeMethodPrefix: "",
    kernelFacadeId: "decision-ondevice-facade",
    slotId: "decision.ondevice",
    catalog: {
      groupId: "decision",
      groupOrder: 17,
      order: 11,
      facadeOrder: 10,
      settingsPage: "modules",
      manageMode: "conditional",
      parentId: "",
    },
    archive: "",
    wasmFile: "",
    wasmRoot: "",
    wasmGlue: [],
  },
  {
    pluginId: "ondevice-engine-ort",
    slotBackendId: "detect-ondevice-ort",
    backendId: "ort",
    modality: "detect",
    format: "onnx",
    nativeChannel: "detectRpc",
    nativeMethodPrefix: "detect/",
    kernelFacadeId: "detect-ondevice-facade",
    slotId: "vision.detect",
    catalog: {
      groupId: "detect",
      groupOrder: 15,
      order: 11,
      facadeOrder: 10,
      settingsPage: "modules",
      manageMode: "conditional",
      parentId: "",
    },
    archive: "",
    wasmFile: "",
    wasmRoot: "",
    wasmGlue: [],
  },
  {
    pluginId: "ondevice-engine-sdcpp",
    slotBackendId: "image-ondevice-sdcpp",
    backendId: "sdcpp",
    modality: "image",
    format: "safetensors",
    nativeChannel: "imageRpc",
    nativeMethodPrefix: "",
    kernelFacadeId: "image-ondevice-facade",
    slotId: "image.generate",
    catalog: {
      groupId: "image",
      groupOrder: 13,
      order: 11,
      facadeOrder: 10,
      settingsPage: "modules",
      manageMode: "conditional",
      parentId: "",
    },
    archive: "",
    wasmFile: "",
    wasmRoot: "",
    wasmGlue: [],
  },
  {
    pluginId: "ondevice-engine-llamacpp",
    slotBackendId: "llm-ondevice-llamacpp",
    backendId: "llamacpp",
    modality: "llm",
    format: "gguf",
    nativeChannel: "llmRpc",
    nativeMethodPrefix: "",
    kernelFacadeId: "",
    slotId: "chat.reply",
    catalog: {
      groupId: "slm",
      groupOrder: 12,
      order: 11,
      facadeOrder: 0,
      settingsPage: "ai-ondevice",
      manageMode: "conditional",
      parentId: "slm-chat-facade",
    },
    archive: "",
    wasmFile: "",
    wasmRoot: "",
    wasmGlue: [],
  },
  {
    pluginId: "ondevice-engine-ort",
    slotBackendId: "ocr-ondevice-rapid",
    backendId: "ort",
    modality: "ocr",
    format: "onnx",
    nativeChannel: "ocrRpc",
    nativeMethodPrefix: "ocr/",
    kernelFacadeId: "ocr-ondevice-facade",
    slotId: "vision.ocr",
    catalog: {
      groupId: "ocr",
      groupOrder: 14,
      order: 11,
      facadeOrder: 10,
      settingsPage: "modules",
      manageMode: "conditional",
      parentId: "",
    },
    archive: "",
    wasmFile: "",
    wasmRoot: "",
    wasmGlue: [],
  },
  {
    pluginId: "ondevice-engine-sherpa",
    slotBackendId: "ondevice-engine-sherpa",
    backendId: "sherpa",
    modality: "speech",
    format: "onnx",
    nativeChannel: "speechInferRpc",
    nativeMethodPrefix: "",
    kernelFacadeId: "",
    slotId: "",
    catalog: null,
    archive: "sherpa-onnx-1.13.5-arm64.tar.bz2",
    wasmFile: "sherpa-onnx-wasm-nodejs.wasm",
    wasmRoot: "/sherpa-onnx",
    wasmGlue: ["sherpa-onnx-wasm-nodejs.js","sherpa-onnx-asr.js","sherpa-onnx-tts.js","sherpa-onnx-wave.js","sepzok-speech-worker.js"],
  },
  {
    pluginId: "ondevice-engine-needle",
    slotBackendId: "ondevice-engine-needle",
    backendId: "needle",
    modality: "tool",
    format: "cact",
    nativeChannel: "",
    nativeMethodPrefix: "",
    kernelFacadeId: "",
    slotId: "",
    catalog: null,
    archive: "",
    wasmFile: "",
    wasmRoot: "",
    wasmGlue: [],
  },
]

export function ondeviceEngineByModality(modality: string): OnDeviceEngineDecl {
  const matches = ONDEVICE_ENGINES.filter((row) => row.modality === modality)
  const match = matches[0]
  if (matches.length !== 1 || !match) {
    throw new Error(`on-device engine modality ${modality} is not declared once`)
  }
  return match
}

export function ondeviceEngineByChannel(channel: string): OnDeviceEngineDecl | undefined {
  if (!channel) return undefined
  return ONDEVICE_ENGINES.find((row) => row.nativeChannel === channel)
}

export function ondeviceEngineBySlot(slotId: string): OnDeviceEngineDecl | undefined {
  if (!slotId) return undefined
  return ONDEVICE_ENGINES.find((row) => row.slotId === slotId)
}

export function ondeviceSlotBackendId(modality: string): string {
  return ondeviceEngineByModality(modality).slotBackendId
}

export function ondeviceSlotBackendIdForSlot(slotId: string): string {
  const match = ondeviceEngineBySlot(slotId)
  if (!match) throw new Error(`on-device engine slot ${slotId} is not declared`)
  return match.slotBackendId
}

export function ondeviceKernelFacadeId(slotId: string): string {
  const id = ondeviceEngineBySlot(slotId)?.kernelFacadeId
  if (!id) throw new Error(`on-device engine slot ${slotId} has no facade`)
  return id
}
