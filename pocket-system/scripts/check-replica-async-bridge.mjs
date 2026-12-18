#!/usr/bin/env node
/**
 * Guard: replica bridge wrappers are Promise-returning. Page code must await
 * (or return / void-with-catch) them; a floating or assigned-without-await call
 * silently drops errors / reads a Promise as data.
 *
 * Also rejects the retired sync entry points in page code.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { GUARD_ROOTS } from './lib/tracked-source.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const bridgePath = path.join(root, 'plugins/node-nearby/web/nativeBridge.ts')
const src = fs.readFileSync(bridgePath, 'utf8')

const asyncNames = [
  ...src.matchAll(/^export async function (\w+)/gm),
].map((m) => m[1])

const retired = [
  /\bresolveHostCapabilitySlotSync\b/,
  /\binvokeMineSlotRpcSync\b/,
  /\bresolveMineSlotSync\b/,
]

function walk(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === 'node_modules') continue
    const full = path.join(dir, ent.name)
    if (ent.isDirectory()) walk(full, out)
    else if (/\.(ts|tsx)$/.test(ent.name) && !/\.test\.tsx?$/.test(ent.name))
      out.push(full)
  }
  return out
}

const okBefore = /(?:await|void|return|function|import|=>|\.\.\.|async)$/

/** Type members look like calls (`fetchStatus(): Promise<…>`). A value call is not followed by `:`. */
function typeSignatureAt(lines, lineIndex, openParenIndex) {
  let depth = 0
  const last = Math.min(lines.length, lineIndex + 40)
  for (let li = lineIndex; li < last; li++) {
    const line = lines[li]
    const start = li === lineIndex ? openParenIndex : 0
    for (let ci = start; ci < line.length; ci++) {
      const ch = line[ci]
      if (ch === '(') depth += 1
      else if (ch === ')') {
        depth -= 1
        if (depth === 0) {
          let rest = line.slice(ci + 1)
          if (rest.trim() === '') rest = lines[li + 1] ?? ''
          return /^\s*:/.test(rest)
        }
      }
    }
  }
  return false
}

export function replicaProblems(rootDir = root, names = asyncNames) {
  const callRe = new RegExp(`(?<![\\w.])(?:${names.join('|')})\\(`, 'g')
  const nsCallRe = new RegExp(
    `\\b(?:nb|nativeBridge|bridge)\\.(?:${names.join('|')})\\(`,
    'g',
  )
  const bad = []
  const files = []
  for (const top of GUARD_ROOTS) {
    if (top.includes('.')) continue
    const dir = path.join(rootDir, top)
    if (fs.existsSync(dir)) files.push(...walk(dir))
  }
  for (const file of files) {
  if (file === bridgePath) continue
  const text = fs.readFileSync(file, 'utf8')
  const lines = text.split('\n')
  // A React state setter that shares a wrapper's name is not the bridge call.
  const shadowed = new Set(
    names.filter((n) =>
      new RegExp(`,\\s*${n}\\]\\s*=\\s*use`).test(text),
    ),
  )
  const rel = path.relative(rootDir, file)
  lines.forEach((line, i) => {
    if (/\b(import|from)\b/.test(line)) return
    const prev = (lines[i - 1] ?? '').trim()
    // `if (x) return` ends a statement; it does not continue onto this line.
    const prevContinues = !/^(?:if|else|for|while)\b/.test(prev)
    for (const m of line.matchAll(callRe)) {
      const name = m[0].slice(0, -1)
      if (shadowed.has(name)) continue
      if (typeSignatureAt(lines, i, m.index + m[0].length - 1)) continue
      const before = line.slice(0, m.index).trimEnd()
      if (before === '' && prevContinues && /(?:=>|await|return|\()$/.test(prev)) continue
      if (okBefore.test(before)) continue
      bad.push(`${rel}:${i + 1} un-awaited ${name}: ${line.trim()}`)
    }
    if (/nativeBridge/.test(text)) {
      for (const m of line.matchAll(nsCallRe)) {
        if (typeSignatureAt(lines, i, m.index + m[0].length - 1)) continue
        const before = line.slice(0, m.index).trimEnd()
        if (before === '' && prevContinues && /(?:=>|await|return|\()$/.test(prev)) continue
        if (okBefore.test(before)) continue
        bad.push(`${rel}:${i + 1} un-awaited ${m[0].slice(0, -1)}: ${line.trim()}`)
      }
    }
    for (const re of retired) {
      if (re.test(line)) bad.push(`${rel}:${i + 1} retired sync API: ${line.trim()}`)
    }
  })
  }
  return bad
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (asyncNames.length < 20) {
    console.error('check-replica-async-bridge: could not read async wrappers')
    process.exit(1)
  }
  const bad = replicaProblems()
  if (bad.length) {
    console.error('check-replica-async-bridge: FAIL\n' + bad.join('\n'))
    process.exit(1)
  }
  console.log(`check-replica-async-bridge: OK (${asyncNames.length} wrappers)`)
}
