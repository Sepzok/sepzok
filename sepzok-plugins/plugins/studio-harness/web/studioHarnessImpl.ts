import { resolveFiber } from '../../../src/lib/capability/hostPluginState.ts'
import type { StudioAgentRunInput } from '../../../src/lib/agent/runners/types.ts'
import type { AgentRunResult } from '../../../src/lib/agent/kernel/types.ts'
import {
  getOfficialHarnessPack,
  localizeOfficialHarnessPack,
  isCommunityPackEnabled,
  listKnownHarnessPacks,
  listOfficialHarnessPacks,
  loadStudioHarnessPrefs,
  isSlimWebpagePackId,
  OFFICIAL_HARNESS_IDS,
  pluginIdForHarnessPack,
  resolveStudioHarness,
  studioModeFromPack,
  StudioHarnessResolveError,
  type ResolveStudioHarnessReason,
  type StudioHarnessPack,
  type StudioHarnessSurface,
} from '../../../src/lib/agent/harnessPacks/index.ts'
import { stripGuideConstraintTail } from '../../../src/lib/createGuide/guideConstraints.ts'
import { attachPlatformExamplePrompts } from '../../../src/lib/agent/platform-examples/attach.ts'
import { withHeavyProjectsAddendum } from '../../../src/lib/agent/prompts/heavyProjectsAddendum.ts'
import { getLocale, t } from '../../../src/lib/i18n/runtime.ts'
import {
  loadAllowHeavyProjects,
  primeHeavyProjectAssetsIfNeeded,
  resolveAllowHeavyProjects,
} from '../../../src/lib/studio/heavyProjects.ts'
import { registerHostPlugin } from '../../../src/lib/capability/context.ts'
import { HOST_SPACES } from '../../../src/lib/capability/hostPlugins.ts'
import { catalogMetaForPluginId } from '../../../src/lib/capability/hostPluginMeta.ts'
import {
  listSlotBackends,
  registerSlotBackend,
  unregisterSlotBackend,
  HOST_SLOTS,
} from '../../../src/lib/capability/slots.ts'
import { invokeHostSlot } from '../../../src/lib/capability/slotRouter.ts'
import { channelPluginBundled } from '../../../src/lib/capability/hostPluginBundle.ts'
import type { StudioHarnessFacade } from '../../../src/lib/studio/studioHarnessTypes.ts'
import { STUDIO_HARNESS_FACADE_ID } from '../../../src/lib/studio/studioHarnessTypes.ts'
import { registerHarnessPackHostPlugin } from '../../../src/lib/agent/harnessPacks/hostPluginRegistry.ts'
import { STUDIO_HARNESS_SETTINGS_PAGE } from '../../../src/lib/settings/settingsPageIds.assembled.ts'
import { renderStudioHarnessSettingsBody } from './studioHarnessSettingsBody.tsx'

export const STUDIO_HARNESS_PLUGIN_IDS = [
  STUDIO_HARNESS_FACADE_ID,
  'harness-pack-coding',
  'harness-pack-app',
  'harness-pack-standalone',
  'harness-pack-suite',
  'harness-pack-minicpm',
  'harness-pack-minicpm2b',
  'harness-pack-skin',
  'harness-pack-scene',
  'harness-pack-play',
  'harness-pack-p3d',
  'harness-pack-draw',
  'harness-pack-voxel',
] as const

function resolveFailureMessage(
  reason: ResolveStudioHarnessReason,
  _surface?: StudioHarnessSurface,
): string {
  if (reason === 'missing_pinned') return t('settings.studioHarness.missingPinned')
  if (reason === 'too_heavy') {
    return t('settings.studioHarness.tooHeavyOther')
  }
  return t('settings.studioHarness.unavailable')
}

function liveHarnessPack(pack: StudioHarnessPack): StudioHarnessPack {
  if (!pack.official) return pack
  const raw = getOfficialHarnessPack(pack.id) ?? pack
  return localizeOfficialHarnessPack(raw, getLocale())
}

function packAllowsHeavyWorkspace(live: StudioHarnessPack): boolean {
  return (
    live.workspace === 'light-app' &&
    !isSlimWebpagePackId(live.id)
  )
}

