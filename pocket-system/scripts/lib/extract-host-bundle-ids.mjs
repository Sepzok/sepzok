const UNIT_IMPORT_RE =
  /^\s*import\s+\{\s*hostPlugin\s+as\s+\w+[^}]*\}\s+from\s+['"]([^'"]+)['"]/gm
const BUNDLED_RE =
  /^\s*export\s+const\s+BUNDLED_CHANNEL_PLUGINS(?:\s*:\s*[^=]+)?\s*=\s*(null|\[[\s\S]*?\])\s*$/m

/**
 * Extract unit ids and BUNDLED_CHANNEL_PLUGINS from a hostPlugins.*.ts source
 * without evaluating the plugin modules (avoids ESM circular TDZ).
 */
export function extractHostBundleIds(source, filePath = '<hostPlugins>') {
  const unitIds = []
  for (const m of source.matchAll(UNIT_IMPORT_RE)) {
    const id = m[1].match(/\/([^/]+)\.ts$/)?.[1]
    if (!id) {
      throw new Error(`Cannot derive unit id from import spec "${m[1]}" in ${filePath}`)
    }
    unitIds.push(id)
  }
  const bundledMatch = source.match(BUNDLED_RE)
  if (!bundledMatch) {
    throw new Error(`Missing BUNDLED_CHANNEL_PLUGINS export in ${filePath}`)
  }
  const bundledChannelPlugins = JSON.parse(bundledMatch[1])
  if (
    bundledChannelPlugins !== null &&
    (!Array.isArray(bundledChannelPlugins) ||
      !bundledChannelPlugins.every((item) => typeof item === 'string'))
  ) {
    throw new Error(`Invalid BUNDLED_CHANNEL_PLUGINS value in ${filePath}`)
  }
  return { unitIds, bundledChannelPlugins }
}

export function renderHostBundleIdsJs(source, filePath = '<hostPlugins>') {
  const { unitIds, bundledChannelPlugins } = extractHostBundleIds(source, filePath)
  return [
    `export const BUNDLED_UNIT_IDS = ${JSON.stringify(unitIds)}`,
    `export const BUNDLED_CHANNEL_PLUGINS = ${JSON.stringify(bundledChannelPlugins)}`,
    '',
  ].join('\n')
}
