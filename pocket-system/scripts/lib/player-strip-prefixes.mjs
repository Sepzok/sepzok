/**
 * Asset prefixes a packed player may drop from the template zip.
 * Shared by the plugin manifest check, the profile generator and the desktop pack writer.
 */

export const STRIP_ASSET_ROOT = 'assets/'
export const STRIP_ASSET_META_DIR = 'assets/player/'

export function assertStripAssetPrefix(prefix) {
  if (typeof prefix !== 'string') {
    throw new Error('裁切前缀必须是字符串')
  }
  if (!prefix.startsWith(STRIP_ASSET_ROOT)) {
    throw new Error(`裁切前缀必须以 ${STRIP_ASSET_ROOT} 开头: ${prefix}`)
  }
  if (!prefix.endsWith('/')) {
    throw new Error(`裁切前缀必须以 / 结尾: ${prefix}`)
  }
  if (prefix.includes('..')) {
    throw new Error(`裁切前缀不能包含 ..: ${prefix}`)
  }
  // Covers the meta dir itself and any prefix above it (such as `assets/`).
  if (prefix.startsWith(STRIP_ASSET_META_DIR) || STRIP_ASSET_META_DIR.startsWith(prefix)) {
    throw new Error(`裁切前缀不能覆盖模板元数据目录 ${STRIP_ASSET_META_DIR}: ${prefix}`)
  }
  return prefix
}

/** Missing or null means no strip. Anything else must be a list of valid prefixes. */
export function normalizeStripAssetPrefixes(value) {
  if (value == null) return []
  if (!Array.isArray(value)) throw new Error('stripAssetPrefixes 必须是字符串数组')
  const out = new Set()
  for (const prefix of value) out.add(assertStripAssetPrefix(prefix))
  return [...out].sort()
}

export function isStrippedAssetEntry(nameOnZip, prefixes) {
  return prefixes.some((prefix) => nameOnZip.startsWith(prefix))
}
