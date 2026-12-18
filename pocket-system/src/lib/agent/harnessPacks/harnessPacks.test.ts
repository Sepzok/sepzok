import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { MINICPM_AGENT_SYSTEM_PROMPT } from '../prompts/minicpmAgent.ts'
import { toolsForPack, toolsForStudioMode } from '../tools/schemas.ts'
import { OFFICIAL_APP_TOOL_NAMES } from '../../../../scripts/lib/sepzok-data-studio-harness.mjs'
import {
  CLOUD_PROMPT_MAX_CHARS,
  DEFAULT_SURFACE_HARNESS,
  OFFICIAL_HARNESS_IDS,
  ON_DEVICE_PROMPT_MAX_CHARS,
  SHIPPING_OFFICIAL_HARNESS_IDS,
  SHIPPING_STUDIO_HARNESS_SURFACES,
  StudioHarnessPackError,
  getOfficialHarnessPack,
  importCommunityHarnessPack,
  isShippingOfficialHarnessId,
  isSlimOnDevicePack,
  listOfficialHarnessPacks,
  localizeOfficialHarnessPack,
  packAllowsOfficialCreateGuide,
  parseStudioHarnessPack,
  applyMinicpmShortCtxOverlay,
  loadMinicpmShortCtxOverlay,
  loadStudioHarnessPrefs,
  resetStudioHarnessPrefsForTests,
  resolvePackForStudioChrome,
  resolveStudioHarness,
  shouldClearAppFlowPinOnWriterChange,
  defaultAppFlowForOnDeviceModel,
  setMinicpmShortCtxFlag,
  appsPinnedTo,
  canAssignHarness,
  packsForSurface,
  pluginIdForHarnessPack,
  pinFitsApp,
  setCommunityHarnessEnabled,
  setSurfaceHarness,
  studioModeFromPack,
} from './index.ts'

const memory = new Map<string, string>()

function installLocalStorageMock() {
  const store: Storage = {
    get length() {
      return memory.size
    },
    clear() {
      memory.clear()
    },
    getItem(key: string) {
      return memory.has(key) ? memory.get(key)! : null
    },
    key(index: number) {
      return [...memory.keys()][index] ?? null
    },
    removeItem(key: string) {
      memory.delete(key)
    },
    setItem(key: string, value: string) {
      memory.set(key, String(value))
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    value: store,
    configurable: true,
    writable: true,
  })
}

afterEach(() => {
  memory.clear()
  resetStudioHarnessPrefsForTests()
})

function communityPack(over: Record<string, unknown> = {}) {
  return {
    format: 'sepzap-studio-harness',
    version: 1,
    id: 'community.mini',
    title: '短应用',
    domain: 'custom',
    workspace: 'light-app',
    systemPrompt: '做轻应用。',
    tools: [
      'list_files',
      'read_file',
      'write_file',
      'edit_file',
      'set_meta',
      'check_preview',
      'ask_user',
      'finish',
    ],
    loop: { requirePreview: true, requireTests: 'never', skipEndCheck: true },
    ...over,
  }
}

