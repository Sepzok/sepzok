/**
 * Catalog write helpers for build-asset-kits / p3d-studio pack.
 * Hosted kits may have catalog meta without a local webgl-shared body.
 */

/** Catalog row when a hosted source file is absent. */
export function hostedSkipLocalCatalogRow(moduleDef, prev, fileMeta) {
  if (prev && prev.id === moduleDef.id) {
    return { ...prev, builtin: false }
  }
  if (fileMeta?.sha256 && Number(fileMeta.bytes) > 0) {
    const row = {
      id: moduleDef.id,
      title: moduleDef.title,
      global: moduleDef.global,
      workspacePath: moduleDef.workspacePath,
      bytes: fileMeta.bytes,
      sha256: fileMeta.sha256,
      file: `modules/${moduleDef.id}.js`,
      tags: moduleDef.tags,
      builtin: false,
    }
    if (moduleDef.license) row.license = moduleDef.license
    if (moduleDef.sourceUrl) row.sourceUrl = moduleDef.sourceUrl
    if (moduleDef.attribution) row.attribution = moduleDef.attribution
    return row
  }
  return null
}

/**
 * modules/*.js names writeTree must not unlink.
 * Always keep files just written. On the cloud tree, also keep catalog
 * rows whose bodies were skipped (hosted / packed out-of-band).
 */
export function assetKitModuleKeepNames({
  catalogModules,
  includeCloudOnlyBodies,
  writtenNames,
  existingNames,
}) {
  const keep = new Set(writtenNames)
  if (!includeCloudOnlyBodies) return keep
  for (const m of catalogModules || []) {
    const name = String(m?.file || '').replace(/^modules\//, '')
    if (!name.endsWith('.js')) continue
    if (existingNames.has(name)) keep.add(name)
  }
  return keep
}

export const P3D_STUDIO_CATALOG_SEED = {
  id: 'p3d-studio',
  title: 'Sepzok 3D studio goldens',
  global: 'PocketWebGLP3dStudio',
  workspacePath: 'lib/p3dStudio.js',
  file: 'modules/p3d-studio.js',
  tags: ['3d', 'p3d', 'studio', 'cloud'],
  builtin: false,
}

/** Insert or refresh bytes/sha256 for a catalog module. */
export function upsertCatalogModule(cat, row) {
  const modules = Array.isArray(cat.modules) ? cat.modules : []
  const i = modules.findIndex((m) => m.id === row.id)
  if (i < 0) modules.push({ ...row })
  else {
    modules[i] = {
      ...modules[i],
      bytes: row.bytes,
      sha256: row.sha256,
    }
  }
  cat.modules = modules
  return cat
}
