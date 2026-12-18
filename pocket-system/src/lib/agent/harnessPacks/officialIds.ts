export const OFFICIAL_HARNESS_IDS = {
  coding: 'official.coding',
  app: 'official.app',
  standalone: 'official.standalone',
  suite: 'official.suite',
  skin: 'official.skin',
  scene: 'official.scene',
  play: 'official.play',
  p3d: 'official.p3d',
  draw: 'official.draw',
  voxel: 'official.voxel',
} as const

/** Read-only aliases. New writes use official.standalone / official.suite. */
export const LEGACY_STANDALONE_HARNESS_ID = 'official.minicpm'
export const LEGACY_SUITE_HARNESS_ID = 'official.minicpm2b'
/** Retired Page Studio pack. Canonicalize to official.app. */
export const LEGACY_PAGE_HARNESS_ID = 'official.page'

export function canonicalizeOfficialHarnessId(id: string): string {
  if (id === LEGACY_STANDALONE_HARNESS_ID) return OFFICIAL_HARNESS_IDS.standalone
  if (id === LEGACY_SUITE_HARNESS_ID) return OFFICIAL_HARNESS_IDS.suite
  if (id === LEGACY_PAGE_HARNESS_ID) return OFFICIAL_HARNESS_IDS.app
  return id
}