describe('parseStudioHarnessPack', () => {
  it('rejects entry, unknown tools, play workspace, and long prompts', () => {
    assert.throws(
      () => parseStudioHarnessPack({ ...communityPack(), entry: { kind: 'worker' } }),
      (err: unknown) =>
        err instanceof StudioHarnessPackError && err.code === 'entry',
    )
    assert.throws(
      () => parseStudioHarnessPack({ ...communityPack(), tools: ['not_a_tool'] }),
      (err: unknown) =>
        err instanceof StudioHarnessPackError && err.code === 'tools',
    )
    assert.throws(
      () =>
        parseStudioHarnessPack({
          ...communityPack(),
          workspace: 'play',
          domain: 'play',
        }),
      (err: unknown) =>
        err instanceof StudioHarnessPackError && err.code === 'workspace',
    )
    assert.throws(
      () =>
        parseStudioHarnessPack({
          ...communityPack(),
          systemPrompt: 'x'.repeat(CLOUD_PROMPT_MAX_CHARS + 1),
        }),
      (err: unknown) =>
        err instanceof StudioHarnessPackError && err.code === 'too_long',
    )
  })

  it('accepts a slim community light-app pack', () => {
    const pack = parseStudioHarnessPack(communityPack())
    assert.equal(pack.id, 'community.mini')
    assert.equal(pack.official, undefined)
    assert.ok(isSlimOnDevicePack(pack))
  })

  it('accepts community project packs without entry; rejects light-app tools', () => {
    const pack = parseStudioHarnessPack({
      ...communityPack(),
      id: 'community.proj',
      domain: 'coding',
      workspace: 'project',
      tools: ['list_files', 'read_file', 'write_file', 'ask_user', 'finish'],
      loop: { requirePreview: false, requireTests: 'never', skipEndCheck: true },
    })
    assert.equal(pack.workspace, 'project')
    assert.throws(
      () =>
        parseStudioHarnessPack({
          ...communityPack(),
          id: 'community.proj-bad',
          domain: 'coding',
          workspace: 'project',
          tools: ['list_files', 'check_preview', 'finish'],
        }),
      (err: unknown) =>
        err instanceof StudioHarnessPackError && err.code === 'tools',
    )
  })

  it('keeps optional chrome text and createGuide', () => {
    const pack = parseStudioHarnessPack(
      communityPack({
        emptyNotice: '空槽一句',
        composerPlaceholder: '接着写',
        chrome: { createGuide: true },
      }),
    )
    assert.equal(pack.emptyNotice, '空槽一句')
    assert.equal(pack.composerPlaceholder, '接着写')
    assert.deepEqual(pack.chrome, { createGuide: true })
  })

  it('rejects wrong chrome types and overlong copy', () => {
    assert.throws(
      () =>
        parseStudioHarnessPack(communityPack({ emptyNotice: 12 })),
      (err: unknown) =>
        err instanceof StudioHarnessPackError && err.code === 'invalid',
    )
    assert.throws(
      () =>
        parseStudioHarnessPack(
          communityPack({ chrome: { createGuide: 'yes' } }),
        ),
      (err: unknown) =>
        err instanceof StudioHarnessPackError && err.code === 'invalid',
    )
    assert.throws(
      () =>
        parseStudioHarnessPack(
          communityPack({ emptyNotice: 'x'.repeat(161) }),
        ),
      (err: unknown) =>
        err instanceof StudioHarnessPackError && err.code === 'too_long',
    )
    assert.throws(
      () =>
        parseStudioHarnessPack(
          communityPack({ composerPlaceholder: 'y'.repeat(81) }),
        ),
      (err: unknown) =>
        err instanceof StudioHarnessPackError && err.code === 'too_long',
    )
  })
})

