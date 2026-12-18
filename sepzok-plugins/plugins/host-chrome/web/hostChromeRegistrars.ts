import type { HomePresetId } from '../../../src/types.ts'
import {
  HOST_PLUGIN_EVENT,
  registerHostPlugin,
  type HostPluginDefinition,
} from '../../../src/lib/capability/context.ts'
import { catalogMetaForHomePreset, catalogMetaForPluginId, catalogMetaForSkin, catalogMetaForUserSkin } from '../../../src/lib/capability/hostPluginMeta.ts'
import { resolveFiber, resolveHome } from '../../../src/lib/capability/hostPluginState.ts'
import { HOST_SPACES } from '../../../src/lib/capability/hostPlugins.ts'
import { mergedShellTabs } from '../../../src/lib/capability/contributions.ts'
import { collectHostRuntimeInput } from '../../../src/lib/capability/input.ts'
import { loadLayoutId, LAYOUT_CATALOG, LAYOUT_CHANGE_EVENT } from '../../../src/lib/layout.ts'
import { ensureRequiredHostTabs, validateShellTabs } from '../../../src/lib/shellNav.ts'
import { SKIN_CATALOG } from '../../../src/lib/skin.ts'

const HOST_PRESET_IDS: HomePresetId[] = [
  'home-v1',
  'home-v2',
  'home-v3',
  'home-v4',
  'home-v5',
  'home-v6',
]

export function registerHomePresetPlugins(): void {
  for (const [index, presetId] of HOST_PRESET_IDS.entries()) {
    registerHostPlugin({
      resolveState: resolveHome,
      id: presetId,
      kind: 'home',
      space: HOST_SPACES.uiHome,
      provides: [HOST_SPACES.uiHome],
      requires: [],
      layer: 'L0',
      titleKey: 'settings.hostPlugin.homePreset.title',
      summaryKey: 'settings.hostPlugin.homePreset.summary',
      catalog: catalogMetaForHomePreset(presetId, index),
      ready: (input) => input.activeHomePluginId === presetId,
      apply: (ctx) => {
        ctx.provide(HOST_SPACES.uiHome, { id: presetId, kind: 'iframe', presetId })
      },
    })
  }
}

/** Optional chrome for home-in-use only; classic iframe homes are unaffected. */
export function registerHomeChromePlugins(): void {
  registerHostPlugin({
    resolveState: resolveHome,
    id: 'home-in-use-editorial-header',
    kind: 'home',
    space: HOST_SPACES.uiHomeHeader,
    provides: [HOST_SPACES.uiHomeHeader],
    requires: [],
    layer: 'L0',
    titleKey: 'settings.hostPlugin.homeInUseEditorial.title',
    summaryKey: 'settings.hostPlugin.homeInUseEditorial.summary',
    catalog: catalogMetaForPluginId('home-in-use-editorial-header'),
    hostUserToggle: { defaultEnabled: false },
    settingsVisible: true,
    ready: (input) => input.activeHomePluginId === 'home-in-use',
    apply: (ctx) => {
      ctx.provide(HOST_SPACES.uiHomeHeader, { style: 'editorial' })
    },
  })
}

function mergeLayoutNav(tabs: ReturnType<typeof mergedShellTabs>) {
  const layoutId = loadLayoutId()
  const layout = LAYOUT_CATALOG.find((row) => row.id === layoutId)
  if (!layout?.nav?.tabs?.length) return ensureRequiredHostTabs(tabs)
  const layoutTabs = validateShellTabs(layout.nav.tabs)
  const byType = new Map(tabs.map((t) => [t.type === 'app' ? `app:${t.appId}` : t.type, t]))
  const out = layoutTabs.map((lt) => {
    const key = lt.type === 'app' ? `app:${lt.appId}` : lt.type
    const base = byType.get(key)
    return base ? { ...base, ...lt, label: lt.label ?? base.label } : lt
  })
  for (const t of tabs) {
    const key = t.type === 'app' ? `app:${t.appId}` : t.type
    if (t.type === 'app') continue
    if (!out.some((row) => (row.type === 'app' ? `app:${row.appId}` : row.type) === key)) {
      out.push(t)
    }
  }
  return ensureRequiredHostTabs(out)
}

