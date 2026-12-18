import { hostStorageGet, hostStorageSet } from '../../hostStorage.ts'
import { EDITION_HISTORY_LIMIT, type FeatureEdition, type PackageEditionStore } from './types.ts'

const KEY_PREFIX = 'sepzok.linkedEdition.v1.'

export function editionStorageKey(packageKey: string): string {
  return `${KEY_PREFIX}${packageKey.trim()}`
}

export type EditionStoreIo = {
  get?: (key: string) => string | null
  set?: (key: string, value: string) => void
}

function ioGet(io: EditionStoreIo, key: string): string | null {
  return (io.get ?? hostStorageGet)(key)
}

function ioSet(io: EditionStoreIo, key: string, value: string): void {
  ;(io.set ?? hostStorageSet)(key, value)
}

export function loadPackageEditions(
  packageKey: string,
  io: EditionStoreIo = {},
): PackageEditionStore | null {
  const pk = packageKey.trim()
  if (!pk) return null
  const raw = ioGet(io, editionStorageKey(pk))
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as PackageEditionStore
    if (!parsed || parsed.packageKey !== pk || !Array.isArray(parsed.editions)) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

export function savePackageEditions(
  store: PackageEditionStore,
  io: EditionStoreIo = {},
): void {
  const pk = store.packageKey.trim()
  if (!pk) return
  const trimmed: PackageEditionStore = {
    ...store,
    packageKey: pk,
    editions: store.editions.slice(-EDITION_HISTORY_LIMIT),
  }
  ioSet(io, editionStorageKey(pk), JSON.stringify(trimmed))
}

export function findEdition(
  store: PackageEditionStore | null | undefined,
  digest: string,
): FeatureEdition | undefined {
  if (!store || !digest) return undefined
  return store.editions.find((e) => e.digest === digest)
}

export function tipEdition(
  store: PackageEditionStore | null | undefined,
): FeatureEdition | undefined {
  if (!store?.tipDigest) return undefined
  return findEdition(store, store.tipDigest)
}

/** Walk parents breadth-first; return digests including start. */
export function ancestorSet(
  store: PackageEditionStore | null | undefined,
  startDigest: string,
): Set<string> {
  const out = new Set<string>()
  if (!store || !startDigest) return out
  const byDigest = new Map(store.editions.map((e) => [e.digest, e]))
  const queue = [startDigest]
  while (queue.length) {
    const d = queue.shift()!
    if (out.has(d)) continue
    out.add(d)
    const ed = byDigest.get(d)
    if (!ed) continue
    for (const p of ed.parents) {
      if (p && !out.has(p)) queue.push(p)
    }
  }
  return out
}

/**
 * Nearest common ancestor digest (first shared when walking peer parents,
 * falling back to any shared ancestor). null if none in short history.
 */
export function findMergeBase(
  store: PackageEditionStore | null | undefined,
  oursDigest: string,
  theirsDigest: string,
): string | null {
  if (!store) return null
  const oursAnc = ancestorSet(store, oursDigest)
  if (oursAnc.has(theirsDigest)) return theirsDigest
  const theirsAnc = ancestorSet(store, theirsDigest)
  if (theirsAnc.has(oursDigest)) return oursDigest
  // Prefer deepest shared: walk theirs parents in BFS order
  const byDigest = new Map(store.editions.map((e) => [e.digest, e]))
  const queue = [theirsDigest]
  const seen = new Set<string>()
  while (queue.length) {
    const d = queue.shift()!
    if (seen.has(d)) continue
    seen.add(d)
    if (d !== theirsDigest && oursAnc.has(d)) return d
    const ed = byDigest.get(d)
    if (!ed) continue
    for (const p of ed.parents) {
      if (p && !seen.has(p)) queue.push(p)
    }
  }
  for (const d of oursAnc) {
    if (theirsAnc.has(d) && d !== oursDigest && d !== theirsDigest) return d
  }
  return null
}

/** Append edition as new tip (linear parent = previous tip unless overridden). */
export function commitEdition(
  packageKey: string,
  edition: FeatureEdition,
  io: EditionStoreIo = {},
): PackageEditionStore {
  const pk = packageKey.trim()
  const prev = loadPackageEditions(pk, io)
  const editions = [...(prev?.editions ?? [])]
  if (!editions.some((e) => e.digest === edition.digest)) {
    editions.push(edition)
  }
  // Ensure parents' editions stay if already present; tip moves.
  const next: PackageEditionStore = {
    packageKey: pk,
    tipDigest: edition.digest,
    editions: editions.slice(-EDITION_HISTORY_LIMIT),
    pendingPeer: prev?.pendingPeer,
  }
  savePackageEditions(next, io)
  return next
}

export function setPendingPeer(
  packageKey: string,
  pending: PackageEditionStore['pendingPeer'],
  io: EditionStoreIo = {},
): PackageEditionStore {
  const pk = packageKey.trim()
  const prev = loadPackageEditions(pk, io) ?? {
    packageKey: pk,
    tipDigest: '',
    editions: [],
  }
  // Ensure peer edition is in the bag for merge-base walks
  const editions = [...prev.editions]
  if (pending && !editions.some((e) => e.digest === pending.edition.digest)) {
    editions.push(pending.edition)
  }
  const next: PackageEditionStore = {
    ...prev,
    editions: editions.slice(-EDITION_HISTORY_LIMIT),
    pendingPeer: pending,
  }
  savePackageEditions(next, io)
  return next
}

export function clearPendingPeer(
  packageKey: string,
  io: EditionStoreIo = {},
): void {
  const prev = loadPackageEditions(packageKey, io)
  if (!prev?.pendingPeer) return
  savePackageEditions({ ...prev, pendingPeer: undefined }, io)
}
