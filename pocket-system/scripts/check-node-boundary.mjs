/**
 * Core sources may mention node-owned paths only as often as
 * docs/plugin-contract/node-boundary.json records.
 * Each non-comment line that names a node-owned path counts once.
 * Kotlin and Swift lines also count when they name a node runtime token.
 * A missing record is an empty baseline: any mention fails, and the check
 * does not write a new record. A higher count fails. A lower count exits 0
 * and prints `node scripts/check-node-boundary.mjs --lower`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, extname, join, posix, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { stripCodeLine } from '../packages/plugin-tools/guards/kernel-mentions.mjs'
import {
  commitCountLower,
  compareCounts,
  planCountLower,
  readBaseline,
} from '../packages/plugin-tools/guards/ratchet.mjs'

export const BASELINE_REL = 'docs/plugin-contract/node-boundary.json'
const LOWER_COMMAND = 'node scripts/check-node-boundary.mjs --lower'

const OWNED_DIRS = [
  'plugins/node-mine/',
  'plugins/node-nearby/',
  'plugins/node-base/',
  'plugins/lan-core/',
  'plugins/cast-display/',
  'plugins/nearby-transfer/',
  'plugins/node-mesh/',
  'plugins/node-mesh-sensor/',
  'plugins/node-mesh-data/',
  'plugins/node-mesh-compute/',
  'plugins/node-mesh-actions/',
  'plugins/node-linked/',
  'plugins/node-hosted/',
  'src/lib/mineObjects/',
  'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/lan/',
  'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/display/',
  'apps/mobile-shell/android/app/src/test/java/app/sepzok/runtime/lan/',
  'apps/mobile-shell/android/app/src/test/java/app/sepzok/runtime/display/',
  'apps/ios-shell/Sepzok/Replica/',
  'apps/ios-shell/Sepzok/Lan/',
  'apps/ios-shell/Sepzok/Display/',
  'apps/ios-shell/MeshVerdict/',
]

/** @type {{ path: string, test: boolean }[]} */
const OWNED_FILE_SPECS = [
  { path: 'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/OpenAppReplicaHostUi.kt', test: false },
  { path: 'plugins/node-mesh/web/capabilityPick.ts', test: true },
  { path: 'plugins/node-mesh/web/capabilityVerdictText.ts', test: true },
  { path: 'plugins/node-mesh/web/catalog.ts', test: false },
  { path: 'plugins/node-mesh/web/hostCapabilityMesh.ts', test: true },
  { path: 'plugins/node-mesh/web/hostCapabilitySlotIds.ts', test: true },
  { path: 'plugins/node-mesh/web/hostSlotCatalog.ts', test: false },
  { path: 'plugins/node-mesh/web/hostSlotTitles.ts', test: false },
  { path: 'plugins/node-mesh/web/invokeMineSlot.ts', test: true },
  { path: 'plugins/node-mesh-actions/web/materialTodos.ts', test: true },
  { path: 'plugins/node-mesh-sensor/web/meshHostSession.ts', test: false },
  { path: 'plugins/node-mesh/web/mineCapabilities.ts', test: true },
  { path: 'plugins/node-mesh/web/mineDevicePick.ts', test: false },
  { path: 'plugins/node-mesh/web/mineHostShare.ts', test: false },
  { path: 'plugins/node-mesh-sensor/web/mineSensorConsent.ts', test: true },
  { path: 'plugins/node-mesh-actions/web/peerActionHost.ts', test: false },
  { path: 'plugins/node-mesh-data/web/sessionDataHost.ts', test: false },
  { path: 'plugins/node-mesh-data/web/sessionDataVerb.ts', test: true },
  { path: 'plugins/node-mesh-data/web/sessionDataLive.test.ts', test: false },
  { path: 'plugins/node-mesh-actions/web/useInstallPeerActionHost.ts', test: false },
  { path: 'plugins/node-mesh/web/writeback.ts', test: true },
  { path: 'plugins/node-mesh/web/moduleHostRpc.test.ts', test: false },
  { path: 'src/components/DeviceRenameModal.tsx', test: false },
  { path: 'src/components/HomeDeviceMenu.tsx', test: false },
  { path: 'plugins/node-linked/web/components/LinkedDiscoverSelfSheet.tsx', test: false },
  { path: 'plugins/node-linked/web/components/LinkedHomePanel.tsx', test: false },
  { path: 'plugins/node-linked/web/components/LinkedSetupSheet.tsx', test: false },
  { path: 'src/components/MineClaimHostBridge.tsx', test: false },
  { path: 'src/components/MineDevicePickModal.tsx', test: false },
  { path: 'src/components/MineJoinConfirmModal.tsx', test: false },
  { path: 'src/components/MinePeerMenuGrid.tsx', test: false },
  { path: 'src/components/MineSensorConsentModal.tsx', test: false },
  { path: 'src/components/MineShareScopeModal.tsx', test: false },
  { path: 'src/components/MineSlotSwitchBar.tsx', test: false },
  { path: 'plugins/node-hosted/web/components/OfficialNodesScanSection.tsx', test: false },
  { path: 'src/components/PairOfferHostBridge.tsx', test: false },
  { path: 'src/components/SessionDataConsentModal.tsx', test: false },
  { path: 'plugins/nearby-transfer/web/NearbyTransferPanel.tsx', test: false },
  { path: 'plugins/cast-display/web/DisplayCastView.tsx', test: false },
  { path: 'src/lib/home/homeDeviceRows.ts', test: true },
  { path: 'plugins/node-linked/web/home/linkedConnectIntent.ts', test: false },
  { path: 'plugins/node-linked/web/home/linkedDiscoverSelfIntent.ts', test: false },
  { path: 'plugins/node-linked/web/home/linkedDiscoverSession.ts', test: true },
  { path: 'plugins/node-linked/web/home/linkedInfoChrome.ts', test: false },
  { path: 'plugins/node-linked/web/home/pickAutoLinkedPeer.ts', test: false },
  { path: 'src/lib/home/removeHomeDevice.ts', test: true },
  { path: 'plugins/node-linked/web/intlSetup/linkedSetup.ts', test: true },
  { path: 'src/lib/hostProbeMine.ts', test: false },
  { path: 'src/lib/hostProbeMineEnv.ts', test: false },
  { path: 'src/lib/speech/peerMicChunks.ts', test: false },
  { path: 'plugins/node-hosted/web/dsh/DshSaasLabApp.tsx', test: false },
  { path: 'plugins/node-linked/web/dsh/DshLinkedAdminApp.tsx', test: false },
  { path: 'plugins/node-linked/web/dsh/DshLinkedRailApp.tsx', test: false },
  { path: 'src/dsh/DshMineAdminApp.tsx', test: false },
  { path: 'src/dsh/DshMineRailApp.tsx', test: false },
  { path: 'plugins/node-linked/test/dshLinkedSurface.test.ts', test: false },
]

