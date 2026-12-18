import type {
  FeatureEdition,
  FeatureFiles,
  FileMergeRow,
  FileMergeStatus,
  FileResolveChoice,
  PendingMergeView,
} from '../../../../src/lib/openApp/edition/types.ts'
import { normalizeFeatureFiles } from '../../../../src/lib/openApp/edition/digest.ts'

function allPaths(...bags: FeatureFiles[]): string[] {
  const s = new Set<string>()
  for (const b of bags) {
    for (const p of Object.keys(b)) s.add(p)
  }
  return [...s].sort()
}

export function classifyFile(
  path: string,
  base: FeatureFiles,
  ours: FeatureFiles,
  theirs: FeatureFiles,
): FileMergeRow {
  const b = Object.prototype.hasOwnProperty.call(base, path)
    ? base[path]
    : undefined
  const o = Object.prototype.hasOwnProperty.call(ours, path)
    ? ours[path]
    : undefined
  const t = Object.prototype.hasOwnProperty.call(theirs, path)
    ? theirs[path]
    : undefined

  let status: FileMergeStatus
  if (o === t) {
    status = o === b ? 'unchanged' : 'same_change'
  } else if (b === undefined) {
    if (o !== undefined && t === undefined) status = 'added_ours'
    else if (t !== undefined && o === undefined) status = 'added_theirs'
    else status = 'conflict'
  } else if (o === undefined && t === b) {
    status = 'deleted_ours'
  } else if (t === undefined && o === b) {
    status = 'deleted_theirs'
  } else if (o === b && t !== b) {
    status = 'theirs'
  } else if (t === b && o !== b) {
    status = 'ours'
  } else {
    status = 'conflict'
  }

  return {
    path,
    status,
    ...(b !== undefined ? { base: b } : {}),
    ...(o !== undefined ? { ours: o } : {}),
    ...(t !== undefined ? { theirs: t } : {}),
  }
}

export function buildThreeWayRows(
  base: FeatureEdition | null,
  ours: FeatureEdition,
  theirs: FeatureEdition,
): FileMergeRow[] {
  const b = normalizeFeatureFiles(base?.files ?? {})
  const o = normalizeFeatureFiles(ours.files)
  const t = normalizeFeatureFiles(theirs.files)
  return allPaths(b, o, t).map((p) => classifyFile(p, b, o, t))
}

export function unresolvedConflictPaths(rows: FileMergeRow[]): string[] {
  return rows.filter((r) => r.status === 'conflict').map((r) => r.path)
}

export function buildPendingMergeView(input: {
  packageKey: string
  peerOrigin: string
  base: FeatureEdition | null
  ours: FeatureEdition
  theirs: FeatureEdition
}): PendingMergeView {
  const rows = buildThreeWayRows(input.base, input.ours, input.theirs)
  return {
    packageKey: input.packageKey,
    peerOrigin: input.peerOrigin,
    baseDigest: input.base?.digest ?? null,
    ours: input.ours,
    theirs: input.theirs,
    rows,
    unresolvedConflicts: unresolvedConflictPaths(rows),
  }
}

/**
 * Auto-merge non-conflict rows; conflicts need an explicit choice.
 * Returns null if any conflict lacks a choice.
 */
export function materializeMergedFiles(
  rows: FileMergeRow[],
  choices: Record<string, FileResolveChoice>,
): FeatureFiles | null {
  const out: FeatureFiles = {}
  for (const row of rows) {
    if (row.status === 'unchanged' || row.status === 'same_change') {
      if (row.ours !== undefined) out[row.path] = row.ours
      continue
    }
    if (row.status === 'ours' || row.status === 'added_ours') {
      if (row.ours !== undefined) out[row.path] = row.ours
      continue
    }
    if (row.status === 'theirs' || row.status === 'added_theirs') {
      if (row.theirs !== undefined) out[row.path] = row.theirs
      continue
    }
    if (row.status === 'deleted_ours' || row.status === 'deleted_theirs') {
      // Prefer deletion when one side deleted and the other kept base
      continue
    }
    if (row.status === 'conflict') {
      const c = choices[row.path]
      if (!c) return null
      if (c.kind === 'ours') {
        if (row.ours !== undefined) out[row.path] = row.ours
      } else if (c.kind === 'theirs') {
        if (row.theirs !== undefined) out[row.path] = row.theirs
      } else {
        out[row.path] = c.body
      }
    }
  }
  return out
}

/** Whole-tree pick. */
export function pickSideFiles(
  side: 'ours' | 'theirs',
  ours: FeatureEdition,
  theirs: FeatureEdition,
): FeatureFiles {
  return normalizeFeatureFiles(side === 'ours' ? ours.files : theirs.files)
}
