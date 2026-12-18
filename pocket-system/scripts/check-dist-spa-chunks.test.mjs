import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import {
  collectDirectionTaxonomyStaticGraphFailures,
  collectSherpaPublicFailures,
  isDirectionCatalogPreloadChunk,
  modulePreloadAssetNames,
} from './check-dist-spa-chunks.mjs'
import { writeSpaProductBudgetMeta } from './lib/sherpa-public-assets.mjs'

describe('check-dist-spa-chunks', () => {
  it('parses modulepreload href basenames', () => {
    const html = `
      <link rel="modulepreload" crossorigin href="/assets/react-abc.js">
      <link href="/assets/directionTaxonomy-deadbeef.js" rel="modulepreload" crossorigin>
    `
    assert.deepEqual(modulePreloadAssetNames(html), [
      'react-abc.js',
      'directionTaxonomy-deadbeef.js',
    ])
  })

  it('flags directionTaxonomy preload chunk names', () => {
    assert.equal(
      isDirectionCatalogPreloadChunk('directionTaxonomy-xyz.js', 100, ''),
      true,
    )
    assert.equal(
      isDirectionCatalogPreloadChunk('tiny.js', 50, 'DIRECTION_NODES'),
      false,
    )
    assert.equal(
      isDirectionCatalogPreloadChunk(
        'heavy.js',
        500_000,
        'DIRECTION_NODES DIRECTION_TAXONOMY_VERSION',
      ),
      true,
    )
  })

  it('negative: static graph index -> a -> b -> direction catalog fails with chain', () => {
    const dist = mkdtempSync(join(tmpdir(), 'spa-chunks-'))
    const assets = join(dist, 'assets')
    mkdirSync(assets, { recursive: true })
    const catalog = 'directionTaxonomy-negative.js'
    writeFileSync(
      join(assets, catalog),
      'var t=[{id:`app-d0-应用-1`,tree:`app`,depth:0,parentId:null,labelZh:`应用`}];'.repeat(
        8000,
      ),
      'utf8',
    )
    writeFileSync(
      join(assets, 'b.js'),
      `import "./${catalog}"; export const b = 1;`,
      'utf8',
    )
    writeFileSync(
      join(assets, 'a.js'),
      'import "./b.js"; export const a = 1;',
      'utf8',
    )
    const indexHtml = `<script type="module" src="/assets/a.js"></script>`
    const failures = collectDirectionTaxonomyStaticGraphFailures(dist, indexHtml)
    assert.ok(failures.length >= 1)
    assert.match(failures[0], /directionTaxonomy-negative/)
    assert.match(failures[0], /a\.js -> b\.js -> directionTaxonomy-negative\.js/)
  })

  it('positive: direction catalog only via dynamic import string is green', () => {
    const dist = mkdtempSync(join(tmpdir(), 'spa-dynamic-'))
    const assets = join(dist, 'assets')
    mkdirSync(assets, { recursive: true })
    const catalog = 'directionTaxonomy-lazy.js'
    writeFileSync(
      join(assets, catalog),
      'var t=[{id:`app-d0-应用-1`,tree:`app`,depth:0,parentId:null,labelZh:`应用`}];'.repeat(
        8000,
      ),
      'utf8',
    )
    writeFileSync(
      join(assets, 'entry.js'),
      `const load = () => import("./${catalog}"); export { load };`,
      'utf8',
    )
    const indexHtml = `<script type="module" src="/assets/entry.js"></script>`
    const failures = collectDirectionTaxonomyStaticGraphFailures(dist, indexHtml)
    assert.deepEqual(failures, [])
  })

  it('negative: sherpa dir with speech off meta fails', () => {
    const dist = mkdtempSync(join(tmpdir(), 'sherpa-guard-'))
    mkdirSync(join(dist, 'sherpa-onnx'), { recursive: true })
    writeSpaProductBudgetMeta(dist, {
      channelId: 'android-cn-store',
      shipsSherpaPublic: false,
      ondeviceSpeech: 'off',
    })
    const failures = collectSherpaPublicFailures(dist)
    assert.equal(failures.length, 1)
    assert.match(failures[0], /sherpa-onnx/)
  })
})