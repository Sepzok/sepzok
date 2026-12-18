import { readCreateReplaySource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, before, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { executeTool } from '../agent/tools.ts'
import {
  finishBlockReason,
  finishGatesAllow,
} from '../agent/tools/execute/gateTools.ts'
import { createWorkspace } from '../agent/tools/workspace.ts'
import { createByokProvider, DEFAULT_BYOK_PROVIDER_ID } from '../llm/aiProviders.ts'
import {
  assertProductRemixReplayReady,
  bindCreateReplayApp,
  createReplayBoundAppId,
  createReplayChatFacade,
  createReplaySettings,
  ensureProductRemixReplayForApp,
  installCreateReplayLab,
  applyNativeProductRemix,
  installProductRemixReplayForApp,
  isCreateReplayActive,
  isCreateReplayBoundTo,
  isPromoRemixEligibleForContinue,
  isProductRemixReplayInstalled,
  loadPromoReplayFixture,
  reconcileCreateReplayForStudioOpen,
  takePromoRemixContinue,
  uninstallCreateReplay,
  uninstallLingeringProductCassetteUnlessApp,
} from './createReplay.ts'
import { starterFilesForReplay } from './createReplayLoopDoc.ts'
import {
  completeForCreateSession,
  createReplayAgentChatCompletions,
} from './createSessionCompletions.ts'
import { buildEmptyApp } from '../durableStore/emptyApp.ts'
import { MemoryVfs } from '../durableStore/memoryVfs.ts'
import { DurableTree } from '../durableStore/tree.ts'
import { sanitizePlanPhaseForEmptyStarter } from './createReplayPhases.ts'
import { resetLightAppInvokeForTests } from '../capability/lightAppInvoke.ts'
const here = dirname(fileURLToPath(import.meta.url))
const memory = new Map<string, string>()

async function installPromoForApp(replayId: string, appId: string) {
  const fixture = await loadPromoReplayFixture(replayId)
  return installProductRemixReplayForApp(fixture, appId, replayId)
}

before(() => {
  if (typeof globalThis.location === 'undefined') {
    Object.defineProperty(globalThis, 'location', {
      value: { hostname: 'localhost', search: '' },
      configurable: true,
    })
  }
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
  })
})

afterEach(() => {
  memory.clear()
  uninstallCreateReplay()
  resetLightAppInvokeForTests()
})

const UI_TEST = 'pocketTest.run(async()=>{ pocketTest.click("#go"); });'
const USABLE_FILES = {
  'index.html':
    '<!doctype html><html><body><div id="app"><button id="go">开始</button></div></body></html>',
  'tests/ui.js': UI_TEST,
}

/** Usable app that already exists when the loop starts: the after_usable gate applies. */
function usableWorkspace() {
  const ws = createWorkspace(
    { ...USABLE_FILES },
    { name: 't', description: '', entry: 'index.html', studioMode: 'app' },
    { requireTests: 'after_usable', startedUsable: true },
  )
  ws.mutatedThisRun = true
  return ws
}