function resolveRunAllowHeavy(
  pack: StudioHarnessPack,
  input: Pick<StudioAgentRunInput, 'userPrompt' | 'history' | 'files'>,
): boolean {
  const live = liveHarnessPack(pack)
  if (!packAllowsHeavyWorkspace(live)) return false
  const optedIn = loadAllowHeavyProjects()
  const allowHeavy = resolveAllowHeavyProjects({
    optedIn,
    userPrompt: stripGuideConstraintTail(input.userPrompt),
    history: input.history,
    files: input.files,
  })
  primeHeavyProjectAssetsIfNeeded(allowHeavy, optedIn)
  return allowHeavy
}

function packForAgentRun(
  pack: StudioHarnessPack,
  input: Pick<StudioAgentRunInput, 'userPrompt' | 'history' | 'files'>,
): { pack: StudioHarnessPack; allowHeavy: boolean } {
  const live = liveHarnessPack(pack)
  const allowHeavy = resolveRunAllowHeavy(pack, input)
  return {
    allowHeavy,
    pack: {
      ...live,
      systemPrompt: withHeavyProjectsAddendum(
        live.systemPrompt,
        allowHeavy,
        getLocale(),
      ),
    },
  }
}

function shouldAttachAppPlatformExamples(pack: StudioHarnessPack): boolean {
  return (
    pack.workspace === 'light-app' &&
    pack.domain === 'app' &&
    !isSlimWebpagePackId(pack.id)
  )
}

function loadStudioAgentNative() {
  return import('../../../src/lib/studioAgentNative.ts')
}

function loadHarnessDispatch() {
  return import('../../../src/lib/agent/runners/dispatch.ts')
}

async function runNativeWithAttachedExamples(
  pack: StudioHarnessPack,
  input: StudioAgentRunInput,
): Promise<AgentRunResult> {
  const { runStudioAgentNative } = await loadStudioAgentNative()
  const prepared = packForAgentRun(pack, input)
  if (!shouldAttachAppPlatformExamples(prepared.pack)) {
    return runStudioAgentNative({ ...input, pack: prepared.pack })
  }
  const attached = await attachPlatformExamplePrompts({
    systemPrompt: prepared.pack.systemPrompt,
    userPrompt: input.userPrompt,
    meta: input.meta,
    locale: getLocale(),
    history: input.history,
    allowHeavy: prepared.allowHeavy,
  })
  return runStudioAgentNative({
    ...input,
    userPrompt: attached.userPrompt,
    pack: { ...prepared.pack, systemPrompt: attached.systemPrompt },
  })
}

function legacyPluginIdForPack(pack: StudioHarnessPack): string | undefined {
  if (pack.id === OFFICIAL_HARNESS_IDS.standalone) return 'harness-pack-minicpm'
  if (pack.id === OFFICIAL_HARNESS_IDS.suite) return 'harness-pack-minicpm2b'
  return undefined
}

function registerPackBackend(
  pack: StudioHarnessPack,
  pluginId = pluginIdForHarnessPack(pack.id),
): void {
  registerSlotBackend({
    pluginId,
    slotId: HOST_SLOTS.studioHarness,
    ready: () => pack.official === true || isCommunityPackEnabled(pack.id),
    invoke: async (method, params) => {
      if (method === 'getPack') return liveHarnessPack(pack)
      if (method === 'run') {
        const live = liveHarnessPack(pack)
        const input = {
          ...(params as StudioAgentRunInput),
          harnessPack: live,
          studioMode: studioModeFromPack(live),
        }
        const native = await loadStudioAgentNative()
        if (native.isStudioAgentNativeAvailable()) {
          return runNativeWithAttachedExamples(live, input)
        }
        const { runHarnessPack } = await loadHarnessDispatch()
        return runHarnessPack(live, input)
      }
      throw new Error(`unknown method ${method}`)
    },
  })
}

export function syncCommunityHarnessBackends(): void {
  const prefs = loadStudioHarnessPrefs()
  const keep = new Set(
    prefs.communityPacks.map((pack) => pluginIdForHarnessPack(pack.id)),
  )
  for (const backend of listSlotBackends(HOST_SLOTS.studioHarness)) {
    if (backend.pluginId.startsWith('harness-pack:') && !keep.has(backend.pluginId)) {
      unregisterSlotBackend(backend.pluginId)
    }
  }
  for (const pack of prefs.communityPacks) {
    registerPackBackend(pack)
  }
}

