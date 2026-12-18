import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { resolveAssemblyRoot } from '../../packages/plugin-tools/assembly-root.mjs'
import {
  FORBIDDEN_IN_MAIN,
  PERMISSION_OWNER_LEDGER,
  PLUGIN_REQUIRED_PERMISSIONS,
  forbiddenInMainManifest,
  mergedPermissionsForPlugins,
  parseManifestPermissionDeclarations,
  permissionAttributeConflicts,
  permissionDeclarations,
  permissionOwners,
  pluginManifestPermissions,
} from './android-manifest-plugin-permissions.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')

describe('android manifest plugin permissions', () => {
  it('main manifest does not declare non-core plugin permissions', () => {
    const hits = forbiddenInMainManifest(root)
    assert.deepEqual(
      hits,
      [],
      `main AndroidManifest must not declare: ${hits.join(', ')}`,
    )
    assert.equal(FORBIDDEN_IN_MAIN.length > 0, true)
  })

  it('each tracked plugin declares its permission subset', () => {
    for (const [pluginId, required] of Object.entries(PLUGIN_REQUIRED_PERMISSIONS)) {
      const declared = pluginManifestPermissions(root, pluginId)
      for (const perm of required) {
        assert.ok(
          declared.has(perm),
          `${pluginId} missing ${perm}`,
        )
      }
    }
  })

  it('plugins that share a permission agree on its attributes', () => {
    const conflicts = permissionAttributeConflicts(permissionDeclarations(root))
    assert.deepEqual(
      conflicts,
      [],
      `attribute conflicts (manifest merger fails or meaning differs): ${JSON.stringify(conflicts)}`,
    )
  })

  it('every permission owner is listed in the reviewed ledger', () => {
    const actual = permissionOwners(permissionDeclarations(root))
    assert.deepEqual(
      actual,
      PERMISSION_OWNER_LEDGER,
      'a plugin started or stopped declaring a permission; update PERMISSION_OWNER_LEDGER after review',
    )
  })

  it('domestic sideload channel without speech-capture does not merge RECORD_AUDIO', {
    skip: resolveAssemblyRoot()
      ? false
      : 'Set SEPZOK_ASSEMBLY_ROOT to the assembly checkout.',
  }, () => {
    const assembly = resolveAssemblyRoot()
    if (!assembly) throw new Error('Set SEPZOK_ASSEMBLY_ROOT to the assembly checkout.')
    const channel = JSON.parse(
      readFileSync(join(assembly, 'channels/android-cn-sideload.json'), 'utf8'),
    )
    const plugins = channel.plugins.filter((id) => id !== 'speech-capture')
    assert.equal(channel.plugins.includes('speech-capture'), false)
    const merged = mergedPermissionsForPlugins(root, plugins)
    assert.equal(merged.has('android.permission.RECORD_AUDIO'), false)
  })
})
describe('android manifest permission declarations', () => {
  it('parses multi-line elements and ignores tools attributes', () => {
    const decls = parseManifestPermissionDeclarations(`
      <uses-permission
          android:name="android.permission.NEARBY_WIFI_DEVICES"
          android:usesPermissionFlags="neverForLocation"
          tools:targetApi="33" />
      <uses-permission-sdk-23 android:name="x.Y" />
    `)
    assert.deepEqual(decls, [
      {
        name: 'android.permission.NEARBY_WIFI_DEVICES',
        attrs: { 'android:usesPermissionFlags': 'neverForLocation' },
      },
    ])
  })

  it('flags two declarers whose attributes differ', () => {
    const a = parseManifestPermissionDeclarations(
      '<uses-permission android:name="p.Q" android:maxSdkVersion="30" />',
    )
    const b = parseManifestPermissionDeclarations('<uses-permission android:name="p.Q" />')
    const declarations = new Map([
      ['p.Q', [{ owner: 'a', attrs: a[0].attrs }, { owner: 'b', attrs: b[0].attrs }]],
    ])
    assert.deepEqual(permissionAttributeConflicts(declarations), [
      { name: 'p.Q', owners: ['a', 'b'] },
    ])
  })

  it('identical duplicate declarations are not a conflict', () => {
    const declarations = new Map([
      [
        'p.Q',
        [
          { owner: 'a', attrs: { 'android:usesPermissionFlags': 'neverForLocation' } },
          { owner: 'b', attrs: { 'android:usesPermissionFlags': 'neverForLocation' } },
        ],
      ],
    ])
    assert.deepEqual(permissionAttributeConflicts(declarations), [])
    assert.deepEqual(permissionOwners(declarations), { 'p.Q': ['a', 'b'] })
  })
})
