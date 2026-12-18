export {
  contentDigest,
  normalizeFeatureFiles,
  editionFromFiles,
  bumpPackagePatch,
  lineageFromAnnex,
} from './digest.ts'
export {
  loadPackageEditions,
  savePackageEditions,
  commitEdition,
  tipEdition,
  findEdition,
  ancestorSet,
  findMergeBase,
  setPendingPeer,
  clearPendingPeer,
  editionStorageKey,
  type EditionStoreIo,
} from './store.ts'
export { recordLocalFeatureEdition } from './resolve.ts'
export type {
  FeatureEdition,
  FeatureFiles,
  PackageEditionStore,
  AlignKind,
  AlignDecision,
  FileMergeStatus,
  FileMergeRow,
  FileResolveChoice,
  PendingMergeView,
} from './types.ts'
export { EDITION_HISTORY_LIMIT } from './types.ts'