function registerOfficialPackPlugin(
  pack: StudioHarnessPack,
  pluginId = pluginIdForHarnessPack(pack.id),
): void {
  registerHarnessPackHostPlugin(pack.id, pluginId)
  registerHostPlugin({
    resolveState: resolveFiber,
    id: pluginId,
    kind: 'capability',
    space: HOST_SPACES.studioHarness,
    provides: [HOST_SPACES.studioHarness],
    requires: [HOST_SPACES.agentRuntime],
    slot: { id: HOST_SLOTS.studioHarness, policy: 'facade', role: 'backend' },
    layer: 'L0',
    titleKey: `settings.hostPlugin.harnessPack.${pack.domain}.title`,
    summaryKey: `settings.hostPlugin.harnessPack.${pack.domain}.summary`,
    catalog: catalogMetaForPluginId(pluginId),
    settingsVisible: false,
    ready: () => true,
    apply: () => {
      registerPackBackend(pack, pluginId)
    },
  })
}

export function registerStudioHarnessPlugins(): void {
  if (!channelPluginBundled('studio-harness')) return
  for (const pack of listOfficialHarnessPacks()) {
    registerOfficialPackPlugin(pack)
    const legacyId = legacyPluginIdForPack(pack)
    if (legacyId) registerOfficialPackPlugin(pack, legacyId)
  }
  registerHostPlugin({
    resolveState: resolveFiber,
    id: STUDIO_HARNESS_FACADE_ID,
    kind: 'capability',
    space: HOST_SPACES.studioHarness,
    provides: [HOST_SPACES.studioHarness],
    requires: [HOST_SPACES.agentRuntime],
    inject: { required: [HOST_SPACES.agentRuntime] },
    slot: { id: HOST_SLOTS.studioHarness, policy: 'facade', role: 'facade' },
    layer: 'L0',
    titleKey: 'settings.hostPlugin.studioHarness.title',
    summaryKey: 'settings.hostPlugin.studioHarness.summary',
    catalog: catalogMetaForPluginId(STUDIO_HARNESS_FACADE_ID),
    settingsVisible: false,
    ready: () => true,
    contributions: [
      {
        point: 'settings.nav',
        id: 'studio-harness',
        pluginId: STUDIO_HARNESS_FACADE_ID,
        order: 35,
        settingsNav: {
          parent: 'developer-hub',
          titleKey: 'settings.page.studioHarness',
          targetPage: 'studio-harness',
        },
      },
      {
        point: 'settings.page',
        id: `settings-page:${STUDIO_HARNESS_SETTINGS_PAGE}`,
        pluginId: STUDIO_HARNESS_FACADE_ID,
        order: 35,
        settingsPage: {
          pageId: STUDIO_HARNESS_SETTINGS_PAGE,
          titleKey: 'settings.page.studioHarness',
          render: renderStudioHarnessSettingsBody,
        },
      },
    ],
    apply: (ctx) => {
      syncCommunityHarnessBackends()
      const facade: StudioHarnessFacade = {
        resolve: (input) => resolveStudioHarness(input),
        list: () => listKnownHarnessPacks(),
        syncCommunityBackends: syncCommunityHarnessBackends,
        run: async (options) => {
          const resolved = resolveStudioHarness({
            surface: options.surface,
            studioHarnessId: options.studioHarnessId,
            onDevice4b: options.onDevice4b,
            onDeviceModelId: options.onDeviceModelId,
          })
          if (resolved.ok === false) {
            throw new StudioHarnessResolveError(
              resolveFailureMessage(resolved.reason, options.surface),
              resolved.reason,
            )
          }
          const native = await loadStudioAgentNative()
          if (native.isStudioAgentNativeAvailable()) {
            const live = liveHarnessPack(resolved.pack)
            return runNativeWithAttachedExamples(live, {
              ...options,
              harnessPack: live,
              studioMode: studioModeFromPack(live),
            })
          }
          return invokeHostSlot(HOST_SLOTS.studioHarness, 'run', {
            ...options,
            harnessPack: liveHarnessPack(resolved.pack),
            studioMode: studioModeFromPack(resolved.pack),
          }, {
            preferredProviderId: pluginIdForHarnessPack(resolved.pack.id),
          })
        },
      }
      ctx.provide(HOST_SPACES.studioHarness, facade)
    },
  })
}