const OWNED_EXACT = new Set()
const OWNED_STEMS = new Set()
for (const spec of OWNED_FILE_SPECS) {
  OWNED_EXACT.add(spec.path)
  const stem = spec.path.replace(/\.(tsx?|kt|swift)$/, '')
  OWNED_STEMS.add(stem)
  if (!spec.test) continue
  OWNED_EXACT.add(`${stem}.test.ts`)
  OWNED_EXACT.add(`${stem}.test.tsx`)
  OWNED_STEMS.add(`${stem}.test`)
}

const NATIVE_TOKENS = [
  'app.sepzok.runtime.display',
  'app.sepzok.runtime.lan',
  'runtime.display',
  'runtime.lan',
  'MineHostCapabilityMesh',
  'OpenAppReplica',
  'PackageTransfer',
  'DisplayLan',
  'MeshVerdict',
  'Replica/',
].map((token) => {
  const body = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  if (token.endsWith('/')) return new RegExp(body)
  return new RegExp(`${body}(?![a-z0-9_])`)
})

const SCAN_ROOTS = [
  { dir: 'src', ext: new Set(['.ts', '.tsx']) },
  { dir: 'apps/mobile-shell/android/app/src', ext: new Set(['.kt']) },
  { dir: 'apps/ios-shell', ext: new Set(['.swift']) },
  { dir: 'apps/macos-shell', ext: new Set(['.ts']) },
]

const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', 'Pods'])

