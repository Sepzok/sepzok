import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { cc0Header } from './cc0-embed.mjs'

describe('cc0Header', () => {
  it('labels Poly Haven packs Poly Haven CC0 1.0', () => {
    const h = cc0Header('CC0 PBR (Poly Haven)', 'generate-webgl-cc0-pbr.mjs', {
      licenseLabel: 'Poly Haven CC0 1.0',
      source: 'Poly Haven (polyhaven.com)',
      runtimeBan: 'dl.polyhaven.org / Poly Haven CDN URLs',
    })
    assert.match(h, /Poly Haven CC0 1\.0 assets/)
  })
})
