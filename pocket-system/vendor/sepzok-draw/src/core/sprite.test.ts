import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { emptyDoc } from '../doc/ops.ts'
import { pngSignatureOk, base64ToBytes } from '../doc/png.ts'
import { TOOL_ROUNDS } from '../agent/loop.ts'
import { sprite_build } from './sprite.ts'

describe('sprite_build', () => {
  it('makes a shape icon from a local prompt', async () => {
    const result = await sprite_build({ prompt: '圆形红图标', size: 32 })
    assert.equal(result.level, 'shape')
    assert.equal(pngSignatureOk(base64ToBytes(result.pngBase64)), true)
    assert.ok(result.doc.layers[0]!.shapes.length >= 1)
  })

  it('rejects unknown local prompts', async () => {
    await assert.rejects(() => sprite_build({ prompt: '画一张照片级风景' }), /没听懂/)
  })

  it('rejects paint without an image model', async () => {
    await assert.rejects(
      () => sprite_build({ prompt: '一只猫', level: 'paint' }),
      /图像生成|出图/,
    )
  })

  it('keeps the generated layer when visual review calls no tools', async () => {
    const rgba = new Uint8ClampedArray(16 * 16 * 4)
    rgba.fill(255)
    const result = await sprite_build({
      prompt: '白块',
      size: 16,
      level: 'paint',
      generateImage: async () => ({ width: 16, height: 16, rgba }),
      chat: async () => ({ role: 'assistant', content: '看起来不错' }),
    })
    assert.equal(result.level, 'paint')
    assert.ok(result.doc.layers.some((l) => l.kind === 'raster'))
    assert.match(result.logs.join('\n'), /视觉回看未改图层|已写入生成图层/)
  })

  it('places a paint layer when generateImage returns pixels', async () => {
    const rgba = new Uint8ClampedArray(32 * 32 * 4)
    rgba.fill(255)
    const result = await sprite_build({
      prompt: '白块',
      size: 32,
      level: 'paint',
      generateImage: async () => ({ width: 32, height: 32, rgba }),
    })
    assert.equal(result.level, 'paint')
    assert.ok(result.doc.layers.some((l) => l.kind === 'raster'))
  })

  it('throws after two exhausted llm batches', async () => {
    let rounds = 0
    await assert.rejects(
      () =>
        sprite_build({
          prompt: '加点红',
          doc: emptyDoc({ width: 16, height: 16 }),
          mode: 'llm',
          chat: async () => {
            rounds += 1
            return {
              role: 'assistant',
              tool_calls: [
                {
                  id: `d${rounds}`,
                  type: 'function',
                  function: { name: 'doc_get', arguments: '{}' },
                },
              ],
            }
          },
        }),
      /还没做完/,
    )
    assert.equal(rounds, TOOL_ROUNDS * 2)
  })

  it('does not change the doc when llm calls no tools', async () => {
    const start = emptyDoc({ width: 16, height: 16 })
    await assert.rejects(
      () =>
        sprite_build({
          prompt: '加点红',
          doc: start,
          mode: 'llm',
          chat: async () => ({ role: 'assistant', content: '好的' }),
        }),
      /没有调用工具/,
    )
  })
})
