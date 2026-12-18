/**
 * Smoke / contract tests for share-target.
 * Run: node scripts/test-share-target.mjs
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const src = readFileSync(join(root, 'src/lib/shareTarget.ts'), 'utf8')
const compose = readFileSync(join(root, 'src/lib/shareCompose.ts'), 'utf8')
const ktMain = join(
  root,
  'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/MainActivity.kt',
)
const ktShare = join(
  root,
  'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/MainActivitySharePayload.kt',
)
const ktShareOutbound = join(
  root,
  'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/MainActivityShareOutbound.kt',
)
const kt =
  readFileSync(ktMain, 'utf8') +
  readFileSync(ktShare, 'utf8') +
  readFileSync(ktShareOutbound, 'utf8')
const manifest = readFileSync(
  join(root, 'apps/mobile-shell/android/app/src/main/AndroidManifest.xml'),
  'utf8',
)

test('shareTarget exports candidates + classify + bridge helpers', () => {
  assert.match(src, /export function listShareCandidates/)
  assert.match(src, /export function classifySharePayload/)
  assert.match(src, /export function mimeMatches/)
  assert.match(src, /HOST_COMPOSE_LABEL = t\('errors\.share\.hostComposeLabel'\)/)
  assert.match(src, /source: 'sepzap-share'/)
  assert.match(src, /consumeSharePayload/)
})

test('host compose is always a candidate (not fallback-only)', () => {
  assert.match(src, /Host compose is always included/)
  assert.match(src, /kind: 'hostCompose'/)
  assert.match(compose, /export async function composeAppFromShare/)
  assert.match(compose, /shared\/share-image/)
})

test('mimeMatches rules documented in source', () => {
  assert.match(src, /pattern\.endsWith\('\/\*'\)/)
  assert.match(src, /pattern === '\*\/\*'/)
})

test('MainActivity emits JSON share payload + image/* path', () => {
  assert.match(kt, /fun buildShareJson/)
  assert.match(kt, /Base64\.encodeToString/)
  assert.match(kt, /shareErrorJson\("too_large"\)/)
  assert.match(kt, /MAX_SHARE_BYTES = 4 \* 1024 \* 1024/)
  assert.match(kt, /share=1/)
  assert.match(kt, /fun consumeSharePayload/)
})

test('Host handles text and image SEND; JSON SEND belongs to file-import-android', () => {
  const fileImport = readFileSync(
    join(root, 'plugins/file-import-android/android/src/main/AndroidManifest.xml'),
    'utf8',
  )
  function sendTargets(xml) {
    return Array.from(xml.matchAll(/<intent-filter\b[\s\S]*?<\/intent-filter>/g), ([block]) => block)
      .filter((block) => block.includes('android.intent.action.SEND"'))
  }
  const host = sendTargets(manifest)
  const hasTarget = (filters, mime) => filters.some((block) =>
    block.includes('@string/share_import_label') &&
    block.includes('android.intent.category.DEFAULT"') &&
    block.includes('android:mimeType="' + mime + '"'),
  )
  assert.ok(hasTarget(host, 'text/plain'))
  assert.ok(hasTarget(host, 'image/*'))
  assert.doesNotMatch(manifest, /android:mimeType="application\/json"/)
  assert.ok(hasTarget(sendTargets(fileImport), 'application/json'))
})

test('runtime injects sepzok.share bridge', () => {
  const runtime = readFileSync(join(root, 'src/lib/runtime/injectBridge.ts'), 'utf8')
  const bridge = readFileSync(join(root, 'src/lib/runtime/shareBridge.ts'), 'utf8')
  assert.match(runtime, /installShareBridge/)
  assert.match(bridge, /window\.sepzok\.share/)
  assert.match(runtime, /shareBridge/)
})

test('today-workbench declares acceptShare and consumes share', () => {
  const main = readFileSync(
    join(root, 'src/lib/presets/today-workbench/main.js'),
    'utf8',
  )
  const meta = readFileSync(
    join(root, 'src/lib/presets/todayWorkbench.ts'),
    'utf8',
  )
  assert.match(meta, /TODAY_WORKBENCH_ACCEPT_SHARE/)
  assert.match(main, /sepzok\.share\.consume/)
})

test('outbound share unified exit: send/canSend + shareOutbound helper', () => {
  const runtime = readFileSync(join(root, 'src/lib/runtime/shareBridge.ts'), 'utf8')
  const outbound = readFileSync(join(root, 'src/lib/shareOutbound.ts'), 'utf8')
  assert.match(runtime, /canSend:\s*function/)
  assert.match(runtime, /send:\s*function/)
  assert.match(src, /'send'/)
  assert.match(src, /'canSend'/)
  assert.match(outbound, /export async function shareOutbound/)
  assert.match(outbound, /export async function shareTextFile/)
  assert.match(outbound, /SHARE_OUTBOUND_MAX_BYTES/)
})

test('Android FileProvider + shareOutbound chooser', () => {
  assert.match(kt, /fun MainActivity\.shareOutbound\(/)
  assert.match(kt, /FileProvider\.getUriForFile/)
  assert.match(kt, /Intent\.ACTION_SEND/)
  assert.match(kt, /Intent\.createChooser/)
  assert.match(kt, /resolveActivity/)
  assert.match(kt, /CountDownLatch/)
  assert.match(kt, /无可用分享目标/)
  assert.match(manifest, /FileProvider/)
  assert.match(manifest, /fileprovider/)
  const paths = readFileSync(
    join(root, 'apps/mobile-shell/android/app/src/main/res/xml/file_paths.xml'),
    'utf8',
  )
  assert.match(paths, /cache-path/)
  assert.match(paths, /share\//)
})

test('Android gatewayRpc requires host bridge token and principal param', () => {
  const bridgeDir = join(dirname(ktMain), 'bridge')
  const entry = readFileSync(join(bridgeDir, 'PocketBridge.kt'), 'utf8')
  const handler = readFileSync(join(bridgeDir, 'BridgeGateway.kt'), 'utf8')
  assert.match(readFileSync(ktMain, 'utf8'), /__sepzokHostBridgeToken/)
  assert.match(entry, /@JavascriptInterface\s+fun gatewayRpc\(\s*hostToken: String\?,\s*secret: String\?,\s*principal: String\?,/)
  assert.match(entry, /BridgeGateway\.handle\(\s*gateway,\s*activity\.validHostBridgeToken\(hostToken\),\s*secret,\s*principal,/)
  assert.match(handler, /if \(m != "health" && !validHostToken\) \{\s*return BridgeRpc\.deny\("仅宿主页面可调用网关桥/)
  assert.match(handler, /gateway\.rpc\(secret, principal, m, bodyJson\)/)
  const core = readFileSync(
    join(
      root,
      'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/gateway/GatewayCore.kt',
    ),
    'utf8',
  )
  // invoke paths strip body.principal; grants.* keep it as grant subject
  assert.match(core, /body\.remove\("principal"\)/)
  assert.match(core, /grants\.upsert/)
  assert.match(core, /grants\.revoke/)
  assert.match(core, /method != "grants\.upsert"/)
  assert.match(core, /configCorrupt/)
})

test('LibraryView exposes 分享到…', () => {
  const lib = readFileSync(join(root, 'src/views/LibraryView.tsx'), 'utf8')
  const copy = readFileSync(join(root, 'src/lib/i18n/locales/zh-CN/library.ts'), 'utf8')
  assert.match(copy, /分享到…/)
  assert.match(lib, /shareTextFile/)
})
