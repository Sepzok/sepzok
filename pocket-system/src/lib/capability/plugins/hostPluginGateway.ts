/** permanent kernel bootstrap — gateway-declared host plugins (Phase E1, E2 hardened). */
import { isGatewayPaired } from '../../gateway/client.ts'
import {
  getRegisteredHostPlugin,
  listRegisteredHostPlugins,
  registerHostPlugin,
  unregisterHostPlugin,
  type HostPluginDefinition,
  type HostRuntimeInput,
} from '../context.ts'
import {
  GATEWAY_MAX_EXCLUSIVE_PRIORITY,
  parseHostPluginManifest,
  type HostPluginManifest,
} from '../hostPluginManifest.ts'
import { collectHostRuntimeInput } from '../input.ts'
import { reconcileHostPlugins } from '../reconcile.ts'
import { resolveHostPluginCatalogMeta } from '../hostPluginMeta.ts'
import { resolveStateByName } from '../hostPluginState.ts'

export const GATEWAY_HOST_PLUGIN_PREFIX = 'gateway-host:'

export function gatewayHostPluginId(manifestId: string): string {
  return `${GATEWAY_HOST_PLUGIN_PREFIX}${manifestId}`
}

export function gatewayHostPluginReady(
  _manifest: HostPluginManifest,
): (input: HostRuntimeInput) => boolean {
  return (_input: HostRuntimeInput) => isGatewayPaired()
}

function registerFromManifest(manifest: HostPluginManifest): void {
  const id = gatewayHostPluginId(manifest.id)
  const space = manifest.provides[0]!
  const resolveState = resolveStateByName(manifest.resolveState)
  const def: HostPluginDefinition = {
    id,
    kind: manifest.kind,
    resolveState,
    space,
    provides: [...manifest.provides],
    requires: [...manifest.requires],
    layer: manifest.layer,
    titleKey: manifest.titleKey,
    summaryKey: manifest.summaryKey,
    source: 'gateway',
    permissions: manifest.permissions,
    settingsVisible: true,
    hostUserToggle: { defaultEnabled: false },
    catalog: {
      ...resolveHostPluginCatalogMeta({
        id,
        kind: manifest.kind,
        resolveState,
        space,
        provides: manifest.provides,
        requires: manifest.requires,
        layer: manifest.layer,
        titleKey: manifest.titleKey,
        summaryKey: manifest.summaryKey,
      }),
      exclusivePriority: Math.min(
        manifest.exclusivePriority ?? 0,
        GATEWAY_MAX_EXCLUSIVE_PRIORITY,
      ),
      source: 'gateway',
    },
    ready: gatewayHostPluginReady(manifest),
    apply: (ctx) => {
      ctx.provide(space, { id, source: 'gateway' })
    },
    contributions: (manifest.contributions ?? []).map((c) => ({
      ...c,
      pluginId: id,
    })),
  }
  registerHostPlugin(def)
}

export function syncHostPluginInstances(manifests: unknown[]): void {
  const keep = new Set<string>()
  for (const raw of manifests) {
    const manifest = parseHostPluginManifest(raw)
    if (!manifest) continue
    const id = gatewayHostPluginId(manifest.id)
    keep.add(id)
    if (getRegisteredHostPlugin(id)) continue
    registerFromManifest(manifest)
  }
  for (const plugin of listRegisteredHostPlugins()) {
    if (!plugin.id.startsWith(GATEWAY_HOST_PLUGIN_PREFIX)) continue
    if (!keep.has(plugin.id)) unregisterHostPlugin(plugin.id)
  }
  reconcileHostPlugins(collectHostRuntimeInput())
}

/** Load bundled gateway host-plugin manifests (extend when Gateway ships packages). */
export const BUNDLED_GATEWAY_HOST_PLUGINS: HostPluginManifest[] = []

export function syncBundledGatewayHostPlugins(): void {
  syncHostPluginInstances(BUNDLED_GATEWAY_HOST_PLUGINS)
}