describe('official packs', () => {
  it('ships only coding + app on the product harness list', () => {
    assert.deepEqual([...SHIPPING_OFFICIAL_HARNESS_IDS], [
      OFFICIAL_HARNESS_IDS.coding,
      OFFICIAL_HARNESS_IDS.app,
    ])
    assert.deepEqual([...SHIPPING_STUDIO_HARNESS_SURFACES], ['coding', 'app'])
    assert.equal(isShippingOfficialHarnessId(OFFICIAL_HARNESS_IDS.app), true)
    assert.equal(
      isShippingOfficialHarnessId(OFFICIAL_HARNESS_IDS.standalone),
      false,
    )
    assert.equal(isShippingOfficialHarnessId(OFFICIAL_HARNESS_IDS.suite), false)
    assert.equal(isShippingOfficialHarnessId(OFFICIAL_HARNESS_IDS.skin), false)
    assert.equal(isShippingOfficialHarnessId(OFFICIAL_HARNESS_IDS.scene), false)
    assert.equal(isShippingOfficialHarnessId(OFFICIAL_HARNESS_IDS.play), false)
    assert.equal(
      isShippingOfficialHarnessId('official.minicpm'),
      false,
    )
    assert.equal(defaultAppFlowForOnDeviceModel('minicpm5-2b'), null)
    assert.equal(defaultAppFlowForOnDeviceModel('qwen35-4b'), null)
    assert.equal(defaultAppFlowForOnDeviceModel('minicpm5-4b'), null)
  })

  it('drops on-device light and minimal packs', () => {
    assert.equal(listOfficialHarnessPacks().length, 3)
    assert.equal(getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.standalone), undefined)
    assert.equal(getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.suite), undefined)
    assert.equal(getOfficialHarnessPack('official.minicpm'), undefined)
    assert.equal(getOfficialHarnessPack('official.minicpm2b'), undefined)
    assert.equal(
      pluginIdForHarnessPack(OFFICIAL_HARNESS_IDS.standalone),
      'harness-pack-standalone',
    )
  })

  it('does not ship appearance or scene packs', () => {
    assert.equal(getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.skin), undefined)
    assert.equal(getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.scene), undefined)
    assert.equal(getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.play), undefined)
    assert.equal(getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.p3d), undefined)
    assert.equal(getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.draw), undefined)
  })

  it('official.coding is project workspace without preview gates', () => {
    const coding = getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.coding)!
    assert.equal(coding.workspace, 'project')
    assert.equal(coding.domain, 'coding')
    assert.equal(coding.loop.requirePreview, false)
    assert.equal(coding.loop.requireTests, 'never')
    assert.ok(coding.tools.includes('run_command'))
    assert.ok(coding.tools.includes('rename_file'))
    assert.ok(coding.tools.includes('show_diff'))
    assert.equal(coding.tools.includes('check_preview'), false)
    assert.equal(coding.tools.includes('update_create_plan'), false)
  })

  it('keeps desktop official.app tool list aligned with Studio', () => {
    const app = getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.app)!
    const dropped = [
      'list_cloud_fn_backends',
      'publish_cloud_fn',
      'list_cloud_fns',
      'discard_cloud_fn',
    ]
    const toolNames: readonly string[] = app.tools
    for (const name of dropped) {
      assert.equal(OFFICIAL_APP_TOOL_NAMES.includes(name), false)
      assert.equal(toolNames.includes(name), false)
    }
    assert.deepEqual(OFFICIAL_APP_TOOL_NAMES, app.tools)
    assert.deepEqual(
      OFFICIAL_APP_TOOL_NAMES.filter((name) => name !== 'explore_readonly'),
      toolsForStudioMode('app').map((t) => t.function.name),
    )
    assert.ok(!toolsForStudioMode('app').some((t) => t.function.name === 'explore_readonly'))
    assert.ok(
      toolsForStudioMode('app', 'zh-CN', { includeExplore: true }).some(
        (t) => t.function.name === 'explore_readonly',
      ),
    )
  })

  it('official.app requires tests after a usable first version', () => {
    const app = getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.app)!
    assert.equal(app.loop.requireTests, 'after_usable')
    assert.equal(getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.standalone), undefined)
  })
})

