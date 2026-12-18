/**
 * Generated Gradle and Xcode files store a path relative to the main checkout.
 * A lane worktree is another directory of the same repo. Rewrite those paths
 * onto the main checkout when it sits next to the open repo, and keep reading
 * and writing the worktree that was actually passed in.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, realpathSync, statSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'

/** @type {{ top: string, main: string }[]} */
const checkouts = []
/** @type {string[]} */
const misses = []

function checkoutOf(abs) {
  const start = existsSync(abs) && statSync(abs).isFile() ? dirname(abs) : abs
  for (const row of checkouts) {
    if (start === row.top || start.startsWith(`${row.top}/`)) return row
  }
  for (const miss of misses) {
    if (start === miss || start.startsWith(`${miss}/`)) return null
  }
  try {
    const common = execFileSync(
      'git',
      ['-C', start, 'rev-parse', '--path-format=absolute', '--git-common-dir'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
    ).trim()
    const top = execFileSync(
      'git',
      ['-C', start, 'rev-parse', '--path-format=absolute', '--show-toplevel'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
    ).trim()
    const row = { top, main: dirname(common) }
    checkouts.push(row)
    return row
  } catch {
    misses.push(start)
    return null
  }
}

function existingReal(abs) {
  let cur = abs
  const suffix = []
  while (!existsSync(cur)) {
    const parent = dirname(cur)
    if (parent === cur) return abs
    suffix.unshift(basename(cur))
    cur = parent
  }
  try {
    const real = realpathSync(cur)
    return suffix.length ? join(real, ...suffix) : real
  } catch {
    return abs
  }
}

/**
 * Main checkout of this open tree when the path is a linked worktree.
 * @param {string} root
 */
export function canonicalCheckout(root) {
  const info = checkoutOf(root)
  if (!info) return root
  if (info.main !== root && existsSync(join(info.main, 'apps/ios-shell'))) return info.main
  return root
}

/**
 * Same file under the main checkout when `abs` is in a linked worktree and that
 * main checkout is the sibling of the canonical open checkout.
 * @param {string} abs
 * @param {string} canonOpen
 */
export function stableCheckoutPath(abs, canonOpen) {
  const real = existingReal(abs)
  const info = checkoutOf(real)
  if (!info || info.main === info.top) return abs
  const sibling = join(dirname(canonOpen), basename(info.main))
  if (sibling !== info.main || !existsSync(info.main)) return abs
  const prefix = `${info.top}/`
  if (real === info.top) return info.main
  if (real.startsWith(prefix)) return join(info.main, real.slice(prefix.length))
  return abs
}
