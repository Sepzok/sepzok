/**
 * Host plugins — time (fiber) × space (inject token).
 *
 * Compile-time official modules + declarative community connection instances.
 * Not a Cordis runtime. Light apps stay sandboxed. Sepzok 3D / Play stay first-level
 * host modules (never iframe / .sepzok.json).
 */
import type { FiberState } from './types.ts'
import {
  getRegisteredHostPlugin,
  listRegisteredHostPlugins,
} from './context.ts'

import type { HostPlugin, HostPluginKind, HostPluginStateInput } from './hostPluginTypes.ts'
import { HOST_PLUGINS } from './hostPlugins.assembled.ts'

export type { HostPluginConnectionHint } from './hostPluginConnections.ts'
export {
  isHttpCapabilityConnection,
  isMcpCapabilityConnection,
} from './hostPluginConnections.ts'

export type {
  DeviceDirection,
  HostLayer,
  HostPlugin,
  HostPluginKind,
  LlmDeviceFit,
  LlmForm,
  LlmNeed,
  LlmWeightKind,
  SpeechDirection,
  SpeechForm,
} from './hostPluginTypes.ts'
export type { HostPluginStateInput as HostPluginStatusInput } from './hostPluginTypes.ts'
// 空间表定义在 hostSpaces.ts。从本文件取值会先装入 assembled 目录。
export { HOST_SPACES } from './hostSpaces.ts'
export { HOST_PLUGINS }

export function isHostPluginCatalogVisible(
  plugin: Pick<HostPlugin, 'catalogVisible'>,
): boolean {
  if (!plugin.catalogVisible) return true
  return plugin.catalogVisible()
}

function catalogPlugins(): HostPlugin[] {
  const registered = listRegisteredHostPlugins()
  const source = registered.length
    ? registered.filter((p) => p.settingsVisible !== false)
    : HOST_PLUGINS
  return source.filter(isHostPluginCatalogVisible)
}

export function listHostPlugins(): HostPlugin[] {
  return catalogPlugins()
}

export function getHostPlugin(id: string): HostPlugin | undefined {
  return getRegisteredHostPlugin(id) ?? HOST_PLUGINS.find((p) => p.id === id)
}

export function hostPluginsByKind(kind: HostPluginKind): HostPlugin[] {
  return catalogPlugins().filter((p) => p.kind === kind)
}

import { hostPluginProvidesSpace } from './hostSpaces.ts'
export { hostPluginProvidesSpace }

export function hostPluginsProviding(space: string): HostPlugin[] {
  const source = listRegisteredHostPlugins().length
    ? listRegisteredHostPlugins()
    : HOST_PLUGINS
  return source.filter((p) => hostPluginProvidesSpace(p, space))
}

function requirementProviderState(
  plugin: HostPlugin,
  states: Map<string, FiberState>,
): FiberState {
  const tracked = states.get(plugin.id)
  if (tracked !== undefined) return tracked
  return resolveHostPluginState(plugin)
}

export function resolveHostPluginState(
  plugin: HostPlugin,
  input: HostPluginStateInput = {},
): FiberState {
  return plugin.resolveState(plugin, input)
}

/** True when every required space has at least one active provider. */
export function hostPluginRequirementsMet(
  plugin: HostPlugin,
  states: Map<string, FiberState>,
): boolean {
  return plugin.requires.every((space) =>
    hostPluginsProviding(space).some(
      (p) => requirementProviderState(p, states) === 'active',
    ),
  )
}
