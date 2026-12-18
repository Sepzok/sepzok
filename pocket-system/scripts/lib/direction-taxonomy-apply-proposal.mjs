/**
 * Merge direction-expand proposals into TREES fragment helpers.
 * Proposals live in the agent store; this only validates shape.
 */

/** @param {unknown} raw */
export function normalizeProposal(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('proposal must be object')
  const row = /** @type {Record<string, unknown>} */ (raw)
  const path = Array.isArray(row.path) ? row.path.map((x) => String(x).trim()).filter(Boolean) : []
  if (path.length < 1) throw new Error('path required')
  const childrenIn = Array.isArray(row.children) ? row.children : []
  const children = []
  const seen = new Set()
  for (const item of childrenIn) {
    if (typeof item === 'string') {
      const labelZh = item.trim()
      if (!labelZh || labelZh.length > 6) continue
      if (/[，。！？、]/.test(labelZh)) continue
      if (seen.has(labelZh)) continue
      seen.add(labelZh)
      children.push({ labelZh, add: true, note: '' })
      continue
    }
    if (!item || typeof item !== 'object') continue
    const it = /** @type {{ labelZh?: unknown, add?: unknown, keep?: unknown, note?: unknown }} */ (item)
    const labelZh = String(it.labelZh || '').trim()
    const isAdd = it.add === true
    // Final list rows: keep!==false, or add:true (rename/replace rows sometimes set keep:false)
    if (it.keep === false && !isAdd) continue
    if (!labelZh || labelZh.length > 6) continue
    if (/[，。！？、]/.test(labelZh)) continue
    if (seen.has(labelZh)) continue
    seen.add(labelZh)
    children.push({
      labelZh,
      add: isAdd,
      note: String(it.note || ''),
    })
  }
  const removed = Array.isArray(row.removed)
    ? row.removed
        .map((x) => {
          if (typeof x === 'string') return x.trim()
          if (x && typeof x === 'object' && 'labelZh' in x) {
            return String(/** @type {{ labelZh?: unknown }} */ (x).labelZh || '').trim()
          }
          return ''
        })
        .filter(Boolean)
    : []
  return {
    path,
    action: String(row.action || 'expand'),
    children,
    removed,
    rationale: String(row.rationale || ''),
  }
}

/**
 * Infer oldKey→newKey from child notes like 自「城市简」 / 承接原「出行特产」.
 * @param {{ labelZh: string, note?: string }[]} children
 * @param {string[]} removed
 * @returns {Record<string, string>} old → new
 */
export function inferRenameMap(children, removed) {
  /** @type {Record<string, string>} */
  const map = {}
  const removedSet = new Set(removed)
  for (const c of children) {
    const note = String(c.note || '')
    const m =
      note.match(/自「([^」]+)」/) ||
      note.match(/承接原「([^」]+)」/) ||
      note.match(/自\s*([^\s，。；收]+)\s*收束/)
    if (!m) continue
    const old = m[1].trim()
    if (removedSet.has(old) || old.length <= 8) {
      map[old] = c.labelZh
    }
  }
  return map
}

/**
 * @param {unknown} val
 * @returns {Record<string, unknown>}
 */
function asBranch(val) {
  if (Array.isArray(val)) return { 细目: val }
  if (val && typeof val === 'object') return /** @type {Record<string, unknown>} */ (val)
  return {}
}

/**
 * Apply proposal onto a branch object at path under tree root keys.
 * Preserves subtrees across renames when notes/removed pair old→new.
 * @param {Record<string, unknown>} trees { app, game }
 * @param {{ path: string[], children: { labelZh: string, note?: string }[], removed: string[] }} proposal
 * @param {{ renameMap?: Record<string, string>, liftFromRemoved?: string[] }} [opts]
 */
