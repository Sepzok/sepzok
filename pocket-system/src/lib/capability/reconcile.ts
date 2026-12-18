/**
 * Reconcile registered host plugins: apply when ready+inject met, else dispose.
 */
import {
  applyHostPlugin,
  disposeHostPlugin,
  emitHostPluginChange,
  getRegisteredHostPlugin,
  isHostPluginApplied,
  isHostSpaceActive,
  listAppliedHostPluginIds,
  listRegisteredHostPlugins,
  pluginRequiredServices,
  type HostPluginDefinition,
  type HostRuntimeInput,
} from './context.ts'
import { appendFacadeLog } from './facadeLog.ts'
import { EXCLUSIVE_SERVICE_IDS } from './slots.ts'
import { HOST_SPACES, hostPluginProvidesSpace } from './hostSpaces.ts'
import { resolveHostPluginCatalogMeta } from './hostPluginMeta.ts'

function logPluginLifecycle(id: string, action: 'applied' | 'disposed' | 'refreshed'): void {
  const plugin = getRegisteredHostPlugin(id)
  if (!plugin?.slot) return
  appendFacadeLog({
    scope: 'lifecycle',
    pluginId: id,
    slotId: plugin.slot.id,
    level: action === 'disposed' ? 'w' : 'i',
    message: `${action} layer=${plugin.layer ?? '-'}`,
  })
}

function exclusivePriorityFor(plugin: HostPluginDefinition): number {
  const meta = resolveHostPluginCatalogMeta(plugin)
  return meta.exclusivePriority ?? 0
}

export type HostPluginBlockingReason =
  | { kind: 'toggle_off' }
  | { kind: 'not_ready' }
  | { kind: 'missing_service'; serviceId: string }
  | { kind: 'exclusive_blocked'; byPluginId: string; space: string }
  | { kind: 'ready_but_not_desired' }
  | { kind: 'missing_grant'; connectionId: string }
  | { kind: 'missing_host_plugin'; pluginId: string; space?: string }
  | { kind: 'runtime_inactive' }

export function computePluginBlockingReason(
  plugin: HostPluginDefinition,
  input: HostRuntimeInput,
  desired: Set<string>,
): HostPluginBlockingReason | null {
  if (desired.has(plugin.id)) return null
  if (plugin.hostUserToggle && !input.isHostPluginUserEnabled(plugin.id)) {
    return { kind: 'toggle_off' }
  }
  if (plugin.ready && !plugin.ready(input)) {
    return { kind: 'not_ready' }
  }
  const required = pluginRequiredServices(plugin)
  for (const serviceId of required) {
    if (isServiceActiveForInput(serviceId, input)) continue
    if (serviceSatisfiedByDesired(serviceId, desired, input)) continue
    return { kind: 'missing_service', serviceId }
  }
  for (const space of plugin.provides) {
    if (!EXCLUSIVE_SERVICE_IDS.has(space)) continue
    for (const other of listRegisteredHostPlugins()) {
      if (other.id === plugin.id) continue
      if (!hostPluginProvidesSpace(other, space)) continue
      if (!desired.has(other.id)) continue
      if (other.ready && !other.ready(input)) continue
      if (plugin.ready && !plugin.ready(input)) continue
      const pluginPri = exclusivePriorityFor(plugin)
      const otherPri = exclusivePriorityFor(other)
      if (otherPri > pluginPri) {
        return { kind: 'exclusive_blocked', byPluginId: other.id, space }
      }
      if (otherPri === pluginPri && other.id < plugin.id) {
        return { kind: 'exclusive_blocked', byPluginId: other.id, space }
      }
    }
  }
  if (plugin.ready?.(input)) return { kind: 'ready_but_not_desired' }
  return { kind: 'not_ready' }
}

function isServiceActiveForInput(
  serviceId: string,
  input: HostRuntimeInput,
): boolean {
  if (serviceId === HOST_SPACES.accountSession && !input.hasCloudSession) {
    return false
  }
  return isHostSpaceActive(serviceId)
}

function serviceSatisfiedByDesired(
  serviceId: string,
  desired: Set<string>,
  input: HostRuntimeInput,
): boolean {
  if (
    serviceId === HOST_SPACES.accountSession &&
    !input.hasCloudSession
  ) {
    return false
  }
  if (
    serviceId === HOST_SPACES.accountSession &&
    input.hasCloudSession &&
    desired.has('account')
  ) {
    return true
  }
  const plugins = listRegisteredHostPlugins()
  return plugins.some(
    (p) => desired.has(p.id) && hostPluginProvidesSpace(p, serviceId),
  )
}

