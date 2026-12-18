import type { HostPluginKind, HostRuntimeInput } from './centralRegistry.generated.ts'
import type { FiberState } from './types.ts'

export type { HostPluginKind }

export type HostLayer = 'L0' | 'L1' | 'L2'

export type LlmForm = 'local' | 'online' | 'ondevice'
export type LlmNeed = 'chat' | 'rag' | 'vision'
export type LlmWeightKind = 'gguf' | 'task' | 'pte'
export type LlmDeviceFit = {
  abi: string[]
  minTotalRamMb: number
  gpuHint?: 'adreno' | 'mali' | 'none'
}
export type SpeechDirection = 'mic' | 'asr' | 'tts'
export type SpeechForm = 'cloud' | 'ondevice'
export type DeviceDirection =
  | 'orientation'
  | 'wake'
  | 'haptic'
  | 'media'
  | 'activity'
  | 'motion'

export interface HostPluginStateInput {
  fiberState?: FiberState
  aiTransport?: 'byok' | 'pocket_proxy' | 'ondevice' | 'off'
  hasLocalLlmKey?: boolean
  cloudEnabled?: boolean
  p3dGranted?: boolean
  drawGranted?: boolean
  voxelGranted?: boolean
  hasHttpConnection?: boolean
  hasMcpConnection?: boolean
  homeSelected?: boolean
  chromeSelected?: boolean
  speechAsrPluginId?: string
  speechTtsPluginId?: string
  installedSpeechPackIds?: string[]
  installedLlmModelIds?: string[]
  webSearchEngine?: string
}

export type HostPluginStateResolver = (
  plugin: HostPlugin,
  input: HostPluginStateInput,
) => FiberState

export interface HostPlugin {
  id: string
  kind: HostPluginKind
  /** Inject space. Consumers declare requires[]; providers declare provides[]. */
  space: string
  provides: string[]
  requires: string[]
  layer: HostLayer
  titleKey: string
  summaryKey: string
  /** The unit declares how its fiber state is decided. */
  resolveState: HostPluginStateResolver
  /** Absent means the settings catalog lists the unit. */
  catalogVisible?: () => boolean
  /** Used when the catalog manage mode is selection. */
  selected?: (input: {
    activeHomePluginId: string
    activeSkinId: string
    activeStudioChromeId: string
    speechAsrPluginId: string
    speechTtsPluginId: string
  }) => boolean
  /** Absent means this unit does not report a fiber row. */
  readFiberState?: (input: HostRuntimeInput) => FiberState | undefined
}
