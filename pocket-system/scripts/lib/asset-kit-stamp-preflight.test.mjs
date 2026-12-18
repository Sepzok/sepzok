import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { hostedSkipLocalCatalogRow } from './asset-kit-write-tree.mjs'
import { isHostedAssetKitId } from './hosted-asset-kit-bodies.mjs'
import {
  collectStampPreflightProblems,
  formatStampPreflightError,
} from './asset-kit-stamp-preflight.mjs'

function check(sharedDir, modules, prevCatalog = { modules: [] }) {
  return collectStampPreflightProblems({
    modules,
    sharedDir,
    prevCatalog,
    hostedMetaForId: () => null,
    isHostedId: isHostedAssetKitId,
    hostedSkipRow: hostedSkipLocalCatalogRow,
  })
}

describe('asset kit stamp preflight', () => {
  it('fails when a required source or prepend is missing', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kit-preflight-req-'))
    writeFileSync(join(dir, 'starterAssets.js'), 'ok')
    const problems = check(dir, [
      { id: 'textures-core', source: 'starterAssets.js' },
      {
        id: 'character-kit',
        source: 'characterKit.js',
        prepend: ['characterEmbeds.generated.js'],
      },
    ])
    assert.equal(problems.some((p) => p.kind === 'source' && p.id === 'character-kit'), true)
    assert.equal(problems.some((p) => p.kind === 'prepend' && p.id === 'character-kit'), true)
    assert.equal(problems.some((p) => p.id === 'textures-core'), false)
    const msg = formatStampPreflightError(problems)
    assert.match(msg, /缺源/)
    assert.match(msg, /npm run packages:build/)
    assert.doesNotMatch(msg, /asset-kits:build --generate/)
  })

  it('does not require gitignored hosted bodies when catalog can skip', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kit-preflight-host-'))
    writeFileSync(join(dir, 'starterAssets.js'), 'ok')
    const problems = check(
      dir,
      [
        { id: 'textures-core', source: 'starterAssets.js' },
        { id: 'textures-hi', source: 'starterAssetsHi.js' },
        { id: 'p3d-studio', source: 'p3dStudio.js', packedOnly: true },
      ],
      {
        modules: [
          { id: 'textures-hi', bytes: 12, sha256: 'abc' },
          { id: 'p3d-studio', bytes: 8, sha256: 'def' },
        ],
      },
    )
    assert.deepEqual(problems, [])
  })

  it('fails hosted kits that have neither a local body nor a catalog skip row', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kit-preflight-host-miss-'))
    const problems = check(dir, [{ id: 'vfx-kit', source: 'vfxKit.js' }])
    assert.equal(problems.length, 1)
    assert.equal(problems[0].kind, 'hosted')
    assert.match(formatStampPreflightError(problems), /asset-kits:fetch/)
  })

  it('does not treat a present required source as optional', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kit-preflight-ok-'))
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'characterKit.js'), 'ok')
    writeFileSync(join(dir, 'characterEmbeds.generated.js'), 'ok')
    const problems = check(dir, [
      {
        id: 'character-kit',
        source: 'characterKit.js',
        prepend: ['characterEmbeds.generated.js'],
      },
    ])
    assert.deepEqual(problems, [])
  })
})