function requirementsMet(
  def: HostPluginDefinition,
  desired: Set<string>,
  input: HostRuntimeInput,
): boolean {
  const required = pluginRequiredServices(def)
  if (!required.length) return true
  return required.every((serviceId) => {
    if (isServiceActiveForInput(serviceId, input)) return true
    return serviceSatisfiedByDesired(serviceId, desired, input)
  })
}

function userToggleAllows(plugin: HostPluginDefinition, input: HostRuntimeInput): boolean {
  if (!plugin.hostUserToggle) return true
  return input.isHostPluginUserEnabled(plugin.id)
}

function exclusiveConflict(
  plugin: HostPluginDefinition,
  desired: Set<string>,
  input: HostRuntimeInput,
): boolean {
  for (const space of plugin.provides) {
    if (!EXCLUSIVE_SERVICE_IDS.has(space)) continue
    for (const other of listRegisteredHostPlugins()) {
      if (other.id === plugin.id) continue
      if (!hostPluginProvidesSpace(other, space)) continue
      if (!desired.has(other.id)) continue
      if (other.ready && !other.ready(input)) continue
      if (plugin.ready && !plugin.ready(input)) continue
      const pluginPri = exclusivePriorityFor(plugin)
      const otherPri = exclusivePriorityFor(other)
      if (otherPri > pluginPri) return true
      if (otherPri < pluginPri) continue
      if (other.id < plugin.id) return true
    }
  }
  return false
}

export function computeDesiredHostPlugins(
  input: HostRuntimeInput,
): Set<string> {
  const plugins = listRegisteredHostPlugins()
  const desired = new Set<string>()
  let grew = true
  while (grew) {
    grew = false
    for (const plugin of plugins) {
      if (desired.has(plugin.id)) continue
      if (!userToggleAllows(plugin, input)) continue
      if (plugin.ready && !plugin.ready(input)) continue
      if (!requirementsMet(plugin, desired, input)) continue
      if (exclusiveConflict(plugin, desired, input)) continue
      desired.add(plugin.id)
      grew = true
    }
  }
  dedupeExclusiveDesired(desired, input)
  return desired
}

function dedupeExclusiveDesired(
  desired: Set<string>,
  input: HostRuntimeInput,
): void {
  const plugins = listRegisteredHostPlugins()
  for (const space of EXCLUSIVE_SERVICE_IDS) {
    const candidates = plugins.filter(
      (p) =>
        desired.has(p.id) &&
        hostPluginProvidesSpace(p, space) &&
        (!p.ready || p.ready(input)),
    )
    if (candidates.length <= 1) continue
    let best = candidates[0]!
    for (const plugin of candidates.slice(1)) {
      const bestPri = exclusivePriorityFor(best)
      const pluginPri = exclusivePriorityFor(plugin)
      if (pluginPri > bestPri) best = plugin
      else if (pluginPri === bestPri && plugin.id < best.id) best = plugin
    }
    for (const plugin of candidates) {
      if (plugin.id !== best.id) desired.delete(plugin.id)
    }
  }
}

export function reconcileHostPlugins(input: HostRuntimeInput): {
  applied: string[]
  disposed: string[]
} {
  const desired = computeDesiredHostPlugins(input)
  const disposed: string[] = []
  for (const id of [...listAppliedHostPluginIds()].reverse()) {
    if (desired.has(id)) continue
    disposeHostPlugin(id)
    disposed.push(id)
    logPluginLifecycle(id, 'disposed')
  }
  const applied: string[] = []
  const wave = [...desired]
  let progressed = true
  while (progressed) {
    progressed = false
    for (const id of wave) {
      if (isHostPluginApplied(id)) continue
      const plugin = listRegisteredHostPlugins().find((p) => p.id === id)
      if (!plugin) continue
      const providersReady = pluginRequiredServices(plugin).every((serviceId) => {
        if (isServiceActiveForInput(serviceId, input)) return true
        return listRegisteredHostPlugins().some(
          (p) =>
            isHostPluginApplied(p.id) && hostPluginProvidesSpace(p, serviceId),
        )
      })
      if (!providersReady && pluginRequiredServices(plugin).length) continue
      applyHostPlugin(id)
      applied.push(id)
      logPluginLifecycle(id, 'applied')
      progressed = true
    }
  }
  if (applied.length || disposed.length) emitHostPluginChange()
  return { applied, disposed }
}

/** Re-apply when session/gate state changes but plugin stays desired. */
export function refreshAppliedHostPlugin(id: string): void {
  if (!isHostPluginApplied(id)) return
  disposeHostPlugin(id)
  applyHostPlugin(id)
  logPluginLifecycle(id, 'refreshed')
}
