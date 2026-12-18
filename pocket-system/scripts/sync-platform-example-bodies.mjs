/**
 * Sync catalog.ts `body` fields from sibling platform-examples/*.js
 * Usage: node scripts/sync-platform-example-bodies.mjs [id ...]
 * With no ids: sync every catalog entry that has a sibling .js file.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dir = path.join(root, 'src/lib/agent/platform-examples')
const catalogPath = path.join(dir, 'catalog.ts')

const onlyIds = new Set(process.argv.slice(2))

let src = fs.readFileSync(catalogPath, 'utf8')
const start = src.indexOf('const EXAMPLES: PlatformExample[] = [')
const end = src.indexOf('\n]', start)
if (start < 0 || end < 0) throw new Error('EXAMPLES array not found')

const head = src.slice(0, start)
const tail = src.slice(end) // from \n]
const arrText = src.slice(start, end + 2)

// Parse top-level objects by brace depth (strings ignored via simple scanner)
function splitEntries(text) {
  const inner = text.slice(text.indexOf('[') + 1, text.lastIndexOf(']'))
  const entries = []
  let depth = 0
  let startI = -1
  let inStr = null
  let esc = false
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i]
    if (inStr) {
      if (esc) {
        esc = false
        continue
      }
      if (ch === '\\') {
        esc = true
        continue
      }
      if (ch === inStr) inStr = null
      continue
    }
    if (ch === '"' || ch === '`' || ch === "'") {
      inStr = ch
      continue
    }
    if (ch === '{') {
      if (depth === 0) startI = i
      depth++
    } else if (ch === '}') {
      depth--
      if (depth === 0 && startI >= 0) {
        entries.push(inner.slice(startI, i + 1))
        startI = -1
      }
    }
  }
  return entries
}

function getField(entry, key) {
  const m = entry.match(new RegExp(`\\b${key}:\\s*"([^"]+)"`))
  return m ? m[1] : null
}

function hasHeavy(entry) {
  return /\bheavy:\s*true\b/.test(entry)
}

const entries = splitEntries(arrText)
const next = []
let synced = 0

for (const entry of entries) {
  const id = getField(entry, 'id')
  const filename = getField(entry, 'filename')
  if (!id || !filename) {
    next.push(entry)
    continue
  }
  if (onlyIds.size && !onlyIds.has(id)) {
    next.push(entry)
    continue
  }
  const diskPath = path.join(dir, filename)
  if (!fs.existsSync(diskPath)) {
    next.push(entry)
    continue
  }
  const body = fs.readFileSync(diskPath, 'utf8')
  const title = getField(entry, 'title') || id
  const description = getField(entry, 'description') || ''
  const heavy = hasHeavy(entry)
  const rebuilt = `  {
    id: ${JSON.stringify(id)},
    filename: ${JSON.stringify(filename)},
    title: ${JSON.stringify(title)},
    description: ${JSON.stringify(description)},${heavy ? '\n    heavy: true,' : ''}
    body: ${JSON.stringify(body)},
  }`
  next.push(rebuilt)
  synced++
}

const rebuiltArr =
  'const EXAMPLES: PlatformExample[] = [\n' + next.join(',\n') + '\n]'
fs.writeFileSync(catalogPath, head + rebuiltArr + tail.slice(2))
console.log(`synced ${synced} example bodies`)
