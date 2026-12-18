import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { resolveAssemblyRoot } from '../../packages/plugin-tools/assembly-root.mjs'
import {
  P3D_STUDIO_CATALOG_SEED,
  assetKitModuleKeepNames,
  hostedSkipLocalCatalogRow,
  upsertCatalogModule,
} from './asset-kit-write-tree.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
const assembly = resolveAssemblyRoot()
const assemblySkip = assembly
  ? false
  : 'Set SEPZOK_ASSEMBLY_ROOT to the assembly checkout (build-asset-kits lives in private scripts).'
const kitsPath = assembly ? join(assembly, 'private/scripts/build-asset-kits.mjs') : ''

describe('asset-kit-write-tree', () => {
  it('keeps an existing hosted body listed in the catalog on the cloud tree', () => {
    const keep = assetKitModuleKeepNames({
      catalogModules: [
        { id: 'sfx-core', file: 'modules/sfx-core.js', builtin: true },
        { id: 'p3d-studio', file: 'modules/p3d-studio.js', builtin: false },
      ],
      includeCloudOnlyBodies: true,
      writtenNames: new Set(['sfx-core.js']),
      existingNames: new Set(['sfx-core.js', 'p3d-studio.js', 'orphan.js']),
    })
    assert.equal(keep.has('sfx-core.js'), true)
    assert.equal(keep.has('p3d-studio.js'), true)
    assert.equal(keep.has('orphan.js'), false)
  })

  it('does not keep cloud-only leftovers on the public (APK) tree', () => {
    const keep = assetKitModuleKeepNames({
      catalogModules: [
        { id: 'p3d-studio', file: 'modules/p3d-studio.js', builtin: false },
      ],
      includeCloudOnlyBodies: false,
      writtenNames: new Set(['sfx-core.js']),
      existingNames: new Set(['sfx-core.js', 'p3d-studio.js']),
    })
    assert.equal(keep.has('sfx-core.js'), true)
    assert.equal(keep.has('p3d-studio.js'), false)
  })

  it('rebuilds a hosted catalog row from meta when the previous catalog dropped it', () => {
    const row = hostedSkipLocalCatalogRow(
      {
        id: 'p3d-studio',
        title: 'Sepzok 3D studio goldens',
        global: 'PocketWebGLP3dStudio',
        workspacePath: 'lib/p3dStudio.js',
        tags: ['3d', 'p3d', 'studio', 'cloud'],
      },
      undefined,
      { bytes: 45133902, sha256: 'abc' },
    )
    assert.equal(row.id, 'p3d-studio')
    assert.equal(row.bytes, 45133902)
    assert.equal(row.sha256, 'abc')
    assert.equal(row.builtin, false)
    assert.equal(hostedSkipLocalCatalogRow({ id: 'x' }, undefined, {}), null)
  })

  it('inserts p3d-studio when the pack script finds no catalog row', () => {
    const cat = { modules: [{ id: 'sfx-core' }] }
    upsertCatalogModule(cat, {
      ...P3D_STUDIO_CATALOG_SEED,
      bytes: 12,
      sha256: 'ff',
    })
    assert.equal(cat.modules.at(-1).id, 'p3d-studio')
    assert.equal(cat.modules.at(-1).bytes, 12)
    upsertCatalogModule(cat, {
      ...P3D_STUDIO_CATALOG_SEED,
      bytes: 99,
      sha256: 'ee',
    })
    assert.equal(cat.modules.filter((m) => m.id === 'p3d-studio').length, 1)
    assert.equal(cat.modules.at(-1).bytes, 99)
  })

  it('lists p3d-studio in the main generator MODULES as packed-only', { skip: assemblySkip }, () => {
    const src = readFileSync(kitsPath, 'utf8')
    assert.match(src, /id:\s*'p3d-studio'/)
    assert.match(src, /packedOnly:\s*true/)
    assert.match(src, /const cloudDir = CLOUD_ROOT/)
  })
})
