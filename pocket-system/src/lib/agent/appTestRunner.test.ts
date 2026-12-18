import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import {
  appTestsGateSatisfied,
  clampAppTestWaitMs,
  DEFAULT_APP_TEST_WAIT_MS,
  evaluateRunTestsOk,
  formatAppTestContent,
  hasRunnableAppTests,
  listUiTestPaths,
  listUnitTestPaths,
  matchCapabilityFixture,
  MAX_RUN_TESTS_PER_RUN,
  parseCapabilityFixtures,
  parseUnitIncludes,
  runAppTests,
  runTestsCoversPresentSuites,
  suiteCoversPresentSuites,
  setAppTestRunner,
  uiTestLacksMainPath,
  thinUiTestRejectMessage,
  testsRequirePresent,
  testsRequireUi,
} from './appTestRunner.ts'
import {
  buildRuntimeDocument,
  isAppTestAssetPath,
  isAppTestMessage,
} from '../runtime.ts'

describe('appTestRunner helpers', () => {
  it('run_tests default cap is a runaway circuit breaker', () => {
    assert.equal(MAX_RUN_TESTS_PER_RUN, 20)
  })

  it('detects test asset paths', () => {
    assert.equal(isAppTestAssetPath('tests/ui.js'), true)
    assert.equal(isAppTestAssetPath('tests/unit-score.js'), true)
    assert.equal(isAppTestAssetPath('main.js'), false)
  })

  it('lists ui/unit paths and hasRunnableAppTests', () => {
    const files = {
      'index.html': '<html></html>',
      'main.js': '// app',
      'tests/ui.js': '// ui',
      'tests/unit.js': '// unit',
      'tests/unit-extra.js': '// unit2',
      'tests/capability.fixtures.json': '{}',
    }
    assert.deepEqual(listUiTestPaths(files), ['tests/ui.js'])
    assert.deepEqual(listUnitTestPaths(files), [
      'tests/unit-extra.js',
      'tests/unit.js',
    ])
    assert.equal(hasRunnableAppTests(files), true)
    assert.equal(hasRunnableAppTests({ 'main.js': 'x' }), false)
  })

  it('parses unit includes', () => {
    assert.deepEqual(
      parseUnitIncludes('// @pocket-test-include: lib/a.js, ./lib/b.js\n'),
      ['lib/a.js', 'lib/b.js'],
    )
    assert.deepEqual(parseUnitIncludes('no pragma'), [])
  })

  it('matches capability fixtures exact then wild', () => {
    const fixtures = [
      {
        connectionId: 'demo',
        name: 'ping',
        arguments: { x: 1 },
        result: { exact: true },
      },
      { connectionId: 'demo', name: 'ping', result: { wild: true } },
    ]
    const exact = matchCapabilityFixture(fixtures, 'demo', 'ping', { x: 1 })
    assert.deepEqual(exact.fixture?.result, { exact: true })
    const wild = matchCapabilityFixture(fixtures, 'demo', 'ping', { x: 2 })
    assert.deepEqual(wild.fixture?.result, { wild: true })
    const miss = matchCapabilityFixture(fixtures, 'other', 'ping', {})
    assert.match(miss.error || '', /无匹配/)
  })

  it('parses capability fixtures JSON', () => {
    const ok = parseCapabilityFixtures({
      'tests/capability.fixtures.json': JSON.stringify({
        fixtures: [{ connectionId: 'a', name: 'b', result: 1 }],
      }),
    })
    assert.ok(Array.isArray(ok))
    assert.equal(ok[0]?.name, 'b')
    const bad = parseCapabilityFixtures({
      'tests/capability.fixtures.json': '{',
    })
    assert.ok('error' in bad)
  })

  it('clamps waitMs', () => {
    assert.equal(DEFAULT_APP_TEST_WAIT_MS, 5000)
    assert.equal(clampAppTestWaitMs(undefined), 5000)
    assert.equal(clampAppTestWaitMs(99999), 8000)
  })

  it('requires suite coverage for finish gate', () => {
    const both = {
      'tests/ui.js': 'x',
      'tests/unit.js': 'y',
    }
    assert.equal(suiteCoversPresentSuites('all', { ui: true, unit: true }), true)
    assert.equal(suiteCoversPresentSuites('ui', { ui: true, unit: true }), false)
    assert.equal(suiteCoversPresentSuites('ui', { ui: true, unit: false }), true)
    assert.equal(runTestsCoversPresentSuites(both, 'all'), true)
    assert.equal(runTestsCoversPresentSuites(both, 'ui'), false)
    assert.equal(runTestsCoversPresentSuites({ 'tests/ui.js': 'x' }, 'ui'), true)
    assert.equal(
      appTestsGateSatisfied({
        files: both,
        lastRunTestsOk: true,
        lastRunTestsUnsupported: false,
        lastRunTestsSuite: 'ui',
      }),
      false,
    )
    assert.equal(
      appTestsGateSatisfied({
        present: { ui: true, unit: true },
        lastRunTestsOk: true,
        lastRunTestsUnsupported: false,
        lastRunTestsSuite: 'all',
      }),
      true,
    )
    assert.equal(
      appTestsGateSatisfied({
        present: { ui: false, unit: false },
        lastRunTestsOk: false,
        lastRunTestsUnsupported: false,
      }),
      true,
    )
    assert.equal(
      appTestsGateSatisfied({
        present: { ui: false, unit: false },
        lastRunTestsOk: false,
        lastRunTestsUnsupported: false,
        requirePresent: true,
      }),
      false,
    )
    assert.equal(
      evaluateRunTestsOk({
        result: { ok: true, empty: false },
        files: both,
        suite: 'ui',
      }),
      false,
    )
    assert.equal(
      evaluateRunTestsOk({
        result: { ok: true, empty: false },
        files: both,
        suite: 'all',
      }),
      true,
    )
  })

  it('rejects thin UI tests and requires ui.js after a usable app', () => {
    assert.equal(
      uiTestLacksMainPath(
        'pocketTest.run(async()=>{ pocketTest.expectVisible("#app"); });',
      ),
      true,
    )
    assert.equal(
      uiTestLacksMainPath(
        'zaogetTest.run(async()=>{ zaogetTest.click("#go"); });',
      ),
      false,
    )
    assert.equal(
      uiTestLacksMainPath(
        'sepzapTest.run(async()=>{ sepzapTest.click("#go"); });',
      ),
      false,
    )
    assert.match(
      thinUiTestRejectMessage({
        'tests/ui.js':
          'pocketTest.run(async()=>{ pocketTest.expectVisible("#app"); });',
      }) || '',
      /click \/ fill \/ expectText/,
    )
    // 只 expectText 也算核对主路径文本，通过薄测试门槛
    assert.equal(
      thinUiTestRejectMessage({
        'tests/ui.js':
          'pocketTest.run(async()=>{ pocketTest.expectText("#s", "就绪"); });',
      }),
      null,
    )
    // 点按后核对可见结果即通过薄测试门槛
    assert.equal(
      thinUiTestRejectMessage({
        'tests/ui.js':
          'pocketTest.run(async()=>{ pocketTest.click("#go"); pocketTest.expectVisible("#done"); });',
      }),
      null,
    )
    assert.equal(
      thinUiTestRejectMessage({
        'tests/ui.js':
          'pocketTest.run(async()=>{ pocketTest.fill("#name", "a"); pocketTest.expectVisible("#done"); });',
      }),
      null,
    )
    assert.equal(testsRequirePresent('if_present', true), false)
    assert.equal(testsRequirePresent('after_usable', false), false)
    assert.equal(testsRequirePresent('after_usable', true), true)
    assert.equal(testsRequireUi('after_usable', true), true)
    assert.equal(testsRequireUi('after_usable', false), false)
    assert.equal(
      appTestsGateSatisfied({
        present: { ui: false, unit: false },
        lastRunTestsOk: false,
        lastRunTestsUnsupported: false,
        requirePresent: true,
        requireUi: true,
      }),
      false,
    )
    assert.equal(
      appTestsGateSatisfied({
        files: {
          'tests/ui.js':
            'pocketTest.run(async()=>{ pocketTest.click("#go"); });',
        },
        lastRunTestsOk: true,
        lastRunTestsUnsupported: false,
        lastRunTestsSuite: 'ui',
        requirePresent: true,
        requireUi: true,
      }),
      true,
    )
  })
})

