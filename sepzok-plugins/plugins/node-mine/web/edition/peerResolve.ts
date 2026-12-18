import { hostStorageGet, hostStorageSet } from '../../../../src/lib/hostStorage.ts'
import { bumpPackagePatch, editionFromFiles } from '../../../../src/lib/openApp/edition/digest.ts'
import type { ResolveMergeResult } from '../../../../src/lib/mineBridge.ts'
import {
  clearPendingPeer,
  commitEdition,
  loadPackageEditions,
  setPendingPeer,
  tipEdition,
  type EditionStoreIo,
} from '../../../../src/lib/openApp/edition/store.ts'
import type {
  FeatureEdition,
  FeatureFiles,
  FileResolveChoice,
  PendingMergeView,
} from '../../../../src/lib/openApp/edition/types.ts'
import { resolveBaseEdition } from './align.ts'
import {
  buildPendingMergeView,
  materializeMergedFiles,
  pickSideFiles,
} from './threeWay.ts'

const PENDING_INDEX_KEY = 'sepzok.linkedEdition.pendingIndex.v1'

function indexGet(io: EditionStoreIo): string | null {
  return (io.get ?? hostStorageGet)(PENDING_INDEX_KEY)
}

function indexSet(io: EditionStoreIo, value: string): void {
  ;(io.set ?? hostStorageSet)(PENDING_INDEX_KEY, value)
}

export function readPendingIndex(io: EditionStoreIo = {}): string[] {
  const text = indexGet(io)
  if (!text) return []
  try {
    const arr = JSON.parse(text) as unknown
    return Array.isArray(arr)
      ? arr.filter((x): x is string => typeof x === 'string' && x.trim() !== '')
      : []
  } catch {
    return []
  }
}

function writePendingIndex(keys: string[], io: EditionStoreIo = {}): void {
  const uniq = [...new Set(keys.map((k) => k.trim()).filter(Boolean))]
  indexSet(io, JSON.stringify(uniq))
}

export function markPendingInIndex(
  packageKey: string,
  io: EditionStoreIo = {},
): void {
  const pk = packageKey.trim()
  if (!pk) return
  const cur = readPendingIndex(io)
  if (!cur.includes(pk)) writePendingIndex([...cur, pk], io)
}

export function clearPendingInIndex(
  packageKey: string,
  io: EditionStoreIo = {},
): void {
  const pk = packageKey.trim()
  writePendingIndex(
    readPendingIndex(io).filter((k) => k !== pk),
    io,
  )
}

export function holdPeerDiverge(input: {
  packageKey: string
  peerOrigin: string
  peerEdition: FeatureEdition
  baseDigest: string | null
  oursEdition?: FeatureEdition
  io?: EditionStoreIo
}): void {
  const io = input.io ?? {}
  const pk = input.packageKey.trim()
  if (input.oursEdition) {
    commitEdition(pk, input.oursEdition, io)
  }
  setPendingPeer(
    pk,
    {
      peerOrigin: input.peerOrigin,
      edition: input.peerEdition,
      baseDigest: input.baseDigest,
      at: Date.now(),
    },
    io,
  )
  markPendingInIndex(pk, io)
}

export function loadPendingMergeView(
  packageKey: string,
  oursFiles: FeatureFiles,
  oursPackageVersion: string,
  io: EditionStoreIo = {},
): PendingMergeView | null {
  const store = loadPackageEditions(packageKey, io)
  const pending = store?.pendingPeer
  if (!pending) return null
  const tip = tipEdition(store)
  const dirty = editionFromFiles({
    files: oursFiles,
    packageVersion: oursPackageVersion,
    parents: tip ? [tip.digest] : [],
  })
  const ours = tip && tip.digest === dirty.digest ? tip : dirty
  const base = resolveBaseEdition(store, pending.baseDigest)
  return buildPendingMergeView({
    packageKey,
    peerOrigin: pending.peerOrigin,
    base,
    ours,
    theirs: pending.edition,
  })
}

export function confirmMerge(input: {
  packageKey: string
  view: PendingMergeView
  mode: 'ours' | 'theirs' | 'mixed'
  choices?: Record<string, FileResolveChoice>
  io?: EditionStoreIo
}): ResolveMergeResult | { error: 'unresolved_conflicts' } {
  const io = input.io ?? {}
  let files: FeatureFiles
  if (input.mode === 'ours') {
    files = pickSideFiles('ours', input.view.ours, input.view.theirs)
  } else if (input.mode === 'theirs') {
    files = pickSideFiles('theirs', input.view.ours, input.view.theirs)
  } else {
    const merged = materializeMergedFiles(
      input.view.rows,
      input.choices ?? {},
    )
    if (!merged) return { error: 'unresolved_conflicts' }
    files = merged
  }

  const ver = bumpPackagePatch(
    [input.view.ours.packageVersion, input.view.theirs.packageVersion]
      .sort()
      .at(-1),
  )
  const edition = editionFromFiles({
    files,
    packageVersion: ver,
    parents: [input.view.ours.digest, input.view.theirs.digest],
  })
  commitEdition(input.packageKey, edition, io)
  clearPendingPeer(input.packageKey, io)
  clearPendingInIndex(input.packageKey, io)
  return { files, packageVersion: ver, edition }
}