function normalizeRel(rel) {
  return String(rel).replaceAll('\\', '/').replace(/^\.\//, '')
}

function includesBounded(haystack, needle) {
  let from = 0
  while (from < haystack.length) {
    const at = haystack.indexOf(needle, from)
    if (at < 0) return false
    const after = haystack[at + needle.length]
    if (after == null || !/[A-Za-z0-9_]/.test(after)) return true
    from = at + 1
  }
  return false
}

const COMPANION_SUFFIXES = [
  '.semantics.test.ts',
  '.pairConfirm.test.ts',
  '.hooks.test.ts',
  '.test.tsx',
  '.test.ts',
]

function companionOfOwned(path) {
  for (const suffix of COMPANION_SUFFIXES) {
    if (!path.endsWith(suffix)) continue
    const stem = path.slice(0, -suffix.length)
    if (OWNED_STEMS.has(stem) || OWNED_EXACT.has(`${stem}.ts`) || OWNED_EXACT.has(`${stem}.tsx`)) return true
    if (OWNED_DIRS.includes(`${stem}/`)) return true
  }
  return false
}

function pathIsOwned(raw) {
  let path = String(raw).replaceAll('\\', '/').split(/[?#]/)[0]
  if (path.startsWith('./')) path = path.slice(2)
  while (path.endsWith('/')) path = path.slice(0, -1)
  if (!path || path === '.') return false
  if (OWNED_EXACT.has(path)) return true
  const noExt = path.replace(/\.(tsx?|jsx?|mjs|cjs|kt|swift)$/, '')
  if (OWNED_STEMS.has(noExt)) return true
  if (companionOfOwned(path)) return true
  for (const dir of OWNED_DIRS) {
    if (path === dir.slice(0, -1) || path.startsWith(dir) || noExt.startsWith(dir)) return true
  }
  return false
}

export function isNodeOwnedPath(rel) {
  return pathIsOwned(normalizeRel(rel))
}

function mentionsOwnedLiteral(text) {
  const norm = text.replaceAll('\\', '/')
  if (!norm.includes('src/') && !norm.includes('apps/')) return false
  for (const dir of OWNED_DIRS) {
    if (includesBounded(norm, dir.slice(0, -1))) return true
  }
  for (const filePath of OWNED_EXACT) {
    if (includesBounded(norm, filePath)) return true
  }
  return false
}

function specifierIsOwned(fromRel, spec) {
  const cleaned = spec.replaceAll('\\', '/').split(/[?#]/)[0].trim()
  if (!cleaned) return false
  if (cleaned.startsWith('.')) {
    const resolved = posix.normalize(posix.join(posix.dirname(fromRel), cleaned))
    if (pathIsOwned(resolved)) return true
  }
  if (pathIsOwned(posix.normalize(cleaned))) return true
  return mentionsOwnedLiteral(cleaned)
}

function quotedSpecs(code) {
  const re = /(['"`])((?:\\.|(?!\1)[^\\])*)\1/g
  /** @type {string[]} */
  const out = []
  let match
  while ((match = re.exec(code))) out.push(match[2].replace(/\\(.)/g, '$1'))
  return out
}

function lineMentions(rel, code, native) {
  if (native && NATIVE_TOKENS.some((pattern) => pattern.test(code))) return true
  if (!code.includes('/')) return false
  if (mentionsOwnedLiteral(code)) return true
  for (const spec of quotedSpecs(code)) {
    if ((spec.includes('/') || spec.startsWith('.')) && specifierIsOwned(rel, spec)) return true
  }
  return false
}

/**
 * Matching lines for a core file, or null when the file is node-owned.
 * @param {string} rel
 * @param {string} source
 * @returns {string[] | null}
 */
export function nodeBoundaryMentionLines(rel, source) {
  const norm = normalizeRel(rel)
  if (isNodeOwnedPath(norm)) return null
  const native = norm.endsWith('.kt') || norm.endsWith('.swift')
  const state = { block: false, quote: null }
  /** @type {string[]} */
  const lines = []
  const raw = String(source).split('\n')
  for (let index = 0; index < raw.length; index += 1) {
    const stripped = stripCodeLine(raw[index], state)
    state.block = stripped.block
    state.quote = stripped.quote
    if (!stripped.code.trim()) continue
    if (!lineMentions(norm, stripped.code, native)) continue
    lines.push(`${index + 1}: ${stripped.code.trim()}`)
  }
  return lines
}

/**
 * How many node-owned mentions a core file has.
 * Null means the file is node-owned and is not a core file.
 * @param {string} rel
 * @param {string} source
 * @returns {number | null}
 */
export function countNodeBoundary(rel, source) {
  const lines = nodeBoundaryMentionLines(rel, source)
  if (lines == null) return null
  return lines.length
}

function toRel(root, abs) {
  return relative(root, abs).split(sep).join('/')
}

function walk(abs, root, exts, out) {
  let names = []
  try {
    names = readdirSync(abs)
  } catch {
    return
  }
  for (const name of names) {
    if (SKIP_DIRS.has(name) || name.includes('.generated.')) continue
    const absChild = join(abs, name)
    const rel = toRel(root, absChild)
    if (rel === 'apps/ios-shell/www' || rel.startsWith('apps/ios-shell/www/')) continue
    // The host index lists every open unit. Channel bundles, which are generated, decide which editions load a unit.
    if (rel === 'src/lib/capability/hostPlugins.assembled.ts') continue
    let st
    try {
      st = statSync(absChild)
    } catch {
      continue
    }
    if (isNodeOwnedPath(rel)) continue
    if (st.isDirectory()) {
      walk(absChild, root, exts, out)
      continue
    }
    if (!st.isFile()) continue
    if (!exts.has(extname(name))) continue
    out.push(rel)
  }
}

function listCoreFiles(root) {
  /** @type {string[]} */
  const out = []
  for (const spec of SCAN_ROOTS) walk(join(root, spec.dir), root, spec.ext, out)
  return out
}

export function scanNodeBoundary(root) {
  /** @type {Record<string, number>} */
  const counts = {}
  /** @type {Map<string, string[]>} */
  const hits = new Map()
  for (const rel of listCoreFiles(root)) {
    const lines = nodeBoundaryMentionLines(rel, readFileSync(join(root, rel), 'utf8'))
    if (lines == null || lines.length === 0) continue
    counts[rel] = lines.length
    hits.set(rel, lines)
  }
  return { counts, hits }
}

export function reportNodeBoundary(current, baseline, hits) {
  return compareCounts('node-boundary', current, baseline, hits)
}

function summary(kind, counts) {
  const files = Object.keys(counts).length
  let total = 0
  for (const count of Object.values(counts)) total += count
  return `node-boundary ${kind}: ${files} files, ${total} mentions`
}

/**
 * @param {{ root: string, baselinePath: string, lower?: boolean, log?: (line: string) => void, error?: (line: string) => void }} options
 */
export function runNodeBoundaryCheck(options) {
  const log = options.log || console.log
  const error = options.error || console.error
  const { counts, hits } = scanNodeBoundary(options.root)
  const lower = options.lower === true
  const baseline = existsSync(options.baselinePath)
    ? readBaseline(options.baselinePath)
    : {}
  if (!existsSync(options.baselinePath)) {
    if (lower) {
      const plan = planCountLower(counts, {})
      if (!plan.ok) {
        error(plan.raised.join('\n'))
        return 1
      }
      return 0
    }
    const { errors } = reportNodeBoundary(counts, baseline, hits)
    if (errors.length) {
      error(errors.join('\n'))
      return 1
    }
    log(summary('ok', counts))
    return 0
  }
  if (lower) {
    const plan = planCountLower(counts, baseline)
    if (!plan.ok) {
      error(plan.raised.join('\n'))
      return 1
    }
    if (commitCountLower(options.baselinePath, plan)) log(plan.diff.join('\n'))
    else log('node-boundary baseline unchanged')
    return 0
  }
  const { errors, hints } = reportNodeBoundary(counts, baseline, hits)
  if (errors.length) {
    error(errors.join('\n'))
    return 1
  }
  if (hints.length) {
    log(`基线高于当前计数，请降低基线：${LOWER_COMMAND}`)
    for (const hint of hints) {
      log(hint.replaceAll('npm run plugin:ratchet -- --lower', LOWER_COMMAND))
    }
    return 0
  }
  log(summary('ok', counts))
  return 0
}

const invokedDirectly = process.argv[1]
  && resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (invokedDirectly) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  process.exit(runNodeBoundaryCheck({
    root,
    baselinePath: join(root, BASELINE_REL),
    lower: process.argv.includes('--lower'),
  }))
}