describe('resolveStudioHarness', () => {
  it('uses official defaults by surface', () => {
    assert.equal(
      resolveStudioHarness({ surface: 'app' }).ok &&
        resolveStudioHarness({ surface: 'app' }).ok === true
        ? resolveStudioHarness({ surface: 'app' }).ok &&
            (resolveStudioHarness({ surface: 'app' }) as { pack: { id: string } })
              .pack.id
        : '',
      DEFAULT_SURFACE_HARNESS.app,
    )
    const app = resolveStudioHarness({ surface: 'app' })
    assert.equal(app.ok, true)
    if (app.ok) assert.equal(app.pack.id, OFFICIAL_HARNESS_IDS.app)
  })

  it('does not auto-bind on-device models; ignores retired official pins', () => {
    const resolved = resolveStudioHarness({
      surface: 'app',
      onDeviceModelId: 'minicpm5-2b',
    })
    assert.equal(resolved.ok, true)
    if (resolved.ok) assert.equal(resolved.pack.id, OFFICIAL_HARNESS_IDS.app)
    const qwen = resolveStudioHarness({
      surface: 'app',
      onDeviceModelId: 'qwen35-4b',
    })
    assert.equal(qwen.ok, true)
    if (qwen.ok) assert.equal(qwen.pack.id, OFFICIAL_HARNESS_IDS.app)
    const future = resolveStudioHarness({
      surface: 'app',
      onDeviceModelId: 'minicpm5-4b',
    })
    assert.equal(future.ok, true)
    if (future.ok) assert.equal(future.pack.id, OFFICIAL_HARNESS_IDS.app)
    const pinnedLight = resolveStudioHarness({
      surface: 'app',
      onDeviceModelId: 'minicpm5-2b',
      studioHarnessId: OFFICIAL_HARNESS_IDS.standalone,
    })
    assert.equal(pinnedLight.ok, false)
    const pinnedApp = resolveStudioHarness({
      surface: 'app',
      onDeviceModelId: 'minicpm5-2b',
      studioHarnessId: OFFICIAL_HARNESS_IDS.app,
    })
    assert.equal(pinnedApp.ok, true)
    if (pinnedApp.ok) assert.equal(pinnedApp.pack.id, OFFICIAL_HARNESS_IDS.app)
    const legacySuite = resolveStudioHarness({
      surface: 'app',
      studioHarnessId: 'official.minicpm2b',
    })
    assert.equal(legacySuite.ok, false)
    const legacyStandalone = resolveStudioHarness({
      surface: 'app',
      studioHarnessId: 'official.minicpm',
    })
    assert.equal(legacyStandalone.ok, false)
    const leftoverLegacy = resolveStudioHarness({
      surface: 'app',
      studioHarnessId: 'official.minicpm',
      onDeviceModelId: 'deepseek-chat',
    })
    assert.equal(leftoverLegacy.ok, false)
    const userLightOnByok = resolveStudioHarness({
      surface: 'app',
      studioHarnessId: OFFICIAL_HARNESS_IDS.standalone,
      onDeviceModelId: 'deepseek-chat',
    })
    assert.equal(userLightOnByok.ok, false)
    const retiredSkin = resolveStudioHarness({
      surface: 'skin',
      studioHarnessId: OFFICIAL_HARNESS_IDS.skin,
    })
    assert.equal(retiredSkin.ok, false)
    const nine = resolveStudioHarness({
      surface: 'app',
      onDeviceModelId: 'qwen35-9b',
    })
    assert.equal(nine.ok, true)
    if (nine.ok) assert.equal(nine.pack.id, OFFICIAL_HARNESS_IDS.app)
    assert.equal(
      resolveStudioHarness({ surface: 'app' }).ok === true &&
        (resolveStudioHarness({ surface: 'app' }) as { pack: { id: string } }).pack.id,
      OFFICIAL_HARNESS_IDS.app,
    )
    const listed = packsForSurface('app', listOfficialHarnessPacks(), []).map(
      (pack) => pack.id,
    )
    assert.equal(listed.includes(OFFICIAL_HARNESS_IDS.suite), false)
    assert.equal(listed.includes(OFFICIAL_HARNESS_IDS.standalone), false)
    assert.ok(listed.includes(OFFICIAL_HARNESS_IDS.app))
  })

  it('clears official app-flow pins only when leaving an on-device writer', () => {
    assert.equal(
      shouldClearAppFlowPinOnWriterChange({
        prevTransport: 'ondevice',
        nextTransport: 'byok',
        pin: OFFICIAL_HARNESS_IDS.app,
      }),
      true,
    )
    assert.equal(
      shouldClearAppFlowPinOnWriterChange({
        prevTransport: 'byok',
        nextTransport: 'byok',
        pin: OFFICIAL_HARNESS_IDS.standalone,
      }),
      false,
    )
    assert.equal(
      shouldClearAppFlowPinOnWriterChange({
        prevTransport: undefined,
        nextTransport: 'byok',
        pin: OFFICIAL_HARNESS_IDS.standalone,
      }),
      false,
    )
  })

  it('fails closed when a pinned pack is missing', () => {
    const result = resolveStudioHarness({
      surface: 'app',
      studioHarnessId: 'community.missing',
    })
    assert.equal(result.ok, false)
    if (!result.ok) assert.equal(result.reason, 'missing_pinned')
  })

  it('rejects a fat pack on 4B even if mapped', () => {
    installLocalStorageMock()
    const fat = parseStudioHarnessPack({
      ...communityPack({
        id: 'community.fat',
        title: '长文',
        domain: 'custom',
        workspace: 'light-app',
        systemPrompt: 'y'.repeat(2000),
        tools: ['list_files', 'read_file', 'write_file', 'finish'],
      }),
    })
    importCommunityHarnessPack(fat)
    assert.equal(setSurfaceHarness('app', fat.id), true)
    const result = resolveStudioHarness({
      surface: 'app',
      onDevice4b: true,
    })
    assert.equal(result.ok, false)
    if (!result.ok) assert.equal(result.reason, 'too_heavy')
  })

  it('uses a community pack when pinned and enabled', () => {
    installLocalStorageMock()
    const pack = importCommunityHarnessPack(communityPack())
    const result = resolveStudioHarness({
      surface: 'app',
      studioHarnessId: pack.id,
      onDevice4b: true,
    })
    assert.equal(result.ok, true)
    if (result.ok) assert.equal(result.pack.id, pack.id)
  })

  it('fails when the pinned community pack is disabled', () => {
    installLocalStorageMock()
    const pack = importCommunityHarnessPack(communityPack())
    setCommunityHarnessEnabled(pack.id, false)
    const result = resolveStudioHarness({
      surface: 'app',
      studioHarnessId: pack.id,
    })
    assert.equal(result.ok, false)
    if (!result.ok) assert.equal(result.reason, 'missing_pinned')
  })

  it('refuses to map a community pack onto play', () => {
    installLocalStorageMock()
    const pack = importCommunityHarnessPack(communityPack())
    assert.equal(setSurfaceHarness('play', pack.id), false)
    const play = resolveStudioHarness({ surface: 'play' })
    assert.equal(play.ok, false)
  })

  it('official play pack is not a live pack', () => {
    assert.equal(getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.play), undefined)
  })

  it('official voxel pack is a world stage, not a light-app webpage', () => {
    const pack = getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.voxel)!
    assert.equal(pack.id, 'official.voxel')
    assert.equal(pack.workspace, 'voxel')
    assert.equal(studioModeFromPack(pack), 'app')
    assert.match(pack.systemPrompt, /sepzok-voxel/)
    assert.match(pack.systemPrompt, /defineMaterial/)
    assert.match(pack.systemPrompt, /禁止[\s\S]*webgl-game-loop/)
    assert.equal(pack.emptyNotice, '说说这个世界里要发生什么')
    assert.equal(pack.composerPlaceholder, '说说这个世界里要发生什么')
    assert.doesNotMatch(pack.emptyNotice || '', /这座岛/)
    const enPack = localizeOfficialHarnessPack(pack, 'en')
    assert.equal(enPack.emptyNotice, 'What happens in this world')
    assert.doesNotMatch(enPack.emptyNotice || '', /this island/)
    const resolved = resolveStudioHarness({
      surface: 'voxel',
      studioHarnessId: OFFICIAL_HARNESS_IDS.app,
    })
    assert.equal(resolved.ok, true)
    if (resolved.ok) assert.equal(resolved.pack.id, OFFICIAL_HARNESS_IDS.voxel)
  })

  it('uses official.app on 4B when that is the app-surface default', () => {
    const result = resolveStudioHarness({
      surface: 'app',
      onDevice4b: true,
    })
    assert.equal(result.ok, true)
    if (result.ok) assert.equal(result.pack.id, OFFICIAL_HARNESS_IDS.app)
  })

  it('switches pack after the surface map changes', () => {
    installLocalStorageMock()
    const pack = importCommunityHarnessPack(communityPack())
    assert.equal(setSurfaceHarness('app', pack.id), true)
    const mapped = resolveStudioHarness({ surface: 'app' })
    assert.equal(mapped.ok, true)
    if (mapped.ok) assert.equal(mapped.pack.id, pack.id)
  })
})

