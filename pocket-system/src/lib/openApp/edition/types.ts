/**
 * Linked dual-author feature editions (git-like, not full Git).
 * Keyed by package_key. Short history for merge-base / tip.
 */

export const EDITION_HISTORY_LIMIT = 20

export type FeatureFiles = Record<string, string>

/** One feature snapshot (≈ commit). */
export type FeatureEdition = {
  digest: string
  /** 1 parent for linear save; 2 for merge confirm. */
  parents: string[]
  files: FeatureFiles
  packageVersion: string
  at: number
  /** Optional meta slice that affects runtime (name/entry not required for digest). */
  meta?: Record<string, unknown>
}

export type PackageEditionStore = {
  packageKey: string
  tipDigest: string
  editions: FeatureEdition[]
  /** Peer tip held while diverge is pending studio resolve. */
  pendingPeer?: {
    peerOrigin: string
    edition: FeatureEdition
    baseDigest: string | null
    at: number
  }
}

export type AlignKind = 'noop' | 'fast_forward' | 'ahead' | 'diverge' | 'bootstrap'

export type AlignDecision =
  | { kind: 'noop'; localTip: string; peerTip: string }
  | { kind: 'fast_forward'; localTip: string; peerEdition: FeatureEdition }
  | { kind: 'ahead'; localTip: string; peerTip: string }
  | {
      kind: 'diverge'
      localTip: string
      peerEdition: FeatureEdition
      baseDigest: string | null
    }
  | { kind: 'bootstrap'; peerEdition: FeatureEdition }

export type FileMergeStatus =
  | 'unchanged'
  | 'ours'
  | 'theirs'
  | 'same_change'
  | 'conflict'
  | 'added_ours'
  | 'added_theirs'
  | 'deleted_ours'
  | 'deleted_theirs'

export type FileMergeRow = {
  path: string
  status: FileMergeStatus
  base?: string
  ours?: string
  theirs?: string
}

/** Per-file resolution before confirm. */
export type FileResolveChoice =
  | { kind: 'ours' }
  | { kind: 'theirs' }
  | { kind: 'manual'; body: string }

export type PendingMergeView = {
  packageKey: string
  peerOrigin: string
  baseDigest: string | null
  ours: FeatureEdition
  theirs: FeatureEdition
  rows: FileMergeRow[]
  unresolvedConflicts: string[]
}
