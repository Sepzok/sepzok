import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { addLayer, addShape, deleteLayer, emptyDoc, setCanvasSize } from './ops.ts'
import { MAX_LAYERS, MAX_SIZE } from './types.ts'

describe('DrawDoc ops', () => {
  it('starts with one layer and adds shapes', () => {
    const doc = addShape(emptyDoc({ width: 64, height: 64 }), {
      kind: 'ellipse',
      fill: '#c45c26',
    })
    assert.equal(doc.layers.length, 1)
    assert.equal(doc.layers[0]!.shapes.length, 1)
    assert.equal(doc.layers[0]!.shapes[0]!.kind, 'ellipse')
  })

  it('caps layer count', () => {
    let doc = emptyDoc()
    for (let i = 1; i < MAX_LAYERS; i += 1) doc = addLayer(doc)
    assert.throws(() => addLayer(doc), /图层不能超过/)
  })

  it('keeps at least one layer', () => {
    const doc = emptyDoc()
    assert.throws(() => deleteLayer(doc, doc.layers[0]!.id), /至少保留一层/)
  })

  it('rejects oversized canvas', () => {
    assert.throws(() => setCanvasSize(emptyDoc(), MAX_SIZE + 1, 32), /边长/)
  })
})
