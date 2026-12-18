import type { HostRuntimeInput } from './centralRegistry.generated.ts'
import {
  isHttpCapabilityConnection,
  isMcpCapabilityConnection,
} from './hostPluginConnections.ts'
import { pluginRouteEnabled } from './pluginRoutes.assembled.ts'
import type {
  HostPlugin,
  HostPluginKind,
  HostPluginStateInput,
  HostPluginStateResolver,
} from './hostPluginTypes.ts'
import type { FiberState } from './types.ts'
import { isLocalWebSearchEngine } from '../webSearch/engineRegistry.ts'
import {
  SPEECH_ASR_CLOUD_ID,
  SPEECH_TTS_CLOUD_ID,
} from '../speech/ondevice/ids.ts'

export function resolveActive(): FiberState {
  return 'active'
}

export function resolveHome(
  _plugin: HostPlugin,
  input: HostPluginStateInput,
): FiberState {
  return input.homeSelected === false ? 'pending' : 'active'
}

export function resolveStudioChrome(
  _plugin: HostPlugin,
  input: HostPluginStateInput,
): FiberState {
  return input.chromeSelected === false ? 'pending' : 'active'
}

export function resolveLlmLocal(
  _plugin: HostPlugin,
  input: HostPluginStateInput,
): FiberState {
  if (!input.hasLocalLlmKey) return 'pending'
  return input.aiTransport === 'byok' ? 'active' : 'degraded'
}

export function resolveLlmOnline(
  _plugin: HostPlugin,
  input: HostPluginStateInput,
): FiberState {
  if (!input.cloudEnabled) return 'pending'
  return input.aiTransport === 'pocket_proxy' ? 'active' : 'degraded'
}

export function resolveLlmOndevice(
  _plugin: HostPlugin,
  input: HostPluginStateInput,
): FiberState {
  if (!input.installedLlmModelIds?.length) return 'pending'
  return 'active'
}

export function resolveWebSearch(
  _plugin: HostPlugin,
  input: HostPluginStateInput,
): FiberState {
  if (isLocalWebSearchEngine(input.webSearchEngine)) return 'active'
  if (!input.cloudEnabled) return 'pending'
  return input.fiberState || 'pending'
}

export function resolveSpeechDirection(
  direction: 'asr' | 'tts',
  form: 'cloud' | 'ondevice',
): HostPluginStateResolver {
  return (plugin, input) => {
    const selected =
      direction === 'asr'
        ? input.speechAsrPluginId || SPEECH_ASR_CLOUD_ID
        : input.speechTtsPluginId || SPEECH_TTS_CLOUD_ID
    if (form === 'ondevice') {
      const installed = input.installedSpeechPackIds?.includes(plugin.id)
      if (!installed) return 'pending'
      return selected === plugin.id ? 'active' : 'degraded'
    }
    if (selected !== plugin.id) {
      return input.fiberState === 'active' ? 'degraded' : 'pending'
    }
    return input.fiberState || 'pending'
  }
}

export function catalogVisibleFor(routeId: string): () => boolean {
  return () => pluginRouteEnabled(routeId)
}

export function watchDeclaredFiber(
  resolveState: HostPluginStateResolver,
  facts: {
    id: string
    kind: HostPluginKind
    fiberId?: string
    connectionKind?: 'http' | 'mcp'
    homePresetId?: string
  },
): (input: HostRuntimeInput) => FiberState | undefined {
  const plugin: HostPlugin = {
    id: facts.id,
    kind: facts.kind,
    resolveState,
    space: '',
    provides: [],
    requires: [],
    layer: 'L0',
    titleKey: '',
    summaryKey: '',
  }
  return (input) => {
    if (!facts.fiberId && !facts.connectionKind) return undefined
    return resolveState(plugin, {
      fiberState: input.fiberState(facts.fiberId ?? '') as FiberState | undefined,
      aiTransport: input.aiTransport,
      hasLocalLlmKey: input.hasLocalLlmKey,
      cloudEnabled: input.cloudEnabled,
      webSearchEngine: input.webSearchEngine,
      p3dGranted: input.p3dGranted,
      drawGranted: input.drawGranted,
      voxelGranted: input.voxelGranted,
      hasHttpConnection: input.connections.some(isHttpCapabilityConnection),
      hasMcpConnection: input.connections.some(isMcpCapabilityConnection),
      homeSelected:
        facts.kind !== 'home' ||
        input.activeHomePluginId === facts.id ||
        (facts.homePresetId
          ? input.activeHomePluginId === facts.homePresetId
          : false),
      chromeSelected:
        facts.kind !== 'studio-chrome' ||
        input.activeStudioChromeId === facts.id,
      speechAsrPluginId: input.speechAsrPluginId,
      speechTtsPluginId: input.speechTtsPluginId,
      installedSpeechPackIds: input.installedSpeechPackIds,
      installedLlmModelIds: input.installedLlmModelIds,
    })
  }
}

export function resolveDrawModule(
  _plugin: HostPlugin,
  input: HostPluginStateInput,
): FiberState {
  if (!pluginRouteEnabled('draw')) return 'pending'
  return input.drawGranted ? 'active' : 'pending'
}

export function resolveVoxelModule(): FiberState {
  return pluginRouteEnabled('voxel') ? 'active' : 'pending'
}

export function resolveHttpConnection(
  _plugin: HostPlugin,
  input: HostPluginStateInput,
): FiberState {
  if (!input.hasHttpConnection) return 'pending'
  return input.fiberState || 'active'
}

export function resolveMcpConnection(
  _plugin: HostPlugin,
  input: HostPluginStateInput,
): FiberState {
  if (!input.hasMcpConnection) return 'pending'
  return input.fiberState || 'active'
}

export function resolveFiber(
  _plugin: HostPlugin,
  input: HostPluginStateInput,
): FiberState {
  return input.fiberState || 'pending'
}

export const HOST_PLUGIN_STATE_RESOLVERS = {
  resolveActive,
  resolveDrawModule,
  resolveFiber,
  resolveHome,
  resolveHttpConnection,
  resolveLlmLocal,
  resolveLlmOndevice,
  resolveLlmOnline,
  resolveMcpConnection,
  resolveStudioChrome,
  resolveVoxelModule,
  resolveWebSearch,
} as const

export function resolveStateByName(name: string): HostPluginStateResolver {
  if (!Object.prototype.hasOwnProperty.call(HOST_PLUGIN_STATE_RESOLVERS, name)) {
    throw new Error(`unknown host plugin state resolver: ${name}`)
  }
  return HOST_PLUGIN_STATE_RESOLVERS[name as keyof typeof HOST_PLUGIN_STATE_RESOLVERS]
}
