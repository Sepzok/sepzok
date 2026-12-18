import { hostModulesOn } from '../distribution/mode.ts'
import { capabilityOn } from './query.ts'
import { isHostModuleEnabled } from '../distribution/hostModulePreview.ts'
import type { HostPlugin } from './hostPluginTypes.ts'
import { HOST_SPACES } from './hostSpaces.ts'
import {
  isHttpCapabilityConnection,
  isMcpCapabilityConnection,
} from './hostPlugins.ts'
import {
  getRegisteredHostPlugin,
  registerHostPlugin,
  type HostPluginApply,
  type HostPluginContext,
  type HostPluginReady,
  type HostRuntimeInput,
  type HostServiceInject,
} from './context.ts'
import type { HostContribution } from './contributions.ts'
import {
  catalogMetaForPluginId,
  type HostPluginCatalogMeta,
} from './hostPluginMeta.ts'
import { getServiceProfile } from '../cloud/serviceProfile.ts'
import { registerPluginMessages } from '../i18n/pluginCatalog.ts'
import type { PluginMessageBundle } from '../i18n/pluginMessages.ts'

function contributionKey(contribution: HostContribution): string {
  return `${contribution.point}\0${contribution.id}`
}

function mergeHostContributions(
  ...lists: Array<HostContribution[] | undefined>
): HostContribution[] {
  const merged = new Map<string, HostContribution>()
  for (const list of lists) {
    if (!list) continue
    for (const row of list) {
      const key = contributionKey(row)
      if (!merged.has(key)) merged.set(key, row)
    }
  }
  return [...merged.values()]
}

export type HostUnitGates = {
  hostModuleEnabled(id: 'draw' | 'voxel'): boolean
  fiberActive(input: HostRuntimeInput, fiberId: string): boolean
  httpConnection(connection: HostRuntimeInput['connections'][number]): boolean
  mcpConnection(connection: HostRuntimeInput['connections'][number]): boolean
}

export type HostUnitRegistration = {
  /** Dedicated registrar owns this id. The catalog loop does not register it again. */
  skipGeneric?: boolean
  /** Registers the backend. Present only in the bundles that import this unit. */
  install?: () => void
  /** Absent when the shipping profile turns host modules off. */
  skipWhenHostModulesOff?: boolean
  /** Settings catalog lists the unit unless this is false. */
  settingsVisible?: boolean
  ready?: (input: HostRuntimeInput, gates: HostUnitGates) => boolean
  apply?: (ctx: HostPluginContext, plugin: HostPlugin, gates: HostUnitGates) => void
  contributions?: HostContribution[]
  /** zh-CN and en text this plugin owns. Registered before install(). */
  messages?: PluginMessageBundle
  /** Settings catalog metadata this unit owns; merged over the kernel defaults. */
  catalog?: HostPluginCatalogMeta
  /** Generic registration is skipped until this shipping capability is on. */
  requireCapability?: string
}

const gates: HostUnitGates = {
  hostModuleEnabled(id) {
    return isHostModuleEnabled(id)
  },
  fiberActive(input, fiberId) {
    return input.fiberState(fiberId) === 'active'
  },
  httpConnection(connection) {
    return isHttpCapabilityConnection(connection)
  },
  mcpConnection(connection) {
    return isMcpCapabilityConnection(connection)
  },
}

function injectFor(meta: HostPlugin): HostServiceInject | undefined {
  if (meta.requires.includes(HOST_SPACES.studioSurface)) {
    return { required: [HOST_SPACES.studioSurface] }
  }
  if (meta.requires.includes(HOST_SPACES.accountSession)) {
    return { required: [HOST_SPACES.accountSession] }
  }
  if (meta.requires.includes(HOST_SPACES.speechIme)) {
    return { required: [HOST_SPACES.speechIme] }
  }
  return undefined
}

function defaultApply(plugin: HostPlugin): HostPluginApply {
  return (ctx) => {
    ctx.provide(plugin.space, { id: plugin.id })
  }
}

function catalogPluginReady(plugin: HostPlugin): HostPluginReady {
  if (plugin.id === 'cloud-official') {
    return () => getServiceProfile() === 'official'
  }
  if (plugin.id === 'cloud-selfhost') {
    return () => getServiceProfile() === 'selfhost'
  }
  return () => true
}

export function registerCatalogHostPlugin(
  plugin: HostPlugin,
  registration: HostUnitRegistration = {},
): void {
  registerPluginMessages(registration.messages)
  registration.install?.()
  if (registration.skipGeneric) {
    const pluginContributions = (
      plugin as HostPlugin & { contributions?: HostContribution[] }
    ).contributions
    const contributions = mergeHostContributions(
      pluginContributions,
      registration.contributions,
      getRegisteredHostPlugin(plugin.id)?.contributions,
    )
    const existing = getRegisteredHostPlugin(plugin.id)
    if (existing) {
      if (contributions.length > 0) {
        registerHostPlugin({
          ...plugin,
          catalog: catalogMetaForPluginId(plugin.id, registration.catalog),
          settingsVisible: registration.settingsVisible !== false,
          ready: catalogPluginReady(plugin),
          apply: defaultApply(plugin),
          contributions,
        })
      }
      return
    }
    if (contributions.length > 0) {
      registerHostPlugin({
        ...plugin,
        catalog: catalogMetaForPluginId(plugin.id, registration.catalog),
        settingsVisible: registration.settingsVisible !== false,
        ready: catalogPluginReady(plugin),
        apply: defaultApply(plugin),
        contributions,
      })
      return
    }
    /** Cloud/commercial backends use skipGeneric without contributions or unit catalog. */
    if (registration.catalog === undefined) {
      registerHostPlugin({
        ...plugin,
        catalog: catalogMetaForPluginId(plugin.id, registration.catalog),
        settingsVisible: registration.settingsVisible !== false,
        ready: catalogPluginReady(plugin),
        apply: defaultApply(plugin),
        contributions: undefined,
      })
      return
    }
  }
  if (registration.requireCapability && !capabilityOn(registration.requireCapability)) {
    return
  }
  if (registration.skipWhenHostModulesOff && !hostModulesOn()) return
  const ready: HostPluginReady = registration.ready
    ? (input) => registration.ready!(input, gates)
    : () => true
  const apply: HostPluginApply = registration.apply
    ? (ctx) => registration.apply!(ctx, plugin, gates)
    : defaultApply(plugin)
  const pluginContributions = (
    plugin as HostPlugin & { contributions?: HostContribution[] }
  ).contributions
  const contributions = mergeHostContributions(
    pluginContributions,
    registration.contributions,
    getRegisteredHostPlugin(plugin.id)?.contributions,
  )
  registerHostPlugin({
    ...plugin,
    catalog: catalogMetaForPluginId(plugin.id, registration.catalog),
    settingsVisible: registration.settingsVisible !== false,
    inject: injectFor(plugin),
    ready,
    apply,
    contributions: contributions.length > 0 ? contributions : undefined,
  })
}
