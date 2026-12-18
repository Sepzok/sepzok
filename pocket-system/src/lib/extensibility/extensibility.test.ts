import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { getBuiltinConstraintPack } from '../agent/constraints/active.ts'
import { OFFICIAL_HARNESS_PACKS } from '../agent/harnessPacks/official.ts'
import { OFFICIAL_HARNESS_IDS } from '../agent/harnessPacks/types.ts'
import { getBuiltinAssetKitCatalog } from '../assetKits/active.ts'
import { HOST_PLUGINS } from '../capability/hostPlugins.ts'
import { CAPABILITY_PACKAGES } from '../capability/packages/catalog.ts'
import { OFFICIAL_TEMPLATES } from '../officialTemplates/catalog.ts'
import type { PocketPackage } from '../../types.ts'
import {
  type ExtContractRow,
  type ExtKind,
  checkExtContract,
  checkOfficialExtensibility,
  checkRawExt,
  compareExtPackVersion,
  decideIncomingPackApply,
  formatExtDiagnostic,
  projectAssetKitCatalog,
  projectCapabilityPackage,
  projectConstraintPack,
  projectHostPlugin,
  projectLightAppPackage,
  projectOfficialTemplate,
  projectStudioHarness,
} from './index.ts'

function userAppPkg(partial?: {
  packageKey?: string
  packageVersion?: string
  requestedCapabilities?: PocketPackage['app']['requestedCapabilities']
}): PocketPackage {
  return {
    format: 'sepzok-app',
    version: 1,
    exportedAt: '2026-01-01T00:00:00.000Z',
    app: {
      name: '草稿',
      description: '',
      files: { 'index.html': '<html></html>' },
      entry: 'index.html',
      messages: [],
      packageKey: partial?.packageKey,
      packageVersion: partial?.packageVersion,
      requestedCapabilities: partial?.requestedCapabilities,
    },
  }
}

describe('extensibility contract', () => {
  it('projects official catalogs and checkOfficialExtensibility has no errors', () => {
    const kinds: ExtKind[] = []
    const host = projectHostPlugin(HOST_PLUGINS[0]!)
    kinds.push(host.kind)
    const template = OFFICIAL_TEMPLATES.find(
      (item) => item.kind === 'app' && item.packageKey,
    )!
    const light = projectOfficialTemplate(template)
    const kit = projectAssetKitCatalog(getBuiltinAssetKitCatalog())
    const constraints = projectConstraintPack(getBuiltinConstraintPack())
    const harness = projectStudioHarness(
      OFFICIAL_HARNESS_PACKS[OFFICIAL_HARNESS_IDS.app],
    )
    const cap = projectCapabilityPackage(CAPABILITY_PACKAGES[0]!)

    for (const row of [host, light, kit, constraints, harness, cap] as ExtContractRow[]) {
      const result = checkExtContract(row, { official: true })
      assert.equal(result.errors.length, 0, formatExtDiagnostic(result.errors[0] ?? { code: 'ext.identity_weak', severity: 'error' }))
    }

    const official = checkOfficialExtensibility()
    assert.ok(official.rows.length >= 6)
    assert.equal(
      official.errors.length,
      0,
      official.errors.map(formatExtDiagnostic).join('; '),
    )
  })

  it('user pocket-app without packageKey is identity_weak warn only', () => {
    const row = projectLightAppPackage(userAppPkg())
    assert.equal(row.identityKey, '')
    const result = checkExtContract(row)
    assert.equal(result.errors.length, 0)
    assert.ok(result.warnings.some((w) => w.code === 'ext.identity_weak'))
  })

  it('compareExtPackVersion newer / stale / incomparable', () => {
    assert.equal(compareExtPackVersion('1.0.0', '1.1.0'), 'newer')
    assert.equal(compareExtPackVersion('1.1.0', '1.0.0'), 'stale')
    assert.equal(compareExtPackVersion('1.1.0', '1.1.0'), 'equal')
    assert.equal(compareExtPackVersion(undefined, undefined), 'incomparable')
    assert.equal(compareExtPackVersion('', ''), 'incomparable')
    assert.notEqual(compareExtPackVersion(undefined, undefined), 'equal')
    assert.equal(decideIncomingPackApply('1.0.0', '1.1.0'), 'apply')
    assert.equal(decideIncomingPackApply('1.1.0', '1.0.0'), 'version_stale')
    assert.equal(decideIncomingPackApply('1.1.0', '1.1.0'), 'apply')
    assert.equal(decideIncomingPackApply(undefined, '1.0.0'), 'apply')
    assert.equal(decideIncomingPackApply('1.0.0', undefined), 'version_incomparable')
    assert.equal(decideIncomingPackApply(undefined, undefined), 'version_incomparable')
  })

  it('rejects a thin format/name envelope', () => {
    const result = checkRawExt({ format: 'zaoget-app', name: 'only-name' })
    assert.ok(result.errors.length > 0)
  })

  it('rejects unknown permission', () => {
    const row = projectHostPluginManifestLike('capability.not-real')
    const result = checkExtContract(row)
    assert.ok(result.errors.some((e) => e.code === 'ext.unknown_permission'))
  })

  it('rejects community harness with executable entry', () => {
    const result = checkRawExt({
      format: 'sepzap-studio-harness',
      id: 'community.demo',
      official: false,
      tools: ['read_file'],
      entry: { kind: 'worker', sha256: 'abc' },
    })
    assert.ok(result.errors.some((e) => e.code === 'ext.executable_entry'))
  })

  it('rejects official-remote kit missing minAppVersion or sha', () => {
    const catalog = getBuiltinAssetKitCatalog()
    const module = catalog.modules.find((item) => !item.builtin)
    assert.ok(module)
    const base = {
      kind: 'asset-kit' as const,
      format: catalog.format,
      schemaVersion: catalog.version,
      id: module.id,
      identityKey: module.id,
      packVersion: catalog.packVersion,
      versionPolicy: 'pack' as const,
      sourceChannel: 'official-remote' as const,
      permissions: [],
      lifecycle: { status: 'active' as const },
    }
    const noMin = checkExtContract({
      ...base,
      integrity: { sha256: module.sha256 },
    })
    assert.ok(noMin.errors.some((e) => e.code === 'ext.missing_min_app'))
    const noSha = checkExtContract({
      ...base,
      minAppVersion: catalog.minAppVersion,
    })
    assert.ok(noSha.errors.some((e) => e.code === 'ext.missing_integrity'))
  })
})

function projectHostPluginManifestLike(permission: string): ExtContractRow {
  return {
    kind: 'host-plugin',
    format: 'host-plugin',
    schemaVersion: 1,
    id: 'gateway-demo',
    identityKey: 'gateway-demo',
    versionPolicy: 'app-shipped',
    sourceChannel: 'gateway',
    permissions: [permission],
    lifecycle: { status: 'active' },
  }
}
