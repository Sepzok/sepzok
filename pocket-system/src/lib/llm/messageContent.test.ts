import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  assertImageDataUrl,
  assertImageDataUrlFormat,
  buildUserContentWithImages,
  flattenToText,
  hasImageParts,
  LLM_IMAGE_MAX_BYTES,
} from './messageContent.ts'

const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

describe('messageContent', () => {
  it('detects image parts and flattens text', () => {
    const content = buildUserContentWithImages('看这张图', [TINY_PNG])
    assert.equal(hasImageParts(content), true)
    assert.match(flattenToText(content), /看这张图/)
    assert.match(flattenToText(content), /图片/)
  })

  it('rejects oversized and heic data urls', () => {
    assert.throws(() => assertImageDataUrl('data:image/heic;base64,AAAA'), /HEIC/)
    // base64 expands ~3/4; pad past LLM_IMAGE_MAX_BYTES decoded size
    const huge = `data:image/png;base64,${'A'.repeat(Math.ceil(LLM_IMAGE_MAX_BYTES * 2))}`
    assert.throws(() => assertImageDataUrl(huge), /4MB/)
    assert.doesNotThrow(() => assertImageDataUrlFormat(huge))
  })

  it('accepts tiny png', () => {
    assert.doesNotThrow(() => assertImageDataUrl(TINY_PNG))
  })
})
