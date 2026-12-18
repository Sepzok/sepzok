import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { INLINE_ID, injectPlayerBootInline } from './player-boot-inline.mjs'

describe('player boot inline', () => {
  it('injectsInlineJsonBeforeHeadClose', () => {
    const html =
      '<!doctype html>\n<html><head><meta name="theme-color" content="#f2f2f7"></head><body></body></html>'
    const bundled =
      '{"format":"pocket-app","version":1,"app":{"name":"试玩","themeColor":"#112233","files":{"index.html":"<p>ok</p>"}}}'
    const out = injectPlayerBootInline(Buffer.from(html, 'utf8'), bundled).toString('utf8')
    assert.equal(out.includes(`id="${INLINE_ID}"`), true)
    assert.equal(out.includes('themeColor":"#112233"'), true)
    assert.equal(out.includes('document.documentElement.style.backgroundColor=tc'), true)
    assert.equal(out.indexOf(INLINE_ID) < out.indexOf('</head>'), true)
  })

  it('escapesScriptCloseInJson', () => {
    const html = '<html><head></head></html>'
    const bundled = '{"app":{"files":{"x":"</script>"}}}'
    const out = injectPlayerBootInline(Buffer.from(html, 'utf8'), bundled).toString('utf8')
    assert.equal(out.includes('<\\/script>'), true)
  })

  it('skipsWhenInlineAlreadyPresent', () => {
    const html = `<html><head><script id="${INLINE_ID}">{}</script></head></html>`
    const out = injectPlayerBootInline(Buffer.from(html, 'utf8'), '{"app":{}}')
    assert.equal(out.toString('utf8'), html)
  })
})
