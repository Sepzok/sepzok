import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  TOOL_SCREENSHOTS_OMITTED_NOTE,
  buildToolResultContent,
} from './toolResultContent.ts'

const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

describe('buildToolResultContent', () => {
  it('passthrough when no images', () => {
    assert.equal(
      buildToolResultContent({
        content: '应用测试失败',
        canReadImages: false,
      }),
      '应用测试失败',
    )
  })

  it('omits screenshots on non-vision models instead of attaching image parts', () => {
    const out = buildToolResultContent({
      content: '已附 1 张截图',
      images: [TINY_PNG],
      canReadImages: false,
    })
    assert.equal(typeof out, 'string')
    assert.match(String(out), /已附 1 张截图/)
    assert.match(String(out), new RegExp(TOOL_SCREENSHOTS_OMITTED_NOTE))
    assert.doesNotMatch(String(out), /data:image/)
  })

  it('attaches image parts when the model can read images', () => {
    const out = buildToolResultContent({
      content: '已附 1 张截图',
      images: [TINY_PNG],
      canReadImages: true,
    })
    assert.ok(Array.isArray(out))
    assert.equal(
      out.some((p) => p && p.type === 'image_url'),
      true,
    )
  })
})
