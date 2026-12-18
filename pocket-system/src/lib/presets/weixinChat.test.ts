import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildRuntimeDocument } from '../runtime.ts'
import { getOfficialTemplate } from '../officialTemplates/catalog.ts'
import { resolveOfficialTemplateFilesFromDisk } from '../officialTemplates/resolveFromDisk.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), 'weixin-chat')

const loaded = new Function(
  'module',
  'exports',
  `${readFileSync(join(root, 'parseQr.js'), 'utf8')}\nreturn module.exports`,
)({ exports: {} }, {}) as {
  parseQrInput: (raw: string) => { qrcode: string; img: string; baseurl: string }
}
const { parseQrInput } = loaded

describe('weixin-chat parseQr', () => {
  it('parses a pairing URL', () => {
    const got = parseQrInput(
      'https://example.com/pocket-api/v1/openclaw-weixin/q/loginKey99',
    )
    assert.equal(got.qrcode, 'loginKey99')
    assert.equal(got.baseurl, 'https://example.com/pocket-api')
  })

  it('parses a raw key', () => {
    const got = parseQrInput('plainKeyValue99')
    assert.equal(got.qrcode, 'plainKeyValue99')
  })
})

describe('weixin-chat send paints immediately', () => {
  function sendBlock(js: string) {
    const start = js.indexOf('async function send()')
    assert.ok(start >= 0)
    const next = js.indexOf('\nasync function ', start + 1)
    return next >= 0 ? js.slice(start, next) : js.slice(start)
  }

  it('appends the local bubble before waiting on the messages API', () => {
    assert.equal(getOfficialTemplate('weixin-chat')?.version, '1.3.2')
    const js = resolveOfficialTemplateFilesFromDisk('weixin-chat').files['main.js'] || ''
    const send = sendBlock(js)
    const paintAt = send.indexOf('appendBubbles([pending]')
    const postAt = send.indexOf("await api(")
    assert.ok(paintAt >= 0, 'send must paint a pending bubble')
    assert.ok(postAt >= 0, 'send still posts to /messages')
    assert.ok(paintAt < postAt, 'paint must happen before await api')
    assert.match(send, /pending:\s*true/)
    assert.match(js, /function rememberLastId/)
    assert.match(js, /isLocalMessageId\(id\)/)
    assert.match(js, /thread\.lastId = id/)
    assert.match(js, /!isLocalMessageId\(id\)/)
    assert.match(js, /if \(document\.getElementById\('m-' \+ msg\.id\)\)/)
    assert.doesNotMatch(send, /input\.disabled\s*=\s*true/)
    assert.doesNotMatch(send, /sendBusy/)
    assert.match(send, /row\.remove\(\)/)
    assert.match(send, /input\.value = text/)
    assert.doesNotMatch(
      send.slice(postAt),
      /appendBubbles\(\[pending\]/,
    )
  })
})

describe('weixin-chat first paint', () => {
  it('keeps a visible stage before JS and does not wait on a profile to show 信匣', () => {
    const files = resolveOfficialTemplateFilesFromDisk('weixin-chat').files
    const html = files['index.html'] || ''
    const js = files['main.js'] || ''
    assert.match(html, /id="offline-stage">/)
    assert.doesNotMatch(html, /id="offline-stage"[^>]*hidden/)
    assert.doesNotMatch(html, /type=["']module["']/)
    assert.doesNotMatch(js, /^\s*import\s/m)
    assert.match(js, /main-stage.+\.hidden = offline \|\| Boolean\(thread\)/)
    assert.match(js, /resume\(\)/)
    assert.match(js, /sepzok\.scan/)
    assert.match(html, /btn-oc-reuse/)
    assert.match(js, /sepzok\.connections/)
    assert.match(js, /openclawUserToken/)
    const { srcdoc } = buildRuntimeDocument(files)
    assert.match(srcdoc, /口信/)
    assert.match(srcdoc, /function parseQrInput/)
    assert.doesNotMatch(srcdoc, /^\s*import\s+\{/m)
    assert.match(srcdoc, /id="offline-stage">/)
    const re = /<script\b[^>]*>([\s\S]*?)<\/script>/gi
    let m: RegExpExecArray | null
    while ((m = re.exec(srcdoc))) {
      if (/\bsrc=/.test(m[0].slice(0, m[0].indexOf('>')))) continue
      new Function(m[1])
    }
  })
})