export function registerShellTabPlugins(): void {
  const tabDefs: Array<{
    id: string
    space: string
    shellTab: HostPluginDefinition['contributions']
  }> = [
    {
      id: 'tab-home',
      space: HOST_SPACES.uiTabHome,
      shellTab: [{ point: 'shell.tab', id: 'home', pluginId: 'tab-home', order: 10, shellTab: { type: 'home', iconKey: 'home' } }],
    },
    {
      id: 'tab-library',
      space: HOST_SPACES.uiTabLibrary,
      shellTab: [{ point: 'shell.tab', id: 'library', pluginId: 'tab-library', order: 20, shellTab: { type: 'library', iconKey: 'apps' } }],
    },
    {
      id: 'tab-discover',
      space: HOST_SPACES.uiTabDiscover,
      shellTab: [{ point: 'shell.tab', id: 'discover', pluginId: 'tab-discover', order: 30, shellTab: { type: 'discover', iconKey: 'discover' } }],
    },
    {
      id: 'tab-settings',
      space: HOST_SPACES.uiTabSettings,
      shellTab: [{ point: 'shell.tab', id: 'settings', pluginId: 'tab-settings', order: 50, shellTab: { type: 'settings', iconKey: 'settings' } }],
    },
    {
      id: 'tab-app-workbench',
      space: HOST_SPACES.uiTabApp,
      shellTab: [{
        point: 'shell.tab',
        id: 'app-workbench',
        pluginId: 'tab-app-workbench',
        order: 15,
        shellTab: { type: 'app', appId: 'today-workbench', iconKey: 'workbench' },
      }],
    },
  ]

  for (const row of tabDefs) {
    registerHostPlugin({
      resolveState: resolveFiber,
      id: row.id,
      kind: 'shell-tab',
      space: row.space,
      provides: [row.space],
      requires: [],
      inject: row.id === 'tab-home' ? { optional: [HOST_SPACES.uiHome] } : undefined,
      hostUserToggle:
        row.id === 'tab-app-workbench'
          ? { defaultEnabled: false }
          : undefined,
      layer: 'L0',
      titleKey: `settings.hostPlugin.${row.id}.title`,
      summaryKey: `settings.hostPlugin.${row.id}.summary`,
      catalog: catalogMetaForPluginId(row.id),
      settingsVisible: true,
      ready: () => true,
      contributions: row.shellTab as HostPluginDefinition['contributions'],
      apply: (ctx) => {
        ctx.provide(row.space, { active: true })
      },
    })
  }

  registerHostPlugin({
    resolveState: resolveFiber,
    id: 'shell-tabs',
    kind: 'shell-nav',
    space: HOST_SPACES.uiShellTabs,
    provides: [HOST_SPACES.uiShellTabs],
    requires: [],
    layer: 'L0',
    titleKey: 'settings.hostPlugin.shellTabs.title',
    summaryKey: 'settings.hostPlugin.shellTabs.summary',
    catalog: catalogMetaForPluginId('shell-tabs'),
    settingsVisible: true,
    ready: () => true,
    apply: (ctx) => {
      const refresh = () => {
        const input = collectHostRuntimeInput()
        const tabs = mergeLayoutNav(mergedShellTabs(input))
        ctx.provide(HOST_SPACES.uiShellTabs, { tabs })
      }
      refresh()
      ctx.effect(() => {
        if (typeof window === 'undefined') return
        const onChange = () => refresh()
        window.addEventListener(HOST_PLUGIN_EVENT, onChange)
        window.addEventListener(LAYOUT_CHANGE_EVENT, onChange)
        return () => {
          window.removeEventListener(HOST_PLUGIN_EVENT, onChange)
          window.removeEventListener(LAYOUT_CHANGE_EVENT, onChange)
        }
      })
    },
  })

  registerHostPlugin({
    resolveState: resolveFiber,
    id: 'shell-nav-chrome',
    kind: 'shell-nav',
    space: HOST_SPACES.uiShellNav,
    provides: [HOST_SPACES.uiShellNav],
    requires: [HOST_SPACES.uiShellTabs],
    layer: 'L0',
    titleKey: 'settings.hostPlugin.shellNav.title',
    summaryKey: 'settings.hostPlugin.shellNav.summary',
    catalog: catalogMetaForPluginId('shell-nav-chrome'),
    settingsVisible: true,
    ready: () => true,
    apply: (ctx) => {
      ctx.provide(HOST_SPACES.uiShellNav, { active: true })
    },
  })
}

export function registerSkinPlugins(): void {
  for (const [index, skin] of SKIN_CATALOG.entries()) {
    registerHostPlugin({
      resolveState: resolveFiber,
      id: `skin-${skin.id}`,
      kind: 'skin',
      space: HOST_SPACES.uiSkin,
      provides: [HOST_SPACES.uiSkin],
      requires: [],
      layer: 'L0',
      titleKey: 'settings.hostPlugin.skin.title',
      summaryKey: 'settings.hostPlugin.skin.summary',
      selected: (input) => input.activeSkinId === skin.id,
      catalog: catalogMetaForSkin(index),
      ready: (input) => input.activeSkinId === skin.id,
      apply: (ctx) => {
        ctx.provide(HOST_SPACES.uiSkin, { id: skin.id, kind: 'builtin' })
      },
    })
  }
  registerHostPlugin({
    resolveState: resolveFiber,
    id: 'skin-user',
    kind: 'skin',
    space: HOST_SPACES.uiSkin,
    provides: [HOST_SPACES.uiSkin],
    requires: [],
    layer: 'L0',
    titleKey: 'settings.hostPlugin.skin.title',
    summaryKey: 'settings.hostPlugin.skin.summary',
    catalog: catalogMetaForUserSkin(),
    ready: (input) => input.activeSkinId.startsWith('user_'),
    apply: (ctx) => {
      ctx.provide(HOST_SPACES.uiSkin, { id: 'user', kind: 'user' })
    },
  })
}