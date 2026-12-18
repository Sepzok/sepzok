import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { buildGraph, cyclicComponents, sourceFiles } from './check-import-cycles.mjs'
import { chromeCounts } from './check-ui-chrome.mjs'
import { hostTokenCounts } from './check-host-token-reads.mjs'
import { sharedHelperCounts } from './check-shared-helpers.mjs'
import { untestedLargeFiles } from './check-large-file-tests.mjs'
import { retiredReferences } from './check-retired-host-symbols.mjs'
import { zhCalqueCounts } from './check-zh-calque.mjs'
import { unusedI18nKeys } from './check-unused-i18n-keys.mjs'
import { layoutHasState } from '../packages/plugin-tools/guards/layout-has.mjs'
import { replicaProblems } from './check-replica-async-bridge.mjs'
import { capabilityLeak, productTsFiles } from './check-single-device-isolation.mjs'
import { pluginViewImportProblems } from './check-light-app-plugin-boundary.mjs'
import { testRegistry } from './check-test-registry.mjs'
import {
  ALLOWLIST,
  bodyHasTokenGate,
  checkBridgeTokens,
  collectBridgeFiles,
  parseBridgeMethods,
} from './check-android-bridge-token.mjs'

const repoRoot = join(import.meta.dirname, '..')

function repoWith(files) {
  const dir = mkdtempSync(join(tmpdir(), 'guard-scope-'))
  execFileSync('git', ['init', '-q'], { cwd: dir })
  for (const [rel, text] of Object.entries(files)) {
    const full = join(dir, rel)
    mkdirSync(join(full, '..'), { recursive: true })
    writeFileSync(full, text)
  }
  execFileSync('git', ['add', '-A'], { cwd: dir })
  return dir
}

test('a plugin import cycle is reported', () => {
  const dir = repoWith({
    'plugins/bad/web/a.ts': "import './b.ts'\n",
    'plugins/bad/web/b.ts': "import './a.ts'\n",
  })
  const comps = cyclicComponents(buildGraph(dir))
  assert.equal(comps.length, 1)
  assert.ok(comps[0].includes('plugins/bad/web/a.ts'))
})

test('the real source list includes plugins', () => {
  assert.ok(sourceFiles(repoRoot).some((file) => file.startsWith('plugins/')))
})

test('a plugin select is counted outside the kernel chrome budget', () => {
  const dir = repoWith({
    'plugins/bad/web/Bad.tsx': 'export function Bad(){ return <select></select> }\n',
  })
  const counts = chromeCounts(dir)
  assert.equal(counts.nativeSelect, 0)
  assert.equal(counts.nativeSelectAdded, 1)
})

test('a plugin host-token read is counted', () => {
  const dir = repoWith({
    'plugins/bad/web/read.ts': 'const token = window.__sepzokHostBridgeToken?.trim()\n',
  })
  assert.equal(hostTokenCounts(dir).directReads, 1)
})

test('a plugin escapeHtml copy is counted', () => {
  const dir = repoWith({
    'plugins/bad/web/copy.ts': 'function escapeHtml(value){ return value }\n',
  })
  assert.equal(sharedHelperCounts(dir).localCopies, 1)
})

test('a large plugin file without a test is reported', () => {
  const dir = repoWith({
    'plugins/bad/web/huge.ts': `${'export const row = 1\n'.repeat(801)}`,
  })
  assert.deepEqual(untestedLargeFiles(dir), ['plugins/bad/web/huge.ts'])
})

test('a retired symbol in a plugin file is reported', () => {
  const retiredId = 'Bottom' + 'TabBar'
  const dir = repoWith({
    'plugins/bad/web/page.tsx': `export const view = ${retiredId}\n`,
  })
  const hit = retiredReferences(dir).find((item) => item.id === retiredId)
  assert.ok(hit)
  assert.deepEqual(hit.found, ['plugins/bad/web/page.tsx'])
})

test('untracked www bundle output is not scanned', () => {
  const retiredId = 'Bottom' + 'TabBar'
  const dir = repoWith({
    'apps/macos-store/Sources/SepzokStore/www/.gitkeep': '',
  })
  const css = join(dir, 'apps/macos-store/Generated/targets/macos-cn/www/assets/app.css')
  mkdirSync(join(css, '..'), { recursive: true })
  writeFileSync(css, `.rule { content: "${retiredId}" }\n`)
  const hit = retiredReferences(dir).find((item) => item.id === retiredId)
  assert.ok(hit)
  assert.deepEqual(hit.found, [])
})

test('a calque in a plugin i18n file is counted', () => {
  const dir = repoWith({
    'plugins/bad/i18n/zh-CN.ts': 'export const copy = "这一页打不开"\n',
  })
  assert.equal(zhCalqueCounts(dir)['这一页'], 1)
})

