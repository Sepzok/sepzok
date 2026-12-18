/**
 * Host plugin context — apply / dispose / inject / reversible effects.
 * Not a Cordis runtime. Official plugins are compile-time modules.
 */
import {
  emitHostServiceGone,
  emitHostServiceReady,
} from './hostServiceEvents.ts'
import type { HostContribution } from './contributions.ts'
import type { HostPluginCatalogMeta } from './hostPluginMeta.ts'
import type { HostPlugin } from './hostPlugins.ts'
import type { HostRuntimeInput } from './centralRegistry.generated.ts'
import type { HostPluginSlot } from './slots.ts'
import { unregisterSlotBackend } from './slots.ts'

export const HOST_PLUGIN_EVENT = 'pocket-host-plugin-changed'

export type HostServiceInject = {
  required?: string[]
  optional?: string[]
}

export type HostPluginApply = (ctx: HostPluginContext) => void

export type { HostRuntimeInput }

export type HostPluginReady = (input: HostRuntimeInput) => boolean

export interface HostPluginDefinition extends HostPlugin {
  /** Compile-time official vs gateway vs runtime instance. */
  source?: 'official' | 'gateway' | 'runtime'
  /** Gateway manifest permission whitelist (E2). */
  permissions?: string[]
  /** Hide from the settings catalog (homes v1–v6, skins). */
  settingsVisible?: boolean
  /** User toggle for plugins that change host chrome (tabs, gates, etc.). */
  hostUserToggle?: {
    defaultEnabled: boolean
  }
  ready?: HostPluginReady
  apply?: HostPluginApply
  /** Cordis-style inject; `requires` mirrors inject.required when set. */
  inject?: HostServiceInject
  slot?: HostPluginSlot
  contributions?: HostContribution[]
  /** Settings catalog: group, hierarchy, dependencies, manage mode. */
  catalog?: HostPluginCatalogMeta
}

export interface HostPluginContext {
  plugin: HostPluginDefinition
  provide(space: string, impl?: unknown): void
  inject<T = unknown>(space: string): T | undefined
  effect(setup: () => void | (() => void)): void
}

type AppliedSession = {
  def: HostPluginDefinition
  effects: Array<() => void>
  spaces: string[]
}

const registry = new Map<string, HostPluginDefinition>()
const applied = new Map<string, AppliedSession>()
const spaceStack = new Map<string, Array<{ pluginId: string; impl: unknown }>>()
let applyOrder: string[] = []

function emit(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(HOST_PLUGIN_EVENT))
}

export function pluginRequiredServices(def: HostPluginDefinition): string[] {
  if (def.inject?.required?.length) return def.inject.required
  return def.requires
}

export function registerHostPlugin(def: HostPluginDefinition): void {
  registry.set(def.id, def)
}

export function unregisterHostPlugin(id: string): void {
  disposeHostPlugin(id)
  registry.delete(id)
}

export function listRegisteredHostPlugins(): HostPluginDefinition[] {
  return [...registry.values()].sort((a, b) => a.id.localeCompare(b.id))
}

export function getRegisteredHostPlugin(
  id: string,
): HostPluginDefinition | undefined {
  return registry.get(id)
}

export function isHostPluginApplied(id: string): boolean {
  return applied.has(id)
}

export function isHostSpaceActive(space: string): boolean {
  return (spaceStack.get(space)?.length ?? 0) > 0
}

export function injectHostSpace<T = unknown>(space: string): T | undefined {
  const stack = spaceStack.get(space)
  if (!stack?.length) return undefined
  return stack[stack.length - 1]!.impl as T
}

export function listAppliedHostPluginIds(): string[] {
  return [...applyOrder]
}

/** Debug snapshot: space id → applied plugin ids (top to bottom). */
export function snapshotHostSpaceStack(): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const [space, stack] of spaceStack.entries()) {
    out[space] = stack.map((row) => row.pluginId)
  }
  return out
}

function provideSpace(pluginId: string, space: string, impl: unknown): void {
  const stack = spaceStack.get(space) ?? []
  const wasActive = stack.length > 0
  const existing = stack.findIndex((row) => row.pluginId === pluginId)
  if (existing >= 0) stack.splice(existing, 1)
  stack.push({ pluginId, impl })
  spaceStack.set(space, stack)
  if (!wasActive) emitHostServiceReady(space)
}

function retractPluginSpaces(pluginId: string, spaces: string[]): void {
  for (const space of spaces) {
    const stack = spaceStack.get(space)
    if (!stack) continue
    const next = stack.filter((row) => row.pluginId !== pluginId)
    if (next.length) spaceStack.set(space, next)
    else {
      spaceStack.delete(space)
      emitHostServiceGone(space)
    }
  }
}

export function applyHostPlugin(id: string): void {
  if (applied.has(id)) return
  const def = registry.get(id)
  if (!def) throw new Error(`unknown host plugin: ${id}`)
  const session: AppliedSession = { def, effects: [], spaces: [] }
  const ctx: HostPluginContext = {
    plugin: def,
    provide(space, impl) {
      session.spaces.push(space)
      provideSpace(id, space, impl)
    },
    inject: injectHostSpace,
    effect(setup) {
      const teardown = setup()
      if (typeof teardown === 'function') session.effects.push(teardown)
    },
  }
  def.apply?.(ctx)
  for (const space of def.provides) {
    if (!session.spaces.includes(space)) {
      session.spaces.push(space)
      provideSpace(id, space, { id })
    }
  }
  applied.set(id, session)
  applyOrder.push(id)
}

export function disposeHostPlugin(id: string): void {
  const session = applied.get(id)
  if (!session) return
  for (let i = session.effects.length - 1; i >= 0; i--) {
    try {
      session.effects[i]!()
    } catch {
      /* disposer must not block remaining teardowns */
    }
  }
  retractPluginSpaces(id, session.spaces)
  unregisterSlotBackend(id)
  applied.delete(id)
  applyOrder = applyOrder.filter((row) => row !== id)
}

export function resetHostPluginRuntimeForTests(): void {
  for (const id of [...applyOrder].reverse()) disposeHostPlugin(id)
  registry.clear()
  applied.clear()
  spaceStack.clear()
  applyOrder = []
}

export function subscribeHostPlugins(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener(HOST_PLUGIN_EVENT, listener)
  return () => window.removeEventListener(HOST_PLUGIN_EVENT, listener)
}

export function emitHostPluginChange(): void {
  emit()
}