describe('buildRuntimeDocument excludes tests/**', () => {
  it('does not inline tests/ui.js in normal preview', () => {
    const { srcdoc } = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body><h1>hi</h1></body></html>',
        'main.js': 'window.__APP = 1;',
        'tests/ui.js': 'window.__SHOULD_NOT = 1; pocketTest.run(async()=>{});',
      },
      'index.html',
      {},
    )
    assert.match(srcdoc, /__APP/)
    assert.doesNotMatch(srcdoc, /__SHOULD_NOT/)
    assert.doesNotMatch(srcdoc, /pocketTest\.run/)
  })

  it('appends test harness and ui scripts when requested', () => {
    const { srcdoc } = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body><button id="b">x</button></body></html>',
        'main.js': 'window.__APP = 1;',
      },
      'index.html',
      {
        testHarness: true,
        capabilityBridge: true,
        appendScripts: [
          'pocketTest.run(async function(){ pocketTest.expectVisible("#b"); });',
        ],
      },
    )
    assert.match(srcdoc, /__sepzokTestInjected/)
    assert.match(srcdoc, /__sepzokCapabilityInjected/)
    assert.match(srcdoc, /expectVisible/)
    assert.match(srcdoc, /window\.pocketTest = api/)
    assert.match(srcdoc, /window\.zaogetTest = api/)
    assert.match(srcdoc, /window\.sepzapTest = api/)
    assert.match(srcdoc, /window\.sepzokTest = api/)
    assert.equal(
      isAppTestMessage({
        source: 'sepzap-test',
        type: 'done',
        payload: { ok: true, results: [], screenshots: [], invokes: [] },
      }),
      true,
    )
    assert.equal(
      isAppTestMessage({
        source: 'pocket-test',
        type: 'done',
        payload: { ok: false, results: [], screenshots: [], invokes: [] },
      }),
      true,
    )
    assert.equal(
      isAppTestMessage({ source: 'sepzap-storage', type: 'done', payload: {} }),
      false,
    )
  })
})