test('an unused key in a plugin locale is reported', () => {
  const dir = repoWith({
    'plugins/bad/i18n/zh-CN.ts': "  'pluginUnusedKey': 'x',\n",
    'plugins/bad/web/page.ts': "export const label = 'pluginUsedKey'\n",
    'src/lib/i18n/locales/zh-CN/app.ts': "  'pluginUsedKey': 'y',\n",
  })
  const unused = unusedI18nKeys(dir).unused
  assert.ok(unused.includes('pluginUnusedKey'))
  assert.equal(unused.includes('pluginUsedKey'), false)
})

test('a plugin stylesheet :has() is reported', () => {
  const dir = repoWith({
    'plugins/bad/web/bad.css': '.panel:has(.child) { color: red }\n',
  })
  const errors = layoutHasState(dir).errors.join('\n')
  assert.match(errors, /plugins\/bad\/web\/bad\.css/)
})

test('an un-awaited replica call in a plugin is reported', () => {
  const dir = repoWith({
    'plugins/bad/web/page.ts': 'export function run(){ doThing() }\n',
  })
  const bad = replicaProblems(dir, ['doThing'])
  assert.ok(bad.some((line) => line.startsWith('plugins/bad/web/page.ts')))
})

test('a replica bridge type signature is not a call', () => {
  const dir = repoWith({
    'src/lib/seam.ts': `export interface Seam {
  doThing(): Promise<void>
  doThingDetailed(
    origin: string,
  ): Promise<boolean>
}
`,
  })
  assert.deepEqual(replicaProblems(dir, ['doThing', 'doThingDetailed']), [])
})

test('a plugin capability RPC reference is reported', () => {
  const dir = repoWith({
    'plugins/bad/web/a.ts': 'nativeHostCapabilityRpc()\n',
  })
  assert.ok(productTsFiles(dir).some((file) => file.endsWith('plugins/bad/web/a.ts')))
  assert.match(capabilityLeak('plugins/bad/web/a.ts', 'nativeHostCapabilityRpc()'), /nativeHostCapabilityRpc/)
})

test('a plugin import of a kernel view is reported', () => {
  const dir = repoWith({
    'plugins/bad/web/page.ts': "import { Home } from '../../../src/views/Home'\n",
  })
  assert.deepEqual(pluginViewImportProblems(dir), ['plugins/bad/web/page.ts imports src/views'])
})

test('a plugin test missing from npm scripts is unregistered', () => {
  const dir = repoWith({
    'package.json': JSON.stringify({ scripts: { test: 'node --test src/ok.test.ts' } }),
    'src/ok.test.ts': 'test("ok", () => {})\n',
    'plugins/bad/test/bad.test.ts': 'test("bad", () => {})\n',
  })
  const registry = testRegistry(dir)
  assert.deepEqual(registry.pluginOrphans, ['plugins/bad/test/bad.test.ts'])
  assert.ok(registry.registered.has('src/ok.test.ts'))
})

test('real plugin tests are named by an npm script', () => {
  const registry = testRegistry(repoRoot)
  assert.deepEqual(registry.pluginOrphans, [])
  assert.ok(registry.registered.has('plugins/example-ping/test/plugin.test.ts'))
  assert.ok(registry.registered.has('packages/plugin-api/src/index.test.ts'))
})

