import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  isDangerousInvokeScheme,
  sanitizeInvokePayload,
} from '../invokePayloadSanitize.ts'

describe('sanitizeInvokePayload', () => {
  it('strips HTML so innerHTML cannot run caller markup', () => {
    const next = sanitizeInvokePayload({
      text: '<img src=x onerror=alert(1)>买牛奶',
    })
    assert.equal(next.text, '买牛奶')
    assert.equal(String(next.text).includes('<'), false)
    assert.equal(
      sanitizeInvokePayload({ text: '<script>alert(1)</script>买牛奶' }).text,
      '买牛奶',
    )
  })

  it('strips unclosed tags', () => {
    const next = sanitizeInvokePayload({
      text: '<img src=x onerror=alert(1)',
    })
    assert.equal(next.text, '')
  })

  it('strips tags with space after <', () => {
    assert.equal(
      sanitizeInvokePayload({
        text: '< img src=x onerror=alert(1)>买牛奶',
      }).text,
      '买牛奶',
    )
  })

  it('blanks javascript: even with whitespace in the scheme', () => {
    assert.equal(isDangerousInvokeScheme(' java\tscript:alert(1)'), true)
    assert.equal(sanitizeInvokePayload({ text: 'javascript:alert(1)' }).text, '')
    assert.equal(sanitizeInvokePayload({ text: ' java\tscript:alert(1)' }).text, '')
    assert.equal(
      sanitizeInvokePayload({ url: 'javascript:alert(1)' }).url,
      '',
    )
  })

  it('keeps comparison text and http(s) in a sentence', () => {
    assert.equal(sanitizeInvokePayload({ text: '买 < 3 个' }).text, '买 < 3 个')
    assert.equal(
      sanitizeInvokePayload({ text: '见 https://example.com/a' }).text,
      '见 https://example.com/a',
    )
  })

  it('allows http(s) on url keys and image data URLs on dataUrl', () => {
    const href = sanitizeInvokePayload({ url: 'https://example.com/path' })
    assert.equal(href.url, 'https://example.com/path')
    const img = sanitizeInvokePayload({
      dataUrl: 'data:image/png;base64,aaaa',
    })
    assert.equal(img.dataUrl, 'data:image/png;base64,aaaa')
    assert.equal(
      sanitizeInvokePayload({ dataUrl: 'javascript:alert(1)' }).dataUrl,
      '',
    )
    assert.equal(
      sanitizeInvokePayload({
        dataUrl: 'data:image/svg+xml;utf8,<svg onload=alert(1)>',
      }).dataUrl,
      '',
    )
  })

  it('scrubs nested href used as location', () => {
    const next = sanitizeInvokePayload({
      extra: { href: 'javascript:alert(1)', title: '开会' },
    })
    const extra = next.extra as Record<string, unknown>
    assert.equal(extra.href, '')
    assert.equal(extra.title, '开会')
  })
})