describe('做同款 creates one app', () => {
  it('fails closed when scripted replay is not installed', () => {
    uninstallCreateReplay()
    assert.throws(() => assertProductRemixReplayReady(), /演示回放未就绪|replay is not ready/)
  })

  it('promo-s3-ledger plan phase completes on empty starter under replay', async () => {
    const fixture = await installPromoForApp('promo-s3-ledger', 'ledger-plan-app')
    const sanitized = sanitizePlanPhaseForEmptyStarter(fixture.plan, starterFilesForReplay())
    const planTools = sanitized.completions.flatMap((row) => row.tools)
    const starter = starterFilesForReplay()
    for (const tool of planTools) {
      if (tool.name !== 'read_file') continue
      const path = tool.arguments?.path
      assert.ok(
        typeof path === 'string' && Object.prototype.hasOwnProperty.call(starter, path),
        `plan reads ${String(path)}, which the empty starter does not have`,
      )
    }
    const provider = createByokProvider({
      apiKey: 'sk-test',
      baseUrl: 'https://api.deepseek.com/v1',
      models: ['deepseek-flash'],
    })
    const settings = {
      baseUrl: provider.baseUrl,
      apiKey: 'sk-test',
      model: 'deepseek-flash',
      aiTransport: 'byok' as const,
      providers: [provider],
      effortBindings: {
        turbo: { providerId: DEFAULT_BYOK_PROVIDER_ID, modelId: 'deepseek-flash' },
        standard: { providerId: DEFAULT_BYOK_PROVIDER_ID, modelId: 'deepseek-flash' },
        siege: { providerId: DEFAULT_BYOK_PROVIDER_ID, modelId: 'deepseek-flash' },
        uncapped: { providerId: DEFAULT_BYOK_PROVIDER_ID, modelId: 'deepseek-flash' },
      },
    }
    const original = globalThis.fetch
    globalThis.fetch = () => {
      throw new Error('replay must not call the network')
    }
    try {
      let sawPlan = false
      for (let i = 0; i < fixture.plan.completions.length; i += 1) {
        const row = await completeForCreateSession({
          settings,
          createSessionAppId: 'ledger-plan-app',
          messages: [
            {
              role: 'user',
              content: '做一个记花销：能分类记账。',
            },
          ],
          tools: [
            {
              type: 'function',
              function: {
                name: 'update_create_plan',
                description: '写计划',
                parameters: {},
              },
            },
            {
              type: 'function',
              function: { name: 'read_file', description: '', parameters: {} },
            },
          ],
          capability: 'text',
        })
        const names = (row.message.tool_calls || []).map((c) => c.function?.name)
        if (names.includes('update_create_plan')) sawPlan = true
      }
      assert.equal(sawPlan, true)
    } finally {
      globalThis.fetch = original
    }
  })

  it('one 做同款 card is one app: a finished run never starts a second app', async () => {
    // promo-s4-list used to chain a second app also named 记花销, beside the
    // 记花销 card's own app. Neither the follow path nor a fixture `next` exists now.
    // The list installs with no 记花销 on the device: it is a complete app on its own.
    const fixture = await installPromoForApp('promo-s4-list', 'list-app')
    assert.equal('next' in (fixture.promo ?? {}), false)
    assert.equal(takePromoRemixContinue('list-app'), null)
    assert.equal(takePromoRemixContinue('list-app'), null)
    for (const rel of [
      './createReplay.ts',
      './createReplayFixtureRegistry.ts',
      './createReplayCassette.ts',
      '../../app/HostSwipePage.tsx',
      '../../views/studio/agentRun/runStudioAgentRunFinally.ts',
    ]) {
      const text = readFileSync(join(here, rel), 'utf8')
      assert.doesNotMatch(text, /PromoRemixFollow|dispatchPromoRemixFollow|setPromoRemixFollowHandler/)
    }
  })

  it('promo edits still advance on the same app', async () => {
    await installPromoForApp('promo-s3-ledger', 'ledger-edit-app')
    const step = takePromoRemixContinue('ledger-edit-app')
    assert.equal(step?.kind, 'edit')
  })

  it('promo continue stays armed but ineligible until preview lands', async () => {
    await installPromoForApp('promo-s3-ledger', 'ledger-gate-app')
    const empty = {
      id: 'ledger-gate-app',
      files: starterFilesForReplay(),
      productRemixReplayId: 'promo-s3-ledger',
    }
    assert.equal(isPromoRemixEligibleForContinue(empty), false)
    assert.equal(takePromoRemixContinue('ledger-gate-app')?.kind, 'edit')
    const usable = {
      ...empty,
      files: USABLE_FILES,
    }
    assert.equal(isPromoRemixEligibleForContinue(usable), true)
  })

  it('applyNativeProductRemix fails closed on install replay when bridge rejects', () => {
  const g = globalThis as {
      SepzokAndroid?: unknown
      window?: Window & typeof globalThis
    }
    const prevBridge = g.SepzokAndroid
    const prevWindow = g.window
    g.window = globalThis as Window & typeof globalThis
    g.SepzokAndroid = {
      createReplayLabAllowed: () => true,
      setProductRemixDocument: () => JSON.stringify({ ok: false, error: 'boom' }),
    }
    try {
      assert.throws(
        () => applyNativeProductRemix('{"id":"promo-s3-ledger"}'),
        /回放桥接失败|bridge|boom/i,
      )
    } finally {
      g.SepzokAndroid = prevBridge
      g.window = prevWindow
    }
  })

  it('HostSwipePage drops a second 做同款 tap while the first is in flight', () => {
    const page = readFileSync(
      join(here, '../../app/HostSwipePage.tsx'),
      'utf8',
    )
    assert.match(page, /if \(remixInFlightRef\.current\) return/)
    assert.match(page, /remixInFlightRef\.current = true/)
    assert.match(page, /finally \{\s*remixInFlightRef\.current = false/)
    assert.match(page, /loadPromoReplayFixture/)
    assert.match(page, /productRemixFixture/)
  })
})

describe('做同款 replay zero-intrusion & runner gates', () => {
  it('replay finish gates keep open checklist items check identical to live runs', async () => {
    await installPromoForApp('promo-s4-list', 'list-items-gate-app')
    const ws = usableWorkspace()
    ws.meta.createPlan = {
      goal: '购物清单',
      confirmedAt: 1,
      icon: { id: 'shopping-cart', color: '#14614a', background: '#e6f2ec' },
      groups: [
        {
          id: 'g1',
          title: '功能',
          items: [
            { id: 'a', label: '一项', status: 'todo' },
            { id: 'b', label: '二项', status: 'done' },
          ],
        },
      ],
      previewStatus: 'done',
    } as import('./createPlanTypes.ts').CreatePlan
    ws.lastPreviewCheckOk = true
    ws.lastRunTestsOk = true
    ws.lastRunTestsSuite = 'ui'
    ws.mutatedThisRun = true
    assert.equal(finishGatesAllow(ws), false, 'open checklist items must still block finishGatesAllow under replay')
    const res = await executeTool(ws, {
      id: 'fin-open',
      name: 'finish',
      arguments: JSON.stringify({ summary: 'done' }),
    })
    assert.equal(res.isError, true, 'execFinish must still reject open checklist items under replay')
  })

  it('replay finish keeps the light-app invoke gate; recorded rejections replay as recorded', async () => {
    await installPromoForApp('promo-s4-list', 'list-invoke-gate-app')
    const ws = usableWorkspace()
    ws.meta.requestedCapabilities = [
      { connectionId: 'pkg:ledger.spend', capabilities: ['write'], optional: true },
    ]
    ws.meta.createPlan = {
      goal: '购物清单',
      items: [{ id: 'a', label: '联动记账', status: 'todo' }],
      invokeActions: [{ connectionId: 'pkg:ledger.spend', name: 'write' }],
      previewStatus: 'done',
    } as import('./createPlanTypes.ts').CreatePlan
    ws.lastPreviewCheckOk = true
    ws.lastRunTestsOk = true
    ws.lastRunTestsSuite = 'ui'
    ws.mutatedThisRun = true
    assert.match(String(finishBlockReason(ws)), /capability\.invoke/)
  })

  it('non-replay still blocks missing capability.invoke (negative)', () => {
    uninstallCreateReplay()
    const ws = usableWorkspace()
    ws.meta.requestedCapabilities = [
      { connectionId: 'pkg:ledger.spend', capabilities: ['write'], optional: true },
    ]
    ws.meta.createPlan = {
      goal: '购物清单',
      items: [{ id: 'a', label: '联动', status: 'todo' }],
      invokeActions: [{ connectionId: 'pkg:ledger.spend', name: 'write' }],
      previewStatus: 'done',
    } as import('./createPlanTypes.ts').CreatePlan
    ws.lastPreviewCheckOk = true
    ws.lastRunTestsOk = true
    ws.lastRunTestsSuite = 'ui'
    const blocked = finishBlockReason(ws)
    assert.match(String(blocked), /capability\.invoke/)
  })

  it('installed replay injects host run_tests runner so after_usable finish passes once run_tests ran', async () => {
    await installPromoForApp('promo-s4-list', 'list-gate-app')
    const ws = usableWorkspace()
    assert.ok(finishBlockReason(ws), 'finish is blocked before run_tests')
    const result = await executeTool(ws, {
      id: 'rt',
      name: 'run_tests',
      arguments: JSON.stringify({ suite: 'ui' }),
    })
    assert.notEqual(result.isError, true)
    assert.equal(ws.lastRunTestsOk, true)
    assert.equal(finishBlockReason(ws), null)
  })

  it('empty write_file under replay is rejected identically to live runs', async () => {
    await installPromoForApp('promo-s3-ledger', 'ledger-empty-write')
    const ws = usableWorkspace()
    const result = await executeTool(ws, {
      id: 'ew',
      name: 'write_file',
      arguments: JSON.stringify({ path: '', contents: '' }),
    })
    assert.equal(result.isError, true)
  })

  it('after uninstall the real run_tests gate is back (negative)', async () => {
    await installPromoForApp('promo-s4-list', 'list-gate-app')
    uninstallCreateReplay()
    const ws = usableWorkspace()
    await executeTool(ws, {
      id: 'rt',
      name: 'run_tests',
      arguments: JSON.stringify({ suite: 'ui' }),
    })
    // The replay's pass must not leak: the real runner's own verdict is recorded.
    assert.equal(ws.lastRunTestsOk, false)
    assert.equal(ws.lastRunTestsUnsupported, true)
  })
})

describe('做同款 resumes after the recording was dropped', () => {
  const WHACK = 'promo-s2-whack'

  it('re-arms and binds the recording for an app that still carries its card id', async () => {
    await installPromoForApp(WHACK, 'whack-app')
    assert.equal(isCreateReplayBoundTo('whack-app'), true)
    // Park / open another app / process restart all end here.
    uninstallCreateReplay()
    assert.equal(isCreateReplayBoundTo('whack-app'), false)
    assert.equal(createReplayAgentChatCompletions('whack-app'), undefined)

    await ensureProductRemixReplayForApp({ id: 'whack-app', productRemixReplayId: WHACK })

    assert.equal(isCreateReplayBoundTo('whack-app'), true)
    assert.equal(createReplayBoundAppId(), 'whack-app')
    assert.equal(createReplaySettings().apiKey, 'sk-create-replay')
    assert.ok(createReplayAgentChatCompletions('whack-app'))
  })

  it('takes the recording back when another app had claimed it', async () => {
    await installPromoForApp(WHACK, 'other-app')
    await ensureProductRemixReplayForApp({ id: 'whack-app', productRemixReplayId: WHACK })
    assert.equal(createReplayBoundAppId(), 'whack-app')
    assert.equal(isCreateReplayBoundTo('other-app'), false)
  })

  it('keeps a live bound recording untouched (cassette position is not reset)', async () => {
    await installPromoForApp(WHACK, 'whack-app')
    const before = createReplayChatFacade('whack-app')
    await ensureProductRemixReplayForApp({ id: 'whack-app', productRemixReplayId: WHACK })
    assert.equal(createReplayChatFacade('whack-app'), before)
  })

  it('does nothing for an app without a card id (negative: real model path stays real)', async () => {
    await ensureProductRemixReplayForApp({ id: 'plain-app' })
    assert.equal(isCreateReplayActive(), false)
    assert.equal(isCreateReplayBoundTo('plain-app'), false)
  })

  it('a card id the catalog does not know fails loudly and leaves nothing installed', async () => {
    await assert.rejects(
      () => ensureProductRemixReplayForApp({ id: 'x', productRemixReplayId: 'promo-nope' }),
    )
    assert.equal(isCreateReplayActive(), false)
  })

  it('the id survives the app record on disk until it is cleared', async () => {
    const vfs = new MemoryVfs()
    const tree = new DurableTree(vfs)
    const app = {
      ...buildEmptyApp({ name: '单词打地鼠', hint: 'h', id: 'whack-app', now: 1 }),
      productRemixReplayId: WHACK,
    }
    await tree.putApp(app)
    assert.equal((await tree.getApp('whack-app'))?.productRemixReplayId, WHACK)
    await tree.touchAppOpen('whack-app', 2)
    assert.equal((await tree.getApp('whack-app'))?.productRemixReplayId, WHACK)
    const listed = (await tree.listApps()).find((row) => row.id === 'whack-app')
    assert.equal(listed?.productRemixReplayId, WHACK)
    const opened = (await tree.getApp('whack-app'))!
    await tree.putApp({ ...opened, productRemixReplayId: undefined })
    assert.equal((await tree.getApp('whack-app'))?.productRemixReplayId, undefined)
  })

  it('no card finishes inside its plan phase (the id must outlive plan so 开始做 can resume)', async () => {
    for (const id of ['promo-s1-rest', 'promo-s2-whack', 'promo-s3-ledger', 'promo-s4-list']) {
      const fixture = await loadPromoReplayFixture(id)
      const names = fixture.plan.completions.flatMap((row) => row.tools.map((tool) => tool.name))
      assert.equal(names.includes('finish'), false, id)
    }
  })

  it('every run re-arms before settings, the card hands its id to the app, and a spent recording clears it', () => {
    const run = readFileSync(
      join(here, '../../views/studio/agentRun/executeStudioAgentRun.ts'),
      'utf8',
    )
    const ensureAt = run.indexOf('await ensureProductRemixReplayForApp(')
    const settingsAt = run.indexOf('resolveAgentSettings(settings)')
    assert.ok(ensureAt > 0 && settingsAt > ensureAt)
    const page = readFileSync(join(here, '../../app/HostSwipePage.tsx'), 'utf8')
    assert.match(page, /productRemixReplayId: opts\?\.replayId/)
    const launcher = readFileSync(join(here, '../../app/useStudioLauncher.ts'), 'utf8')
    assert.match(launcher, /productRemixReplayId/)
    assert.match(launcher, /reconcileCreateReplayForStudioOpen\(sessionApp\)/)
    assert.match(launcher, /installProductRemixReplayForApp/)
    // Dynamic import only — keep directionTaxonomy out of cold-start index chunk.
    assert.match(launcher, /await import\('\.\.\/lib\/studio\/createReplay\.ts'\)/)
    assert.doesNotMatch(
      launcher,
      /import\s+\{[^}]*installProductRemixReplayForApp[^}]*\}\s+from\s+'\.\.\/lib\/studio\/createReplay\.ts'/,
    )
    const finish = readFileSync(
      join(here, '../../views/studio/agentRun/runStudioAgentRunFinally.ts'),
      'utf8',
    )
    assert.match(finish, /productRemixReplayId: undefined/)
    assert.match(finish, /appRef\.current\.productRemixReplayId/)
    assert.match(finish, /uninstallCreateReplay\(\)/)
    const takeAt = finish.indexOf('takePromoRemixContinue(appRef.current.id)')
    const gateAt = finish.indexOf('isPromoRemixEligibleForContinue(appRef.current)')
    assert.ok(gateAt > 0 && takeAt > gateAt, 'promo continue must wait for preview eligibility')
  })
})

