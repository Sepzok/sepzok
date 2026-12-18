/**
 * Open-tree count of leftover tier predicates. The baseline only moves down.
 * Commercial plugin trees are not in this count.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const TIER_CALL = /\b(isStoreBuild|isGeekBuild|isDevBuild|isPlayerDistribution|domesticEdition)\(/g

function walkTs(dir, out) {
  let names = []
  try {
    names = readdirSync(dir)
  } catch {
    return
  }
  for (const name of names) {
    if (name === 'node_modules' || name === 'dist') continue
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walkTs(path, out)
    else if (name.endsWith('.ts') || name.endsWith('.tsx')) out.push(path)
  }
}

export function tierCallCount(openRoot) {
  /** @type {string[]} */
  const files = []
  walkTs(join(openRoot, 'src'), files)
  walkTs(join(openRoot, 'plugins'), files)
  let calls = 0
  const callers = new Set()
  for (const file of files) {
    const rel = relative(openRoot, file)
    if (rel === 'src/lib/distribution/mode.ts') continue
    if (/\.test\.tsx?$/.test(rel)) continue
    const found = [...readFileSync(file, 'utf8').matchAll(TIER_CALL)]
    if (!found.length) continue
    calls += found.length
    callers.add(rel)
  }
  return { files: callers.size, calls }
}

export function modeCallErrors(openRoot) {
  const path = join(openRoot, 'docs/plugin-contract/mode-call-count.json')
  const actual = tierCallCount(openRoot)
  let recorded
  try {
    recorded = JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return [`missing ${path}`]
  }
  if (typeof recorded.files !== 'number' || typeof recorded.calls !== 'number') {
    return [`${path} needs numeric files and calls`]
  }
  if (actual.calls > recorded.calls || actual.files > recorded.files) {
    return [`tier checks grew to ${actual.files} files / ${actual.calls} calls; query a capability instead`]
  }
  if (actual.calls !== recorded.calls || actual.files !== recorded.files) {
    return [
      `tier checks fell to ${actual.files} files / ${actual.calls} calls; lower ${path}`,
    ]
  }
  return []
}
