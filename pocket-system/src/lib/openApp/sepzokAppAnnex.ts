/**
 * Product fields that must round-trip in OAP annex["sepzok.app"].
 * Linked / replica thin exporters (Android, Mac workspace, PackageStore) must
 * emit the same bag — not only top-level name/files/icon.
 *
 * Envelope-only (not in this bag): accept ← acceptShare/acceptScan,
 * actions ← quickActions. See toOpenApp / parse.
 */
export const SEPZOK_APP_ANNEX_PRODUCT_KEYS = [
  'description',
  'messages',
  'role',
  'presetId',
  'ports',
  'recordContractVersion',
  'recordDeclaration',
  'requestedCapabilities',
  'acceptKeyboard',
  'homeWidget',
  'preferredOrientation',
  'themeColor',
  'colorScheme',
  'iconCatalog',
  'category',
  'createPrompt',
  'appSpec',
] as const

export type SepzokAppAnnexProductKey = (typeof SEPZOK_APP_ANNEX_PRODUCT_KEYS)[number]

/** Core-tree exporters that write annex.sepzok.app.iconCatalog. */
export const LINKED_PACK_EXPORT_SOURCES = [
  'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioAppVersions.kt',
  'apps/macos-store/Sources/SepzokStoreReplica/WorkspaceAppCatalog.swift',
  'apps/macos-store/Sources/SepzokStoreReplica/PackageStore.swift',
] as const
