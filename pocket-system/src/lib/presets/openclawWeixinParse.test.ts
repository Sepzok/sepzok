import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const parseQrPath = join(
  dirname(fileURLToPath(import.meta.url)),
  'openclaw-weixin/parseQr.js',
)
const loaded = new Function(
  'module',
  'exports',
  `${readFileSync(parseQrPath, 'utf8')}\nreturn module.exports`,
)({ exports: {} }, {}) as {
  parseQrInput: (raw: string) => { qrcode: string; img: string; baseurl: string }
  inferApiBase: (img: string, fallback?: string) => string
}
const { parseQrInput, inferApiBase } = loaded

describe('openclaw-weixin pairing reuse', () => {
  it('publishes the claimed connection for other apps', () => {
    const main = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), 'openclaw-weixin/main.js'),
      'utf8',
    )
    assert.match(main, /sepzok\.connections/)
    assert.match(main, /kind:\s*['"]openclaw['"]/)
    assert.match(main, /publishPairedConnection/)
    assert.match(main, /\/v1\/openclaw-weixin\/session/)
  })
})

describe('openclaw-weixin parseQr', () => {
  it('parses CloudBase pairing URL from a scanned QR', () => {
    const got = parseQrInput(
      'https://example.com/pocket-api/v1/openclaw-weixin/q/loginKey99',
    )
    assert.equal(got.qrcode, 'loginKey99')
    assert.equal(got.baseurl, 'https://example.com/pocket-api')
  })

  it('parses OpenClaw JSON and infers base from qrcode_img_content', () => {
    const got = parseQrInput(
      JSON.stringify({
        qrcode: 'abcKEY123',
        qrcode_img_content:
          'https://cloud.example/fn/pocket-api/v1/openclaw-weixin/q/abcKEY123',
      }),
    )
    assert.equal(got.qrcode, 'abcKEY123')
    assert.equal(
      inferApiBase(got.img, ''),
      'https://cloud.example/fn/pocket-api',
    )
  })

  it('accepts a raw key', () => {
    const got = parseQrInput('plainKeyValue99')
    assert.equal(got.qrcode, 'plainKeyValue99')
    assert.equal(got.baseurl, '')
  })

  it('rejects empty and unknown text', () => {
    assert.throws(() => parseQrInput(''), /还没有登录码/)
    assert.throws(() => parseQrInput('hello world'), /看不出这是登录码/)
  })
})
