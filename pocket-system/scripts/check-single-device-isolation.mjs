#!/usr/bin/env node
/**
 * Single-device isolation: capability kernel stays off the create / list / boot path,
 * and only the transport module calls the replica host RPC.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { expandTrackedPaths, GUARD_ROOTS } from './lib/tracked-source.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const rpcAllow = new Set([
  'plugins/node-nearby/web/nativeBridge.ts',
  'plugins/node-mesh/web/capabilityKernel/transport.ts',
  'src/lib/hostProbe.ts',
])

const refreshAllow = new Set([
  'plugins/node-mesh/web/capabilityKernel/snapshot.ts',
  'plugins/node-mine/web/mineDevices/peerLinkStore.ts',
])

const bootBan = [
  'src/lib/gateway/agent.ts',
  'src/lib/hostDockFirst.ts',
  'src/App.tsx',
  'src/app/useAppOpenRun.ts',
  'src/app/useAppHostBootIdle.ts',
  'src/lib/environment/invoke.ts',
]

function walk(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === 'node_modules' || ent.name === 'dist') continue
    const full = path.join(dir, ent.name)
    if (ent.isDirectory()) walk(full, out)
    else if (/\.(ts|tsx)$/.test(ent.name)) out.push(full)
  }
  return out
}

export function productTsFiles(rootDir) {
  const files = []
  for (const top of GUARD_ROOTS) {
    if (top.includes('.')) continue
    const dir = path.join(rootDir, top)
    if (fs.existsSync(dir)) files.push(...walk(dir))
  }
  return files
}

export function capabilityLeak(relPath, text) {
  if (text.includes('nativeHostCapabilityRpc') && !rpcAllow.has(relPath)) {
    return `${relPath} references nativeHostCapabilityRpc`
  }
  if (text.includes('refreshMineDeviceSnapshot') && !refreshAllow.has(relPath)) {
    return `${relPath} calls refreshMineDeviceSnapshot`
  }
  return ''
}

function rel(full) {
  return path.relative(root, full).split(path.sep).join('/')
}

function fail(msg) {
  console.error(`check:single-device-isolation: ${msg}`)
  process.exitCode = 1
}

function runIsolation() {
for (const full of productTsFiles(root)) {
  const r = rel(full)
  if (r.includes('.test.')) continue
  const leak = capabilityLeak(r, fs.readFileSync(full, 'utf8'))
  if (leak) fail(leak)
}

for (const r of bootBan) {
  const text = fs.readFileSync(path.join(root, r), 'utf8')
  if (
    /refreshMineDeviceSnapshot|transportHostRpc|transportHostSession|transportFetchPeerSlots/.test(
      text,
    )
  ) {
    fail(`${r} reaches the capability kernel from create / list / boot`)
  }
}

const route = fs.readFileSync(
  path.join(root, 'plugins/node-mesh/web/capabilityKernel/route.ts'),
  'utf8',
)
const routeCode = route
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\/\/.*$/gm, '')
if (/\basync\b|\bawait\b/.test(routeCode)) {
  fail('route.ts must stay a synchronous function')
}

const kernelDir = path.join(root, 'plugins/node-mesh/web/capabilityKernel')
for (const ent of fs.readdirSync(kernelDir)) {
  if (!ent.endsWith('.ts') || ent.includes('.test.')) continue
  const text = fs.readFileSync(path.join(kernelDir, ent), 'utf8')
  if (/from ['"]react['"]|from ['"]react-dom['"]/.test(text)) {
    fail(`${ent} imports React`)
  }
}

const circleNeedle = 'hostMeshCircleVerdict'
const nativeNeedles = [
  'plugins/node-mesh/android/src/main/kotlin/app/sepzok/runtime/lan/MineHostCapabilityMesh.kt',
  'apps/macos-store/Sources/SepzokStoreReplica/MineHostCapabilityMesh.swift',
  'plugins/node-mesh/ios/MineHostCapabilityMesh.swift',
  'apps/sepzok-saas/lib/hostMeshGate.mjs',
]
for (const r of nativeNeedles) {
  const text = fs.readFileSync(path.join(root, r), 'utf8')
  if (!text.includes(circleNeedle) || !text.includes('forbidden')) {
    fail(`${r} is missing the circle verdict`)
  }
}

const consentChecks = [
  [
    'plugins/node-mesh-sensor/web/components/MineSensorConsentModal.tsx',
    '__sepzokHostBridgeToken',
    "pluginCall(token, androidHostPluginIds.sensor, 'complete', JSON.stringify({ token, allowed }))",
  ],
  [
    'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/SensorCaptureAccept.kt',
    'fun completeSensorCapture(token: String?, allowed: Boolean)',
    'validHostBridgeToken(token)',
  ],
  [
    'plugins/capture-consent/android/src/main/kotlin/app/sepzok/plugin/sensor/SensorCapturePlugin.kt',
    'SensorCaptureBridge.accept',
    '仅宿主页面可确认采集',
  ],
  [
    'apps/ios-shell/Sepzok/Shell/RootViewController.swift',
    'sepzokSensorCapture',
    'token"] as? String) == hostBridgeToken',
  ],
  [
    'apps/macos-store/Sources/SepzokStore/HostWebView.swift',
    'expectedToken',
    'token == expectedToken',
  ],
]
for (const [file, left, right] of consentChecks) {
  const text = fs.readFileSync(path.join(root, file), 'utf8')
  if (!text.includes(left) || !text.includes(right)) {
    fail(`${file} accepts sensor consent without the host bridge token`)
  }
}

const hold = fs.readFileSync(
  path.join(root, 'plugins/speech-capture/web/recordWav.ts'),
  'utf8',
)
const holdStart = hold.indexOf('async function tryMinePeerMicRecording')
const holdEnd = hold.indexOf('async function openWavRecording')
const holdBody = hold.slice(holdStart, holdEnd)
if (/pullMinePeerMicSnapshot|oneshot|ms:\s*800/.test(holdBody) || !holdBody.includes('sinceByte')) {
  fail('peer hold recording must keep the bytes from the gesture')
}

function trackedFiles() {
  const out = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' })
  return expandTrackedPaths(root, out.split('\0').filter(Boolean))
}

const tracked = new Set(trackedFiles())
const requiredTracked = [
  'plugins/node-mesh/web/capabilityKernel/registry-v2.json',
  'plugins/node-mesh/web/capabilityKernel/conformance-vectors-v2.json',
  'plugins/node-mesh/web/capabilityKernel/conformance-vectors-v2.sha256',
  'plugins/node-mesh/web/capabilityKernel/route.ts',
  'plugins/node-mesh/web/capabilityKernel/invoke.ts',
  'plugins/node-mesh/web/capabilityKernel/transport.ts',
  'plugins/node-mesh/web/capabilityKernel/delivery.ts',
  'plugins/node-mesh/web/capabilityKernel/index.ts',
  'plugins/node-mesh/android/src/main/kotlin/app/sepzok/runtime/lan/generated/CapabilityRegistry.kt',
  'plugins/node-mesh/ios/CapabilityRegistry.swift',
  'apps/macos-store/Sources/SepzokStoreReplica/CapabilityRegistry.swift',
  'plugins/node-mesh/android/src/main/kotlin/app/sepzok/runtime/lan/MineHostCapabilityMesh.kt',
  'plugins/node-mesh/ios/CapabilityVerdict.swift',
  'apps/macos-store/Sources/SepzokStoreReplica/CapabilityVerdict.swift',
  'apps/sepzok-saas/lib/hostMeshGate.mjs',
]
for (const rel of requiredTracked) {
  if (!tracked.has(rel)) fail(`${rel} is not tracked`)
  if (!fs.existsSync(path.join(root, rel))) fail(`${rel} is missing on disk`)
}

const digest = fs
  .readFileSync(
    path.join(root, 'plugins/node-mesh/web/capabilityKernel/conformance-vectors-v2.sha256'),
    'utf8',
  )
  .trim()
const digestFiles = [
  'apps/sepzok-saas/test/host-mesh-gate.test.mjs',
  'plugins/node-mesh/android/src/test/kotlin/app/sepzok/runtime/lan/CapabilityVerdictVectorsTest.kt',
  'apps/macos-store/Tests/SepzokStoreCoreTests/CapabilityVerdictVectorsTests.swift',
  'plugins/node-mesh/verdict/main.swift',
]
for (const rel of digestFiles) {
  const text = fs.readFileSync(path.join(root, rel), 'utf8')
  if (!text.includes(digest)) fail(`${rel} vector digest does not match ${digest.slice(0, 12)}`)
}

const registry = JSON.parse(
  fs.readFileSync(
    path.join(root, 'plugins/node-mesh/web/capabilityKernel/registry-v2.json'),
    'utf8',
  ),
)
const slotIds = registry.rows.map((row) => row.id)
const slotFree = [
  'plugins/node-mesh/web/capabilityKernel/route.ts',
  'plugins/node-mesh/web/capabilityKernel/invoke.ts',
  'plugins/node-mesh/web/capabilityKernel/transport.ts',
  'plugins/node-mesh/web/capabilityKernel/delivery.ts',
  'plugins/node-mesh/android/src/main/kotlin/app/sepzok/runtime/lan/MineHostCapabilityMesh.kt',
  'plugins/node-mesh/ios/CapabilityVerdict.swift',
  'apps/macos-store/Sources/SepzokStoreReplica/CapabilityVerdict.swift',
  'apps/sepzok-saas/lib/hostMeshGate.mjs',
]
for (const rel of slotFree) {
  const text = fs.readFileSync(path.join(root, rel), 'utf8')
  for (const id of slotIds) {
    if (text.includes(id)) fail(`${rel} names registry slot ${id}`)
  }
}

const frozenPath = /['"`][^'"`]*(?:\/control\/host-rpc|\/control\/host-session|\/control\/host-capabilities|\/v1\/replica\/action)/
const productTops = GUARD_ROOTS.filter((top) => !top.includes('.'))
for (const rel of tracked) {
  const inProduct = productTops.some((top) => rel === top || rel.startsWith(`${top}/`))
  if (!inProduct || !/\.(ts|tsx)$/.test(rel)) continue
  if (rel.includes('/capabilityKernel/')) continue
  if (rel.includes('.test.')) continue
  const full = path.join(root, rel)
  if (!fs.existsSync(full)) continue
  const text = fs.readFileSync(full, 'utf8')
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
  if (code.includes('nativeHostCapabilityRpc') && !rpcAllow.has(rel)) {
    fail(`${rel} references nativeHostCapabilityRpc outside the kernel`)
  }
  if (code.includes('invokePeerAction')) fail(`${rel} calls invokePeerAction`)
  if (frozenPath.test(code)) fail(`${rel} embeds a frozen capability URL`)
  // Top-level slot probes run while the kernel barrel is still loading, so
  // they import the leaf module. Only this exact statement is allowed.
  const probeImport =
    /import \{ registerLocalHostSlotProbe \} from ['"][^'"]*capabilityKernel\/meshState\.ts['"]/g
  const imports =
    code.replace(probeImport, '').match(/from ['"][^'"]*capabilityKernel\/[^'"]+['"]/g) ?? []
  for (const spec of imports) {
    if (spec.includes('capabilityKernel/index.ts')) continue
    if (rel === 'plugins/node-mine/web/mineDevices/peerLinkStore.ts' && spec.includes('capabilityKernel/snapshot.ts')) {
      continue
    }
    if (
      rel === 'plugins/node-mesh/web/hostSlotCatalog.ts' &&
      (spec.includes('capabilityKernel/registry.ts') || spec.includes('capabilityKernel/contract.ts'))
    ) {
      continue
    }
    fail(`${rel} imports ${spec} instead of capabilityKernel/index.ts`)
  }
}

const echo = fs.readFileSync(
  path.join(root, 'plugins/node-mesh/web/capabilityKernel/capabilityKernel.test.ts'),
  'utf8',
)
if (!echo.includes("id: 'test.echo'") || !echo.includes('share_disabled') || !echo.includes('deliveryHandle')) {
  fail('capabilityKernel.test.ts must walk the fixture row through route, denial, and handle delivery')
}

const vectorsRaw = fs.readFileSync(
  path.join(root, 'plugins/node-mesh/web/capabilityKernel/conformance-vectors-v2.json'),
  'utf8',
)
const vectorsHash = createHash('sha256').update(vectorsRaw).digest('hex')
if (vectorsHash !== digest) fail('conformance vector digest file is stale')

if (process.exitCode) process.exit(process.exitCode)
console.log('check:single-device-isolation ok')
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) runIsolation()
