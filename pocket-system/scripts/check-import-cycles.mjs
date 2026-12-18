#!/usr/bin/env node
// Import-cycle ratchet over git-tracked src/**/*.{ts,tsx} (tests excluded, type-only
// imports ignored). Counts files that sit in a cycle and the number of cycles;
// both may only go down. Baselines: scripts/guard-baselines.json.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runRatchet } from './lib/ratchet.mjs'
import { trackedSourceFiles } from './lib/tracked-source.mjs'

const ROOT = join(fileURLToPath(import.meta.url), '..', '..')
const EXT = ['', '.ts', '.tsx', '/index.ts', '/index.tsx']

export function sourceFiles(root = ROOT) {
  return trackedSourceFiles(root, ['.ts', '.tsx']).filter((f) => f && !/\.(test|d)\.tsx?$/.test(f))
}

function resolveSpec(root, from, spec) {
  if (!spec.startsWith('.')) return null
  const base = normalize(join(dirname(from), spec))
  for (const ext of EXT) {
    const cand = base + ext
    if (existsSync(join(root, cand)) && /\.tsx?$/.test(cand)) return cand
  }
  return null
}

const IMPORT_RE = /(?:^|\n)\s*(import|export)\s+(type\s+)?(?:[^'";]*?\sfrom\s+)?['"]([^'"]+)['"]/g

export function buildGraph(root = ROOT) {
  const files = sourceFiles(root)
  const known = new Set(files)
  const graph = new Map()
  for (const f of files) {
    const text = readFileSync(join(root, f), 'utf8')
    const deps = new Set()
    for (const m of text.matchAll(IMPORT_RE)) {
      if (m[2]) continue
      const target = resolveSpec(root, f, m[3])
      if (target && known.has(target) && target !== f) deps.add(target)
    }
    graph.set(f, [...deps])
  }
  return graph
}

export function cyclicComponents(graph) {
  let index = 0
  const stack = []
  const on = new Set()
  const idx = new Map()
  const low = new Map()
  const result = []
  const visit = (root) => {
    const work = [[root, 0]]
    idx.set(root, index)
    low.set(root, index++)
    stack.push(root)
    on.add(root)
    while (work.length) {
      const frame = work[work.length - 1]
      const [v, i] = frame
      const deps = graph.get(v) ?? []
      if (i < deps.length) {
        frame[1]++
        const w = deps[i]
        if (!idx.has(w)) {
          idx.set(w, index)
          low.set(w, index++)
          stack.push(w)
          on.add(w)
          work.push([w, 0])
        } else if (on.has(w)) {
          low.set(v, Math.min(low.get(v), idx.get(w)))
        }
      } else {
        work.pop()
        if (work.length) {
          const parent = work[work.length - 1][0]
          low.set(parent, Math.min(low.get(parent), low.get(v)))
        }
        if (low.get(v) === idx.get(v)) {
          const comp = []
          let w
          do {
            w = stack.pop()
            on.delete(w)
            comp.push(w)
          } while (w !== v)
          if (comp.length > 1) result.push(comp)
        }
      }
    }
  }
  for (const v of graph.keys()) if (!idx.has(v)) visit(v)
  return result
}

export function cycleCounts(root = ROOT) {
  const comps = cyclicComponents(buildGraph(root))
  return {
    cyclicComponents: comps.length,
    filesInCycles: comps.reduce((n, c) => n + c.length, 0),
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--list')) {
    for (const c of cyclicComponents(buildGraph(ROOT))) console.log(`${c.length}\t${c.slice(0, 6).join(', ')}`)
    process.exit(0)
  }
  process.exit(runRatchet('check-import-cycles', cycleCounts()))
}