describe('runAppTests', () => {
  it('returns empty ok when no test files', async () => {
    const r = await runAppTests({
      files: {
        'index.html': '<!doctype html><html><body></body></html>',
      },
      entry: 'index.html',
    })
    assert.equal(r.empty, true)
    assert.equal(r.ok, true)
  })

  it('fails when suite=ui but only unit tests exist', async () => {
    const r = await runAppTests({
      files: {
        'index.html': '<!doctype html><html><body></body></html>',
        'tests/unit.js': 'pocketTest.done();',
      },
      entry: 'index.html',
      suite: 'ui',
    })
    assert.equal(r.ok, false)
    assert.equal(r.empty, undefined)
    assert.match(r.message || '', /suite=ui/)
  })

  it('supports injected runner', async () => {
    setAppTestRunner(async () => ({
      ok: true,
      waitMs: 10,
      suite: 'ui',
      capabilityMode: 'stub',
      results: [{ ok: true, name: 't', detail: '' }],
      screenshots: [
        {
          label: 'x',
          dataUrl:
            'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        },
      ],
      runtimeErrors: [],
    }))
    try {
      const r = await runAppTests({
        files: { 'tests/ui.js': 'x', 'index.html': '<html></html>' },
        entry: 'index.html',
        suite: 'ui',
      })
      assert.equal(r.ok, true)
      assert.equal(r.screenshots.length, 1)
      const text = formatAppTestContent(r, 1, 3)
      assert.match(text, /通过|截图/)
    } finally {
      setAppTestRunner(null)
    }
  })

  it('marks unsupported without DOM when no inject', async () => {
    setAppTestRunner(null)
    const r = await runAppTests({
      files: {
        'index.html':
          '<!doctype html><html><body><div id="app"></div></body></html>',
        'tests/ui.js':
          'pocketTest.run(async function(){ pocketTest.expectVisible("#app"); });',
      },
      entry: 'index.html',
      suite: 'ui',
    })
    assert.equal(r.unsupported, true)
  })
})

describe('pocketTest.run start time', () => {
  const here = dirname(fileURLToPath(import.meta.url))
  const harness = readFileSync(
    join(here, '../runtime/agentHarness/test.js'),
    'utf8',
  )

  it('does not start the test body while the document is still parsing', async () => {
    const ctx = vm.createContext({
      setTimeout,
      Promise,
      Error,
      JSON,
      Array,
      parent: { postMessage: () => {} },
    }) as Record<string, unknown>
    const listeners: Record<string, Array<() => void>> = {}
    ctx.window = ctx
    ctx.document = {
      readyState: 'loading',
      addEventListener(type: string, fn: () => void) {
        ;(listeners[type] ||= []).push(fn)
      },
      querySelectorAll: () => [],
    }
    vm.runInContext(harness, ctx)
    const api = ctx.pocketTest as { run(fn: () => void): Promise<void> }
    let ran = false
    const done = api.run(() => {
      ran = true
    })
    await new Promise((r) => setTimeout(r, 20))
    assert.equal(ran, false, 'body must wait for DOMContentLoaded')
    assert.equal(listeners.DOMContentLoaded?.length, 1)
    listeners.DOMContentLoaded![0]!()
    await done
    assert.equal(ran, true)
  })

  it('starts right away once the document is already parsed', async () => {
    const ctx = vm.createContext({
      setTimeout,
      Promise,
      Error,
      JSON,
      Array,
      parent: { postMessage: () => {} },
    }) as Record<string, unknown>
    ctx.window = ctx
    ctx.document = {
      readyState: 'complete',
      addEventListener() {
        throw new Error('must not wait on a parsed document')
      },
      querySelectorAll: () => [],
    }
    vm.runInContext(harness, ctx)
    const api = ctx.pocketTest as { run(fn: () => void): Promise<void> }
    let ran = false
    await api.run(() => {
      ran = true
    })
    assert.equal(ran, true)
  })

  describe('expectVisible on entrance fades', () => {
    const helpers = readFileSync(
      join(here, '../runtime/agentHarness/helpers.js'),
      'utf8',
    )
    function visibleWith(opacity: string, keyframes: Array<Record<string, unknown>> | null) {
      const ctx = vm.createContext({ Array, Promise, JSON, Error, Number, String }) as Record<
        string,
        unknown
      >
      ctx.window = ctx
      ctx.addEventListener = () => {}
      ctx.getComputedStyle = () => ({ display: 'block', visibility: 'visible', opacity })
      ctx.console = { log() {}, warn() {}, error() {}, info() {} }
      vm.runInContext(helpers, ctx)
      const dom = ctx.__sepzokDom as { isVisible(el: unknown): boolean }
      const el: Record<string, unknown> = {
        getBoundingClientRect: () => ({ width: 100, height: 40 }),
      }
      if (keyframes) {
        el.getAnimations = () => [{ effect: { getKeyframes: () => keyframes } }]
      }
      return dom.isVisible(el)
    }

    it('counts an element fading in from opacity 0 as visible', () => {
      assert.equal(visibleWith('0', [{ offset: 0, opacity: '0' }]), true)
      assert.equal(
        visibleWith('0', [
          { offset: 0, opacity: '0' },
          { offset: 1, opacity: '1' },
        ]),
        true,
      )
    })

    it('keeps an element at opacity 0 hidden unless it is fading in', () => {
      assert.equal(visibleWith('0', null), false)
      assert.equal(visibleWith('0', [{ offset: 0, transform: 'none' }]), false)
      assert.equal(
        visibleWith('0', [
          { offset: 0, opacity: '1' },
          { offset: 1, opacity: '0' },
        ]),
        false,
        'fading out is not visible',
      )
    })
  })

  it('the three hidden frames share one in-viewport style', () => {
    for (const file of ['appTestRunner.ts', 'previewCheck.ts', 'previewInteract.ts']) {
      const src = readFileSync(join(here, file), 'utf8')
      assert.match(src, /iframe\.style\.cssText = HIDDEN_PROBE_FRAME_STYLE/, file)
      assert.doesNotMatch(src, /left:-9999px/, file)
    }
    const style = readFileSync(join(here, 'hiddenFrame.ts'), 'utf8')
    assert.match(style, /left:0;top:0;z-index:-1/)
    assert.match(style, /opacity:0;pointer-events:none/)
    assert.doesNotMatch(style, /left:-9999px/)
  })
})
