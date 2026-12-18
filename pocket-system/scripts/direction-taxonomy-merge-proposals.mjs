#!/usr/bin/env node
/**
 * Apply collected direction-expand proposals onto a JSON snapshot of TREES,
 * or print a merge report. Does not rewrite gen-direction-taxonomy.mjs by itself
 * when --report-only.
 *
 * Usage:
 *   node scripts/direction-taxonomy-merge-proposals.mjs --report
 *   node scripts/direction-taxonomy-merge-proposals.mjs --apply-snapshot
 */
import { readdirSync, readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  normalizeProposal,
  applyProposalToTrees,
  applyLeafParentProposal,
} from './lib/direction-taxonomy-apply-proposal.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const storeDefault =
  resolve(
    process.env.HOME,
    'Library/Application Support/Cursor/AgentStores/cursor_agent_stores/13a53f76-c356-49e5-8a52-f149cb04ecd9/files/direction-expand',
  )
const store = process.env.DIRECTION_EXPAND_STORE || storeDefault
const proposalsDir = resolve(store, 'proposals')

function loadProposals() {
  if (!existsSync(proposalsDir)) return []
  return readdirSync(proposalsDir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      const raw = JSON.parse(readFileSync(resolve(proposalsDir, f), 'utf8'))
      return { file: f, proposal: normalizeProposal(raw) }
    })
    .sort((a, b) => a.proposal.path.length - b.proposal.path.length)
}

const reportOnly = process.argv.includes('--report')
const applySnapshot = process.argv.includes('--apply-snapshot')

const rows = loadProposals()
if (!rows.length) {
  console.log('no proposals in', proposalsDir)
  process.exit(0)
}

for (const row of rows) {
  const labels = row.proposal.children.map((c) => c.labelZh).join('、')
  console.log(
    `${row.proposal.path.join('/')} · ${row.proposal.action} · +${row.proposal.children.length} · -${row.proposal.removed.length} · ${row.proposal.rationale}`,
  )
  console.log(`  → ${labels}`)
}

if (reportOnly || !applySnapshot) {
  process.exit(0)
}

// Snapshot apply needs a trees JSON — L2 snapshot is trees-merged.json
const snapPath = existsSync(resolve(store, 'trees-merged.json'))
  ? resolve(store, 'trees-merged.json')
  : resolve(store, 'trees-snapshot.json')
if (!existsSync(snapPath)) {
  console.error('missing trees-merged.json / trees-snapshot.json — export TREES first')
  process.exit(1)
}
const trees = JSON.parse(readFileSync(snapPath, 'utf8'))
let fail = 0
let applied = 0
let skipped = 0
for (const row of rows) {
  const p = row.proposal
  // L3 wave: only rewrite direct children of path-length-4 nodes
  if (p.path.length < 4) {
    skipped += 1
    continue
  }
  try {
    const [root, ...rest] = p.path
    const treeKey = root === '游戏' ? 'game' : 'app'
    let cur = trees[treeKey]
    const mid = rest.slice(0, -1)
    const last = rest[rest.length - 1]
    for (const k of mid) cur = cur[k]
    const at = cur?.[last]
    const emptyObj = at && typeof at === 'object' && !Array.isArray(at) && Object.keys(at).length === 0
    if (Array.isArray(at) || emptyObj || at === undefined) {
      applyLeafParentProposal(trees, p)
    } else {
      applyProposalToTrees(trees, p)
    }
    applied += 1
  } catch (err) {
    fail += 1
    console.error('FAIL', p.path.join('/'), err.message)
  }
}
console.log(`applied=${applied} skipped_shallower=${skipped} fail=${fail}`)
mkdirSync(store, { recursive: true })
writeFileSync(resolve(store, 'trees-merged.json'), JSON.stringify(trees, null, 2))
console.log('wrote', resolve(store, 'trees-merged.json'))