export function applyProposalToTrees(trees, proposal, opts = {}) {
  const [rootLabel, ...rest] = proposal.path
  const treeKey = rootLabel === '游戏' ? 'game' : rootLabel === '应用' ? 'app' : null
  if (!treeKey) throw new Error(`unknown root ${rootLabel}`)
  /** @type {Record<string, unknown>} */
  let cursor = /** @type {Record<string, unknown>} */ (trees[treeKey])
  for (let i = 0; i < rest.length; i++) {
    const key = rest[i]
    const next = cursor[key]
    if (!next || typeof next !== 'object' || Array.isArray(next)) {
      throw new Error(`missing branch ${proposal.path.slice(0, i + 2).join('/')}`)
    }
    cursor = /** @type {Record<string, unknown>} */ (next)
  }

  const removed = new Set(proposal.removed)
  const orderedLabels = proposal.children.map((c) => c.labelZh).filter((l) => !removed.has(l))
  const renameMap = { ...inferRenameMap(proposal.children, proposal.removed), ...(opts.renameMap || {}) }
  /** @type {Record<string, string>} */
  const reverseRename = {}
  for (const [oldK, newK] of Object.entries(renameMap)) reverseRename[newK] = oldK

  const values = Object.values(cursor)
  const allArrays = values.length > 0 && values.every((v) => Array.isArray(v))

  /** @param {string} label */
  function resolveSource(label) {
    if (Object.prototype.hasOwnProperty.call(cursor, label)) return cursor[label]
    const oldK = reverseRename[label]
    if (oldK && Object.prototype.hasOwnProperty.call(cursor, oldK)) return cursor[oldK]
    return undefined
  }

  // Lift keys out of a removed mid-node (e.g. 生存 → 资源/基地)
  const liftParents = opts.liftFromRemoved || []
  /** @type {Record<string, unknown>} */
  const lifted = {}
  for (const parentKey of liftParents) {
    const block = cursor[parentKey]
    if (block && typeof block === 'object' && !Array.isArray(block)) {
      Object.assign(lifted, /** @type {Record<string, unknown>} */ (block))
    }
  }

  if (rest.length === 0) {
    /** @type {Record<string, unknown>} */
    const next = {}
    for (const label of orderedLabels) {
      const src = resolveSource(label)
      next[label] = src !== undefined ? asBranch(src) : {}
    }
    trees[treeKey] = next
    return
  }

  /** @type {Record<string, unknown>} */
  const next = {}
  for (const label of orderedLabels) {
    if (Object.prototype.hasOwnProperty.call(lifted, label)) {
      next[label] = asBranch(lifted[label])
      continue
    }
    const src = resolveSource(label)
    if (src !== undefined) {
      next[label] = allArrays && Array.isArray(src) ? src : asBranch(src)
    } else if (allArrays) {
      next[label] = []
    } else {
      next[label] = {}
    }
  }
  for (const key of Object.keys(cursor)) delete cursor[key]
  Object.assign(cursor, next)
}

/**
 * Replace L4 leaf array when proposal path points at an L3 whose value is string[].
 * @param {Record<string, unknown>} trees
 * @param {{ path: string[], children: { labelZh: string }[], removed: string[] }} proposal
 */
export function applyLeafParentProposal(trees, proposal) {
  const [rootLabel, ...rest] = proposal.path
  if (rest.length < 1) throw new Error('leaf parent needs path under L0')
  const treeKey = rootLabel === '游戏' ? 'game' : 'app'
  /** @type {Record<string, unknown>} */
  let parent = /** @type {Record<string, unknown>} */ (trees[treeKey])
  const leafKey = rest[rest.length - 1]
  const mid = rest.slice(0, -1)
  for (const key of mid) {
    const next = parent[key]
    if (!next || typeof next !== 'object' || Array.isArray(next)) {
      throw new Error(`missing branch ${proposal.path.join('/')}`)
    }
    parent = /** @type {Record<string, unknown>} */ (next)
  }
  const existing = parent[leafKey]
  const emptyObj =
    existing && typeof existing === 'object' && !Array.isArray(existing) && Object.keys(existing).length === 0
  if (!Array.isArray(existing) && !emptyObj && existing !== undefined) {
    throw new Error(`not a leaf parent: ${proposal.path.join('/')}`)
  }
  const removed = new Set(proposal.removed)
  const labels = proposal.children.map((c) => c.labelZh).filter((l) => !removed.has(l))
  parent[leafKey] = labels
}
