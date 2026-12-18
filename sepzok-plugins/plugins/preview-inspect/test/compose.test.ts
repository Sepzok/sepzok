import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { composeInspectNote, locateElementInFiles, parseInspectInfo, type InspectInfo } from '../web/compose.ts'

function info(): InspectInfo {
  return {
    tag: 'button',
    id: 'go',
    classes: 'btn primary',
    text: 'Buy now',
    selector: 'main > button#go',
    attrs: { type: 'submit' },
    openTag: '<button id="go" class="btn primary">Buy now</button>',
    ancestors: ['main'],
    rect: { x: 10, y: 20, w: 100, h: 40 },
    viewport: { w: 400, h: 600 },
    style: { color: 'rgb(0, 0, 0)', background: 'rgb(255, 255, 255)', fontSize: '16px', fontWeight: '400', display: 'block', position: 'static' },
  }
}

describe('compose', () => {
  it('parses a picked message payload', () => {
    const parsed = parseInspectInfo({ type: 'picked', info: info() })
    assert.ok(parsed)
    assert.equal(parsed.tag, 'button')
    assert.equal(parsed.id, 'go')
  })

  it('rejects a non-picked message', () => {
    assert.equal(parseInspectInfo({ type: 'entered', info }), null)
  })

  it('rejects a payload with no tag', () => {
    assert.equal(parseInspectInfo({ type: 'picked', info: { ...info(), tag: '' } }), null)
  })

  it('locates the element by id first', () => {
    const files = {
      'index.html': '<button id="go" class="btn">Buy now</button>\n<div class="primary">x</div>',
      'app.js': 'document.getElementById("go").click()',
    }
    const hits = locateElementInFiles(files, info())
    assert.ok(hits.length >= 1)
    assert.ok(hits[0].startsWith('index.html:'))
  })

  it('locates the element by text when there is no id', () => {
    const noId = { ...info(), id: '' }
    const hits = locateElementInFiles({ 'a.html': '<p>Buy now</p>' }, noId)
    assert.deepEqual(hits, ['a.html:1'])
  })

  it('returns nothing when no pattern matches', () => {
    const hits = locateElementInFiles({ 'a.html': '<p>other</p>' }, info())
    assert.deepEqual(hits, [])
  })

  it('composes a Chinese note with the request and candidates', () => {
    const text = composeInspectNote({ info: info(), note: '改成红色大按钮', candidates: ['index.html:1'], locale: 'zh-CN' })
    assert.match(text, /改成红色大按钮/)
    assert.match(text, /button#go/)
    assert.match(text, /index\.html:1/)
  })

  it('composes an English note', () => {
    const text = composeInspectNote({ info: info(), note: 'make it larger', candidates: [], locale: 'en' })
    assert.match(text, /make it larger/)
    assert.match(text, /Element: button#go/)
  })
})
