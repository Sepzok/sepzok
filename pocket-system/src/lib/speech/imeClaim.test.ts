import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildImeKeyboardDocument } from './imeClaim.ts'

describe('buildImeKeyboardDocument', () => {
  it('injects sepzok.ime into the claimed keyboard document', () => {
    const html = buildImeKeyboardDocument({
      appId: 'speech-ime',
      files: {
        'index.html':
          '<!doctype html><html><head></head><body><p>kb</p></body></html>',
      },
    })
    assert.match(html, /sepzok\.ime/)
    assert.match(html, /sepzok\.ime\.pinyin/)
    assert.match(html, /pinyinType/)
    assert.match(html, /claim/)
    assert.match(html, /commit/)
    assert.match(html, /sepzok\.clipboard/)
    assert.match(html, /read: function \(\) \{ return call\('read'\); \}/)
  })
})