test('a plugin bridge method without a token check is reported', () => {
  const dir = repoWith({
    'plugins/bad/android/src/Bad.kt': `
      class Bad {
        @JavascriptInterface
        fun open() { }
      }
    `,
  })
  const files = collectBridgeFiles(dir)
  assert.equal(files.length, 1)
  assert.match(files[0].path, /^plugins\/bad\//)
  const problems = checkBridgeTokens(files, new Map())
  assert.ok(problems.some((line) => line.includes('Bad.kt#open')))
})

test('a comment or string that mentions @JavascriptInterface is not a bridge method', () => {
  const src = `
    /** The @JavascriptInterface entry stays on PocketBridge. */
    fun handle() { leak() }
    val label = "@JavascriptInterface"
    // @JavascriptInterface
    fun deny(message: String) = message
    class X {
      @JavascriptInterface
      fun open() { }
    }
  `
  assert.deepEqual(
    parseBridgeMethods(src).map((method) => method.name),
    ['open'],
  )
  const problems = checkBridgeTokens([{ file: 'X.kt', src }], new Map())
  assert.equal(problems.length, 1)
  assert.match(problems[0], /X\.kt#open/)
})

test('hostRpc counts only when that helper checks the host token', () => {
  const gated = `
    private fun hostRpc(hostToken: String?): String {
      if (!validHostBridgeToken(hostToken)) return "no"
      return "ok"
    }
    @JavascriptInterface
    fun savePublicFileRpc(hostToken: String?): String = hostRpc(hostToken)
    @JavascriptInterface
    fun leak(): String = "open"
  `
  const problems = checkBridgeTokens([{ file: 'PocketBridge.kt', src: gated }], new Map())
  assert.ok(!problems.some((line) => line.includes('savePublicFileRpc')))
  assert.ok(problems.some((line) => line.includes('#leak')))

  const uncheckedHelper = `
    private fun hostRpc(hostToken: String?): String = "open"
    @JavascriptInterface
    fun savePublicFileRpc(hostToken: String?): String = hostRpc(hostToken)
  `
  const bypass = checkBridgeTokens(
    [{ file: 'PocketBridge.kt', src: uncheckedHelper }],
    new Map(),
  )
  assert.ok(bypass.some((line) => line.includes('savePublicFileRpc')))

  const otherName = `
    private fun otherRpc(hostToken: String?): String {
      if (!validHostBridgeToken(hostToken)) return "no"
      return "ok"
    }
    @JavascriptInterface
    fun savePublicFileRpc(hostToken: String?): String = otherRpc(hostToken)
  `
  const other = checkBridgeTokens([{ file: 'PocketBridge.kt', src: otherName }], new Map())
  assert.ok(other.some((line) => line.includes('savePublicFileRpc')))

  const forcedTrue = `
    @JavascriptInterface
    fun savePublicFileRpc(hostToken: String?): String {
      return denyUnlessHostMethod(true, hostToken, "no")
    }
  `
  const flag = checkBridgeTokens([{ file: 'P.kt', src: forcedTrue }], new Map())
  assert.ok(flag.some((line) => line.includes('savePublicFileRpc')))

  const commentedCheck = `
    @JavascriptInterface
    fun savePublicFileRpc(hostToken: String?): String {
      // validHostBridgeToken(hostToken)
      return "open"
    }
  `
  const comment = checkBridgeTokens([{ file: 'P.kt', src: commentedCheck }], new Map())
  assert.ok(comment.some((line) => line.includes('savePublicFileRpc')))
})

test('a discarded hostRpc result does not validate the bridge method', () => {
  const helper = `
    private fun hostRpc(hostToken: String?): String {
      if (!validHostBridgeToken(hostToken)) return "no"
      return "ok"
    }
  `
  const dropped = `
    ${helper}
    @JavascriptInterface
    fun savePublicFileRpc(hostToken: String?): String {
      hostRpc(hostToken)
      return "other"
    }
  `
  const droppedProblems = checkBridgeTokens([{ file: 'PocketBridge.kt', src: dropped }], new Map())
  assert.ok(droppedProblems.some((line) => line.includes('savePublicFileRpc')))

  const otherReturn = `
    ${helper}
    @JavascriptInterface
    fun savePublicFileRpc(hostToken: String?): String {
      val gated = hostRpc(hostToken)
      return "other"
    }
  `
  const otherProblems = checkBridgeTokens([{ file: 'PocketBridge.kt', src: otherReturn }], new Map())
  assert.ok(otherProblems.some((line) => line.includes('savePublicFileRpc')))

  const returned = `
    ${helper}
    @JavascriptInterface
    fun savePublicFileRpc(hostToken: String?): String {
      val gated = hostRpc(hostToken) { "x" }
      return gated
    }
  `
  assert.equal(checkBridgeTokens([{ file: 'PocketBridge.kt', src: returned }], new Map()).length, 0)
})

test('every PocketBridge hostRpc call is the method result', () => {
  const src = readFileSync(
    join(repoRoot, 'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/bridge/PocketBridge.kt'),
    'utf8',
  )
  assert.deepEqual(checkBridgeTokens([{ file: 'PocketBridge.kt', src }], ALLOWLIST), [])
  const rpcMethods = parseBridgeMethods(src).filter((method) =>
    method.body.includes('hostRpc('),
  )
  assert.ok(rpcMethods.length > 0)
  for (const method of rpcMethods) {
    assert.equal(bodyHasTokenGate(method.body, true), true, method.name)
  }
})

test('the ime plugin bridge is scanned and already checks the token', () => {
  const files = collectBridgeFiles(repoRoot)
  const ime = files.filter((file) => file.path.startsWith('plugins/composition-input/'))
  assert.equal(ime.length, 1)
  assert.equal(checkBridgeTokens(ime).length, 0)
  assert.ok(ime[0].src.includes('@JavascriptInterface'))
})