describe('studio chrome', () => {
  it('official.app keeps the create guide; community light-app does not', () => {
    const official = getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.app)!
    assert.equal(packAllowsOfficialCreateGuide(official), true)
    const community = parseStudioHarnessPack({
      ...communityPack(),
      id: 'community.appish',
      title: '社区应用',
      domain: 'custom',
      workspace: 'light-app',
      systemPrompt: '做轻应用。',
      tools: ['list_files', 'read_file', 'write_file', 'finish'],
    })
    assert.equal(packAllowsOfficialCreateGuide(community), false)
    assert.equal(
      packAllowsOfficialCreateGuide({
        ...community,
        chrome: { createGuide: true },
      }),
      true,
    )
    assert.equal(
      packAllowsOfficialCreateGuide({
        ...official,
        chrome: { createGuide: false },
      }),
      false,
    )
  })

  it('failed pin does not fall back to official create guide', () => {
    const none = resolvePackForStudioChrome({ surface: 'app' })
    assert.equal(none.pack?.id, OFFICIAL_HARNESS_IDS.app)
    assert.equal(none.allowOfficialCreateGuide, true)
    const failed = resolvePackForStudioChrome({
      surface: 'app',
      studioHarnessId: 'community.missing',
    })
    assert.equal(failed.pack, null)
    assert.equal(failed.allowOfficialCreateGuide, false)
  })

  it('uses a pinned community pack chrome without official onboarding', () => {
    installLocalStorageMock()
    const pack = importCommunityHarnessPack({
      ...communityPack(),
      id: 'community.appish',
      title: '社区应用',
      domain: 'custom',
      workspace: 'light-app',
      systemPrompt: '做轻应用。',
      tools: ['list_files', 'read_file', 'write_file', 'finish'],
      emptyNotice: '从这句开始',
    })
    const resolved = resolvePackForStudioChrome({
      surface: 'app',
      studioHarnessId: pack.id,
    })
    assert.equal(resolved.pack?.id, pack.id)
    assert.equal(resolved.allowOfficialCreateGuide, false)
    assert.equal(resolved.pack?.emptyNotice, '从这句开始')
  })
})

