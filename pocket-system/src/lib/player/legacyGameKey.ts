/**
 * Frozen package-key prefix for play-module light apps already saved on devices.
 * Deleting this string drops recognition of those saved apps.
 */
export const LEGACY_GAME_PACKAGE_PREFIX = 'pocket-play.game:'

export function isLegacyGamePackage(
  app: { packageKey?: string | null } | null | undefined,
): boolean {
  return Boolean(app?.packageKey?.startsWith(LEGACY_GAME_PACKAGE_PREFIX))
}
