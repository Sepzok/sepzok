import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { addShape, emptyDoc } from './ops.ts'
import { pngSignatureOk } from './png.ts'
import { exportActorParts, exportPngBytes, exportSheet } from './export.ts'

describe('PNG export', () => {
  it('writes a PNG signature', () => {
    const doc = addShape(emptyDoc({ width: 16, height: 16 }), {
      kind: 'rect',
      x: 2,
      y: 2,
      w: 12,
      h: 12,
      fill: '#c45c26',
    })
    const png = exportPngBytes(doc)
    assert.equal(pngSignatureOk(png), true)
    assert.ok(png.length > 80)
  })

  it('exports a sheet frame table and per-layer actor parts', () => {
    const doc = addShape(emptyDoc({ width: 16, height: 16, kind: 'sheet' }), {
      kind: 'rect',
      x: 0,
      y: 0,
      w: 8,
      h: 8,
      fill: '#2f6f4e',
    })
    const sheet = exportSheet(doc)
    assert.ok(sheet.frames.length >= 1)
    assert.equal(pngSignatureOk(Uint8Array.from(atob(sheet.pngBase64), (c) => c.charCodeAt(0))), true)
    const parts = exportActorParts({ ...doc, kind: 'actor-parts' })
    assert.equal(parts.length, 1)
    assert.equal(pngSignatureOk(Uint8Array.from(atob(parts[0]!.pngBase64), (c) => c.charCodeAt(0))), true)
  })
})
