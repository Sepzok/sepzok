/**
 * One-shot adopt: product session-data store under Application Support may be
 * empty while a historical store still lives under Application Support
 * sepzok-data/.dsh-session-data or ~/.dsh-session-data/root. Copy once so
 * menus/modules are not lost.
 *
 * Default: only when the product store has no spaces.json.
 * force: replace product store from legacy (caller must stop session-data first).
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const LEGACY_STORE_ADOPTED_MARKER = '.legacy-store-adopted'

/**
 * @param {string} [home]
 * @returns {string[]}
 */
export function legacySessionStoreCandidates(home = os.homedir()) {
  return [
    path.join(home, 'Library', 'Application Support', 'sepzok-data', '.dsh-session-data'),
    path.join(home, '.dsh-session-data', 'root'),
  ]
}

/**
 * @param {string} storePath
 * @returns {boolean}
 */
export function productStoreHasSpaces(storePath) {
  return fs.existsSync(path.join(storePath, 'spaces.json'))
}

/**
 * @param {string} storePath
 * @returns {boolean}
 */
export function hasAdoptMarker(storePath) {
  return fs.existsSync(path.join(storePath, LEGACY_STORE_ADOPTED_MARKER))
}

/**
 * Pick the first legacy dir that looks like a real multi-space store.
 * @param {string[]} [candidates]
 * @returns {string | null}
 */
export function findLegacySessionStore(candidates = legacySessionStoreCandidates()) {
  for (const dir of candidates) {
    if (!dir || !fs.existsSync(dir)) continue
    if (!fs.existsSync(path.join(dir, 'spaces.json'))) continue
    if (!fs.existsSync(path.join(dir, 'projects'))) continue
    return dir
  }
  return null
}

/**
 * @param {{
 *   storePath: string,
 *   home?: string,
 *   force?: boolean,
 *   now?: () => Date,
 *   log?: (msg: string) => void,
 * }} opts
 * @returns {{
 *   action: 'skipped' | 'adopted' | 'forced',
 *   reason?: string,
 *   from?: string,
 *   backup?: string | null,
 * }}
 */
export function adoptLegacySessionStore(opts) {
  const storePath = path.resolve(String(opts.storePath || '').trim())
  if (!storePath) {
    throw new Error('adoptLegacySessionStore: storePath required')
  }
  const home = opts.home || os.homedir()
  const force = opts.force === true
  const log = typeof opts.log === 'function' ? opts.log : () => {}
  const now = typeof opts.now === 'function' ? opts.now : () => new Date()

  const legacy = findLegacySessionStore(legacySessionStoreCandidates(home))
  if (!legacy) {
    return { action: 'skipped', reason: 'no_legacy_store' }
  }
  if (path.resolve(legacy) === storePath) {
    return { action: 'skipped', reason: 'same_path' }
  }

  const hasSpaces = productStoreHasSpaces(storePath)
  if (hasSpaces && !force) {
    return { action: 'skipped', reason: 'product_has_spaces' }
  }
  if (hasAdoptMarker(storePath) && !force) {
    return { action: 'skipped', reason: 'already_adopted' }
  }

  let backup = null
  if (fs.existsSync(storePath)) {
    const stamp = now().toISOString().replace(/[:.]/g, '-')
    backup = `${storePath}.pre-legacy-adopt-${stamp}`
    fs.cpSync(storePath, backup, { recursive: true })
    log(`[adopt-legacy-session-store] backup → ${backup}`)
    fs.rmSync(storePath, { recursive: true, force: true })
  }

  fs.mkdirSync(path.dirname(storePath), { recursive: true })
  fs.cpSync(legacy, storePath, { recursive: true })
  const marker = {
    from: legacy,
    at: now().toISOString(),
    force,
    backup,
  }
  fs.writeFileSync(
    path.join(storePath, LEGACY_STORE_ADOPTED_MARKER),
    `${JSON.stringify(marker, null, 2)}\n`,
    'utf8',
  )
  log(`[adopt-legacy-session-store] ${force ? 'forced' : 'adopted'} ${legacy} → ${storePath}`)
  return {
    action: force ? 'forced' : 'adopted',
    from: legacy,
    backup,
  }
}

function parseArgs(argv) {
  const out = { force: false, storePath: '', home: '' }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--force') out.force = true
    else if (a === '--store' && argv[i + 1]) out.storePath = argv[++i]
    else if (a === '--home' && argv[i + 1]) out.home = argv[++i]
  }
  return out
}

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(fileURLToPath(import.meta.url)) === path.resolve(process.argv[1])

if (isMain) {
  const args = parseArgs(process.argv.slice(2))
  const { resolveRecordStoreRoot } = await import('../../src/shared/dataRoot.mjs')
  const storePath =
    args.storePath || process.env.RECORD_STORE_PATH || resolveRecordStoreRoot(null)
  const result = adoptLegacySessionStore({
    storePath,
    home: args.home || undefined,
    force: args.force,
    log: (msg) => console.log(msg),
  })
  console.log(JSON.stringify(result, null, 2))
  if (result.action === 'skipped' && args.force) {
    console.error(
      `[adopt-legacy-session-store] force requested but skipped: ${result.reason}`,
    )
    process.exit(1)
  }
}
