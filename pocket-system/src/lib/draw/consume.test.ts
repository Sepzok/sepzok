import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { emptyDoc } from 'sepzok-draw/core'
import { consumeDrawDoc, toActor2dStudioLayers, toPlayTextureAssets } from './consume.ts'
import { drawAppFromDoc } from './install.ts'

describe('draw consume adapters', () => {
  it('turns actor-parts into studio PNG layers', () => {
    const layers = toActor2dStudioLayers([
      { name: 'head', pngBase64: 'AAAA' },
      { name: 'body.png', pngBase64: 'BBBB' },
    ])
    assert.deepEqual(layers, [
      { name: 'head.png', dataUrl: 'data:image/png;base64,AAAA' },
      { name: 'body.png', dataUrl: 'data:image/png;base64,BBBB' },
    ])
  })

  it('hands Play a texture data URL and optional sheet frames', () => {
    const assets = toPlayTextureAssets({
      pngBase64: 'CCCC',
      sheet: { frames: [{ id: 'idle', x: 0, y: 0, w: 16, h: 16 }] },
    })
    assert.equal(assets.textureDataUrl, 'data:image/png;base64,CCCC')
    assert.equal(assets.sheet?.frames.length, 1)
  })

  it('installs preview.png beside the document', () => {
    const doc = emptyDoc({ name: '红点', width: 16, height: 16 })
    const app = drawAppFromDoc(doc)
    assert.match(app.files['preview.png'] || '', /^data:image\/png;base64,/)
    assert.ok(app.files['draw.p2d.json'])
  })

  it('installs sheet.json for kind=sheet', () => {
    const doc = emptyDoc({ name: '砖', width: 16, height: 16, kind: 'sheet' })
    const consumed = consumeDrawDoc(doc)
    assert.ok(consumed.sheet)
    const app = drawAppFromDoc(doc)
    assert.ok(app.files['sheet.json'])
  })
})
