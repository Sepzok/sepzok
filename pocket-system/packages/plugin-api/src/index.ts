export type { ExtensionPoint, SlotPolicy } from './points.ts'
export { KERNEL_EXTENSION_POINTS } from './points.ts'
export { migratePluginData } from './storage.ts'
export type { PluginMigration, StoredPluginData } from './storage.ts'

export type PluginCaller = 'host' | 'light-app'

export type PluginMethod = {
  name: string
  caller: PluginCaller
}

export type PluginApi = {
  methods: PluginMethod[]
  events: string[]
}

export type PluginManifest = {
  id: string
  apiVersion: string
  provides: string[]
  distribution: 'open' | 'commercial' | 'staging'
  requires?: string[]
  requiresAny?: string[]
  conflicts?: string[]
  status?: 'active' | 'wip'
  delivery?: 'compiled' | 'bundled' | 'download'
  storeSafe?: boolean
  license?: string
  exclusive?: boolean
  stub?: boolean
}

export type PluginSetup = {
  id: string
  manifest: PluginManifest
  api: PluginApi
  call(method: string, body: unknown): Promise<unknown>
}

export type DefinedPlugin = {
  manifest: PluginManifest
  api: PluginApi
  call(method: string, body: unknown): Promise<unknown>
}

export function definePlugin(plugin: DefinedPlugin): DefinedPlugin {
  return plugin
}

export type RegisteredPlugin = DefinedPlugin & { active: boolean }

export { registerGamepadBridge, currentGamepadBridge } from '../../../src/lib/gamepadBridge.ts'
export type {
  GamepadBridge,
  GamepadBridgeRequest,
  GamepadBridgeMethod,
  GamepadHostEvent,
  GamepadHostEventHandler,
} from '../../../src/lib/gamepadBridge.ts'
export type { HostUnitRegistration } from '../../../src/lib/capability/hostUnitRegistration.ts'
export type { HostPlugin } from '../../../src/lib/capability/hostPluginTypes.ts'
export { HOST_SPACES } from '../../../src/lib/capability/hostSpaces.ts'
export { resolveActive } from '../../../src/lib/capability/hostPluginState.ts'

export function createPluginHost(plugins: DefinedPlugin[]) {
  const byId = new Map<string, RegisteredPlugin>()
  for (const plugin of plugins) {
    if (byId.has(plugin.manifest.id)) {
      throw new Error(`duplicate plugin ${plugin.manifest.id}`)
    }
    byId.set(plugin.manifest.id, { ...plugin, active: true })
  }
  return {
    list(): string[] {
      return [...byId.values()].filter((plugin) => plugin.active).map((plugin) => plugin.manifest.id)
    },
    async call(pluginId: string, method: string, body: unknown): Promise<unknown> {
      const plugin = byId.get(pluginId)
      if (!plugin || !plugin.active) {
        throw new Error(`plugin not installed: ${pluginId}`)
      }
      const known = plugin.api.methods.some((row) => row.name === method)
      if (!known) throw new Error(`unknown method ${pluginId}.${method}`)
      return plugin.call(method, body)
    },
    remove(pluginId: string): void {
      const plugin = byId.get(pluginId)
      if (plugin) plugin.active = false
    },
  }
}