describe('assign harness to apps', () => {
  it('lets official.app pin to a light app, not a home', () => {
    const appPack = getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.app)!
    const studioApp = { role: 'app' as const }
    assert.equal(pinFitsApp(appPack, studioApp), true)
    assert.equal(canAssignHarness({ role: 'home' }), false)
    assert.equal(canAssignHarness({ presetId: 'home-v1' }), false)
  })

  it('keeps community packs off play and lists pinned apps', () => {
    installLocalStorageMock()
    const pack = importCommunityHarnessPack(communityPack())
    const known = listOfficialHarnessPacks()
    assert.equal(packsForSurface('play', [...known, pack], []).length, 0)
    const apps = [
      { id: 'a', studioHarnessId: pack.id },
      { id: 'b' },
      { id: 'c', studioHarnessId: pack.id },
    ]
    assert.deepEqual(
      appsPinnedTo(apps, pack.id).map((row) => row.id),
      ['a', 'c'],
    )
  })

  it('keeps suite shortCtx prefs and remaps the legacy 2B key', () => {
    installLocalStorageMock()
    localStorage.setItem(
      'sepzok.studioHarness.v1',
      JSON.stringify({
        surfaceMap: {},
        disabledIds: [],
        communityPacks: [],
        packSettings: {
          'community.mini': { shortCtx: { fitBudgetToNctx: false } },
          [OFFICIAL_HARNESS_IDS.standalone]: {
            shortCtx: { discloseToolsByTurn: false, extra: true },
          },
          'official.minicpm2b': {
            shortCtx: { pairTrimHistory: false },
          },
        },
      }),
    )
    const prefs = loadStudioHarnessPrefs()
    assert.deepEqual(Object.keys(prefs.packSettings || {}), [
      OFFICIAL_HARNESS_IDS.suite,
    ])
    assert.deepEqual(loadMinicpmShortCtxOverlay(OFFICIAL_HARNESS_IDS.suite), {
      pairTrimHistory: false,
    })
    assert.deepEqual(loadMinicpmShortCtxOverlay('official.minicpm2b'), {
      pairTrimHistory: false,
    })
    setMinicpmShortCtxFlag(
      'fitBudgetToNctx',
      false,
      OFFICIAL_HARNESS_IDS.suite,
    )
    assert.equal(
      loadMinicpmShortCtxOverlay(OFFICIAL_HARNESS_IDS.suite).fitBudgetToNctx,
      false,
    )
    assert.equal(setSurfaceHarness('app', OFFICIAL_HARNESS_IDS.app), true)
    const appPack = getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.app)
    assert.ok(appPack)
    const overlaid = applyMinicpmShortCtxOverlay(appPack)
    assert.equal(overlaid.loop.shortCtx, undefined)
  })

  it('does not copy salvageChatFiles from community loop JSON', () => {
    const pack = parseStudioHarnessPack(
      communityPack({
        loop: {
          requirePreview: true,
          requireTests: 'never',
          skipEndCheck: true,
          salvageChatFiles: true,
          shortCtx: { fitBudgetToNctx: false },
        },
      }),
    )
    assert.equal(pack.loop.salvageChatFiles, undefined)
    assert.equal(pack.loop.shortCtx, undefined)
  })
})
