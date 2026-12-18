/**
 * Channel repositories pin the plugin repositories they build with.
 * `sepzok-plugin-lock.json` lists one record per plugin repository:
 * tier, local path, and the commit a channel build must match.
 * Local checks resolve the path. `SEPZOK_PLUGIN_LOCK_VERIFY=1` also requires
 * the repository HEAD (or the plugin tree for a single checkout).
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve } from 'node:path'

export const PLUGIN_LOCK_FILE = 'sepzok-plugin-lock.json'
export const PLUGIN_TIERS = ['open', 'staging', 'commercial']
const COMMIT_RE = /^[0-9a-f]{40}$/

/**
 * @param {unknown} marker
 * @param {string} path
 * @returns {'open' | 'staging' | 'commercial' | null}
 */
export function markerTier(marker, path) {
  if (!marker || typeof marker !== 'object') return null
  if (marker.tier == null) return null
  if (typeof marker.tier !== 'string' || !PLUGIN_TIERS.includes(marker.tier)) {
    throw new Error(`${path} marker tier must be open, staging, or commercial`)
  }
  return marker.tier
}

/**
 * @param {string} lockPath
 * @returns {{ path: string, repos: { tier: string, path: string, commit: string | null }[] }}
 */
export function readPluginLock(lockPath) {
  let doc
  try {
    doc = JSON.parse(readFileSync(lockPath, 'utf8'))
  } catch (err) {
    throw new Error(`${lockPath} is not valid JSON: ${err instanceof Error ? err.message : String(err)}`)
  }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    throw new Error(`${lockPath} must be a JSON object`)
  }
  if (doc.apiVersion !== '1') throw new Error(`${lockPath} apiVersion must be "1"`)
  if (!Array.isArray(doc.repos)) throw new Error(`${lockPath} repos must be an array`)
  const dir = dirname(lockPath)
  /** @type {{ tier: string, path: string, commit: string | null }[]} */
  const repos = []
  const seen = new Set()
  for (let i = 0; i < doc.repos.length; i += 1) {
    const row = doc.repos[i]
    const at = `${lockPath} repos[${i}]`
    if (!row || typeof row !== 'object' || Array.isArray(row)) {
      throw new Error(`${at} must be an object`)
    }
    if (typeof row.tier !== 'string' || !PLUGIN_TIERS.includes(row.tier)) {
      throw new Error(`${at}.tier must be open, staging, or commercial`)
    }
    if (typeof row.path !== 'string' || row.path.trim() === '') {
      throw new Error(`${at}.path must be a path`)
    }
    const abs = isAbsolute(row.path) ? row.path : resolve(dir, row.path)
    if (!existsSync(abs)) throw new Error(`${at} path does not exist: ${abs}`)
    if (seen.has(abs)) throw new Error(`${lockPath} lists ${abs} more than once`)
    seen.add(abs)
    let commit = null
    if (row.commit != null) {
      if (typeof row.commit !== 'string' || !COMMIT_RE.test(row.commit)) {
        throw new Error(`${at}.commit must be 40 lowercase hex characters`)
      }
      commit = row.commit
    }
    repos.push({ tier: row.tier, path: abs, commit })
  }
  return { path: lockPath, repos }
}

/**
 * The tier a discovered root enforces on its plugins.
 * The open checkout is the open tier and the assembly checkout is the commercial
 * tier. Every other root takes the tier recorded on it (marker or lock).
 * @param {{ role?: string, tier?: string }} row
 * @returns {'open' | 'staging' | 'commercial' | null}
 */
export function rootTier(row) {
  if (row.role === 'open') return 'open'
  if (row.role === 'assembly') return 'commercial'
  if (row.tier == null) return null
  if (!PLUGIN_TIERS.includes(row.tier)) {
    throw new Error(`${row.path ?? row.root} tier must be open, staging, or commercial`)
  }
  return row.tier
}

/**
 * @param {{ path?: string, root?: string, role?: string, tier?: string, plugins: Map<string, any> }[]} rows
 * @returns {string[]}
 */
export function distributionTierErrors(rows) {
  /** @type {string[]} */
  const errors = []
  for (const row of rows) {
    const path = row.path ?? row.root
    const tier = rootTier(row)
    if (tier == null) {
      errors.push(`${path} has no tier; set tier in sepzok-plugins.json or list the root in ${PLUGIN_LOCK_FILE}`)
      continue
    }
    for (const [id, plugin] of row.plugins) {
      if (plugin.distribution !== tier) {
        errors.push(
          `${id} distribution is ${JSON.stringify(plugin.distribution ?? null)}, root tier is ${tier} (${path})`,
        )
      }
    }
  }
  return errors
}

/**
 * Channel-build check: every lock carried by these roots has a commit, and that
 * commit is the repository's current HEAD.
 * @param {string[]} carrierPaths roots that may contain the lock file; lock targets are not carriers
 * @returns {string[]}
 */
export function pluginLockCommitErrors(carrierPaths) {
  /** @type {string[]} */
  const errors = []
  for (const carrier of carrierPaths) {
    const lockPath = join(carrier, PLUGIN_LOCK_FILE)
    if (!existsSync(lockPath)) continue
    const lock = readPluginLock(lockPath)
    for (const repo of lock.repos) {
      if (!repo.commit) {
        errors.push(`${lockPath} entry ${repo.path} has no commit`)
        continue
      }
      const opts = { cwd: repo.path, encoding: /** @type {const} */ ('utf8') }
      const prefix = spawnSync('git', ['rev-parse', '--show-prefix'], opts)
      const inWorkspace = prefix.status === 0 && prefix.stdout.trim() === 'sepzok-plugins/'
      // A commit cannot contain its own hash. Pin the plugin subtree instead.
      const ref = inWorkspace ? 'HEAD:sepzok-plugins' : 'HEAD'
      if (inWorkspace) {
        const changes = spawnSync('git', ['status', '--porcelain', '--untracked-files=all', '--', '.'], opts)
        if (changes.status !== 0 || changes.stdout.trim()) {
          errors.push('Plugin sources differ from the locked checkout')
          continue
        }
      }
      const run = spawnSync('git', ['rev-parse', ref], opts)
      if (run.status !== 0) {
        const detail = (run.stderr || run.stdout || '').trim()
        errors.push(`${repo.path} git rev-parse failed: ${detail}`)
        continue
      }
      const head = run.stdout.trim()
      if (head !== repo.commit) {
        errors.push(`${repo.path} HEAD ${head} does not match lock commit ${repo.commit}`)
      }
    }
  }
  return errors
}