describe('做同款 cassette must not claim a non-remix create', () => {
  it('cannot install product cassette without appId', async () => {
    const fixture = await loadPromoReplayFixture('promo-s3-ledger')
    assert.throws(
      () => installProductRemixReplayForApp(fixture, '', 'promo-s3-ledger'),
      /appId/,
    )
    assert.throws(
      () => installProductRemixReplayForApp(fixture, 'ledger-app', ''),
      /remixId/,
    )
  })

  it('drops product cassette when Studio opens a different real-model app', async () => {
    await installPromoForApp('promo-s3-ledger', 'ledger-app')
    assert.equal(isProductRemixReplayInstalled(), true)
    assert.equal(createReplayBoundAppId(), 'ledger-app')
    assert.equal(takePromoRemixContinue('ledger-app')?.kind, 'edit')

    reconcileCreateReplayForStudioOpen({ id: 'color-app' })

    assert.equal(isCreateReplayActive(), false)
    assert.equal(isProductRemixReplayInstalled(), false)
    assert.equal(takePromoRemixContinue('ledger-app'), null)
    assert.equal(takePromoRemixContinue('color-app'), null)
    assert.equal(createReplayAgentChatCompletions('color-app'), undefined)
  })

  it('keeps cassette when Studio opens the bound remix app', async () => {
    await installPromoForApp('promo-s3-ledger', 'ledger-app')
    reconcileCreateReplayForStudioOpen({
      id: 'ledger-app',
      productRemixReplayId: 'promo-s3-ledger',
    })
    assert.equal(isCreateReplayActive(), true)
    assert.equal(createReplayBoundAppId(), 'ledger-app')
    assert.equal(isCreateReplayBoundTo('ledger-app'), true)
    assert.equal(isCreateReplayBoundTo('color-app'), false)
  })

  it('sync uninstall clears product cassette for a new non-remix create', async () => {
    await installPromoForApp('promo-s3-ledger', 'ledger-app')
    uninstallLingeringProductCassetteUnlessApp('brand-new-app')
    assert.equal(isProductRemixReplayInstalled(), false)
    assert.equal(isCreateReplayActive(), false)
  })

  it('takePromoRemixContinue for another app does not advance the bound cursor', async () => {
    await installPromoForApp('promo-s3-ledger', 'ledger-app')
    assert.equal(takePromoRemixContinue('other-app'), null)
    assert.equal(takePromoRemixContinue('ledger-app')?.kind, 'edit')
    assert.equal(takePromoRemixContinue('other-app'), null)
  })

  it('keeps DEV lab unbound claim (negative: must not treat lab as product promo)', () => {
    installCreateReplayLab('remix-v1', { dev: true })
    assert.equal(isProductRemixReplayInstalled(), false)
    reconcileCreateReplayForStudioOpen({ id: 'lab-app' })
    assert.equal(isCreateReplayActive(), true)
    assert.equal(createReplayBoundAppId(), 'lab-app')
  })

  it('no module-global promoContinue in createReplay source', () => {
    const src = readCreateReplaySource()
    assert.doesNotMatch(src, /let promoContinue/)
    assert.doesNotMatch(src, /installProductRemixReplay\(/)
    assert.doesNotMatch(src, /claimOrDropCreateReplayForStudioOpen/)
  })

  it('loop document advertises edit_file and run_tests for native tool schema', async () => {
    const { buildCreateReplayLoopDocument } = await import('./createReplayLoopDoc.ts')
    const fixture = await loadPromoReplayFixture('promo-s3-ledger')
    const doc = buildCreateReplayLoopDocument(fixture, 'gate-tools-app')
    assert.ok(doc.tools.includes('edit_file'))
    assert.ok(doc.tools.includes('run_tests'))
    assert.ok(doc.tools.includes('check_preview'))
  })

  it('JS and Android agent loops & tools have zero replay intrusion; runners inject at host boundary', () => {
    const jsCore = [
      '../agent/kernel/runToolLoop.ts',
      '../agent/tools/execute/fileTools.ts',
      '../agent/tools/execute/gateTools.ts',
      '../agent/tools/fileToolShape.ts',
      '../agent/hostBridgeContract.ts',
    ]
    for (const rel of jsCore) {
      const src = readFileSync(join(here, rel), 'utf8')
      assert.doesNotMatch(src, /isCreateReplayActive/, `${rel} must not branch on replay`)
      assert.doesNotMatch(src, /isCassetteEmptyFileToolNoOp/, `${rel} must not special-case cassette writes`)
    }

    const studioDir = join(
      here,
      '../../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio',
    )
    const ktCore = [
      'StudioAgentLoopWhile.kt',
      'StudioLoopDecide.kt',
      'StudioAgentToolFs.kt',
      'StudioAgentToolExec.kt',
      'StudioAgentTools.kt',
      'StudioFileToolShape.kt',
      'StudioHostBridgeContract.kt',
    ]
    for (const file of ktCore) {
      const src = readFileSync(join(studioDir, file), 'utf8')
      assert.doesNotMatch(src, /StudioCreateReplayLab/, `${file} must not branch on replay`)
      assert.doesNotMatch(src, /isProductReplayActive/, `${file} must not branch on replay`)
      assert.doesNotMatch(src, /isCassetteEmptyFileToolNoOp/, `${file} must not special-case cassette writes`)
    }

    const coreKt = readFileSync(join(studioDir, 'StudioAgentCore.kt'), 'utf8')
    assert.match(coreKt, /StudioCreateReplayLab\.previewRunner\(state\.appId,\s*toolHost\)/)
    assert.match(coreKt, /StudioCreateReplayLab\.chromiumRunner\(state\.appId,\s*toolHost\)/)
    assert.match(coreKt, /syntaxChecker\s*=\s*toolHost/)

    const execKt = readFileSync(join(studioDir, 'StudioAgentToolExec.kt'), 'utf8')
    const fsKt = readFileSync(join(studioDir, 'StudioAgentToolFs.kt'), 'utf8')
    assert.match(execKt, /StudioScriptSyntaxGate\.assertFile\(path,\s*next,\s*syntaxChecker\)/)
    assert.match(fsKt, /StudioScriptSyntaxGate\.assertFile\(path,\s*next,\s*syntaxChecker\)/)
    assert.doesNotMatch(execKt, /!workspace\.readPaths\.contains\(path\)\s*&&\s*!append/)

    const labKt = readFileSync(join(studioDir, 'StudioCreateReplayLab.kt'), 'utf8')
    assert.match(labKt, /fun previewRunner\(/)
    assert.match(labKt, /fun chromiumRunner\(/)
  })

  it('create points gate exempts active 做同款 replay at zero quota / logged out and re-blocks after clear', () => {
    const gateSrc = readFileSync(
      join(here, '../../views/studio/view/useStudioCreatePointsGate.tsx'),
      'utf8',
    )
    assert.match(gateSrc, /isReplayExemptFromCreateQuota/)
    assert.match(gateSrc, /const official = !replayExempt && usesOfficialStudioWriter\(input\.settings\)/)
    const sendSrc = readFileSync(
      join(here, '../../views/studio/agentRun/06-send.ts'),
      'utf8',
    )
    assert.match(sendSrc, /!isReplayExemptFromCreateQuota\(h\.appRef\.current\)/)
    const sessionSrc = readFileSync(
      join(here, '../../light-app/createSession.ts'),
      'utf8',
    )
    assert.match(sessionSrc, /blockedIdeaPointsSnapshot\('create', h\.appRef\.current\)/)
    const workSrc = readFileSync(
      join(here, '../../views/studio/view/useStudioIdeaWorkActions.tsx'),
      'utf8',
    )
    assert.doesNotMatch(workSrc, /blockedIdeaPointsSnapshot\(\)/)
    assert.match(workSrc, /blockedIdeaPointsSnapshot\('create', appRef\.current\)/)
  })

  it('autofix gate blocks create-replay so preview noise cannot burn turns', () => {
    const gate = readFileSync(join(here, 'autofixGate.ts'), 'utf8')
    const repair = readFileSync(
      join(here, '../../views/studio/agentRun/07-autoRepair.ts'),
      'utf8',
    )
    assert.match(gate, /createReplayActive/)
    assert.match(gate, /if \(input\.createReplayActive\) return false/)
    assert.match(repair, /isCreateReplayActive/)
    assert.match(repair, /createReplayActive:\s*replayActive/)
    assert.match(repair, /!replayActive/)
  })
})
