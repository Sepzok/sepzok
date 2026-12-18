import { editionFromFiles, lineageFromAnnex } from '../../../../src/lib/openApp/edition/digest.ts'
import {
  ancestorSet,
  findEdition,
  findMergeBase,
  loadPackageEditions,
  type EditionStoreIo,
} from '../../../../src/lib/openApp/edition/store.ts'
import type {
  AlignDecision,
  FeatureEdition,
  FeatureFiles,
  PackageEditionStore,
} from '../../../../src/lib/openApp/edition/types.ts'

export function peerEditionFromPack(input: {
  files: FeatureFiles
  packageVersion: string
  annex?: Record<string, unknown>
  at?: number
}): FeatureEdition {
  const lineage = lineageFromAnnex(input.annex)
  const built = editionFromFiles({
    files: input.files,
    packageVersion: input.packageVersion,
    parents: lineage.parents,
    at: input.at,
  })
  // Prefer wire digest only when it matches computed files (avoid lying tips).
  if (lineage.digest && lineage.digest === built.digest) {
    return { ...built, digest: lineage.digest, parents: lineage.parents ?? built.parents }
  }
  return built
}

/**
 * Decide how to apply a peer feature tip against local edition store.
 * `hasLocalApp` false → bootstrap (first install).
 */
export function decideAlign(input: {
  packageKey: string
  peerEdition: FeatureEdition
  hasLocalApp: boolean
  /** When local tip files differ from recorded tip (dirty workspace). */
  localDirtyDigest?: string | null
  io?: EditionStoreIo
}): AlignDecision {
  const io = input.io ?? {}
  const store = loadPackageEditions(input.packageKey, io)
  const peer = input.peerEdition

  if (!input.hasLocalApp || !store?.tipDigest) {
    return { kind: 'bootstrap', peerEdition: peer }
  }

  const isDirty = Boolean(
    input.localDirtyDigest &&
      input.localDirtyDigest !== store.tipDigest,
  )
  const localTip = isDirty
    ? (input.localDirtyDigest as string)
    : store.tipDigest

  if (localTip === peer.digest) {
    return { kind: 'noop', localTip, peerTip: peer.digest }
  }

  // Ensure peer edition is visible for ancestor walks
  const walkStore: PackageEditionStore = {
    ...store,
    editions: store.editions.some((e) => e.digest === peer.digest)
      ? store.editions
      : [...store.editions, peer],
  }

  const peerAnc = ancestorSet(walkStore, peer.digest)
  if (peerAnc.has(localTip) && !isDirty) {
    return { kind: 'fast_forward', localTip, peerEdition: peer }
  }

  const localAnc = ancestorSet(walkStore, localTip)
  // Dirty workspace: treat tip as synthetic leaf with parent = store tip
  if (isDirty) {
    localAnc.add(store.tipDigest)
    for (const d of ancestorSet(walkStore, store.tipDigest)) localAnc.add(d)
  }

  if (localAnc.has(peer.digest) && !isDirty) {
    return { kind: 'ahead', localTip, peerTip: peer.digest }
  }

  const baseDigest = findMergeBase(walkStore, store.tipDigest, peer.digest)
  return {
    kind: 'diverge',
    localTip,
    peerEdition: peer,
    baseDigest,
  }
}

/** Resolve base edition files for three-way (may be empty). */
export function resolveBaseEdition(
  store: PackageEditionStore | null,
  baseDigest: string | null,
): FeatureEdition | null {
  if (!baseDigest || !store) return null
  return findEdition(store, baseDigest) ?? null
}
