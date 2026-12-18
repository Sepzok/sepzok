#!/usr/bin/env node
/**
 * Task-form copy guard (product + Agent teaching).
 * Bans 小模型 / 大模型 / small model / large model / On-device SLM as capability names.
 * Skips rewrite tables, leftover-id literals, and historical eng docs.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

const BANNED = [
  /小模型/,
  /大模型/,
  /\bsmall model\b/i,
  /\blarge model\b/i,
  /\bOn-device SLM\b/,
  /\bon-device SLM\b/,
]

/** Teaching / product surfaces only (plan Track A3). */
const SCAN_ROOTS = [
  'src/lib/i18n',
  'src/lib/agent/platform-examples',
  'src/lib/agent/prompts',
  'src/lib/agent/constraints/workflows',
  'src/lib/presets',
  'src/lib/officialTemplates',
  'src/lib/capability/packages',
  'docs/official-apps',
  'public/packages',
  'vendor/sepzok-samples',
]

const FILE_ALLOW = new Set([
  'src/lib/i18n/i18n.test.ts', // grantBanned regex lists 小模型
  'src/lib/agent/askRows.ts', // ban regex lists 大模型|小模型
])

function walk(dir, out = []) {
  let entries
  try {
    entries = readdirSync(dir)
  } catch {
    return out
  }
  for (const name of entries) {
    if (name === 'node_modules' || name === '.git') continue
    const abs = join(dir, name)
    let st
    try {
      st = statSync(abs)
    } catch {
      continue
    }
    if (st.isDirectory()) walk(abs, out)
    else out.push(abs)
  }
  return out
}

function lineAllowed(line) {
  if (/大模型\|小模型|小模型\|small model|grantBanned/.test(line)) return true
  if (/slm\.chat|sepzok-slm|window\.sepzok\.slm|SLM_TO_REPLY|LEGACY/.test(line)) return true
  return false
}

const hits = []
for (const sub of SCAN_ROOTS) {
  const base = join(root, sub)
  for (const abs of walk(base)) {
    if (!/\.(ts|tsx|js|mjs|md|json|css|html)$/.test(abs)) continue
    if (abs.includes('enBodies.generated') || abs.includes('builtin-pack.generated')) continue
    const rel = relative(root, abs)
    if (FILE_ALLOW.has(rel)) continue
    let text
    try {
      text = readFileSync(abs, 'utf8')
    } catch {
      continue
    }
    const lines = text.split('\n')
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      if (lineAllowed(line)) continue
      for (const re of BANNED) {
        if (re.test(line)) {
          hits.push(`${rel}:${i + 1}: ${line.trim().slice(0, 120)}`)
          break
        }
      }
    }
  }
}

if (hits.length) {
  console.error(
    'check-task-form-copy: banned size-model product copy:\n' +
      hits.slice(0, 50).join('\n'),
  )
  if (hits.length > 50) console.error(`… +${hits.length - 50} more`)
  process.exit(1)
}
console.log('check-task-form-copy: ok')
