import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  hasImeFullPageCss,
  imeKeyboardGateMessage,
  looksLikeSelectableImePad,
} from './imeKeyboardGate.ts'

function letterPad(extra = '') {
  const keys = 'qwertyuiopasdfghjklzxcvbnm'
    .split('')
    .map((ch) => `<button type="button" data-ime-key="${ch}">${ch}</button>`)
    .join('')
  return {
    'index.html': `<!doctype html><div id="pad">${keys}</div><script>void sepzok.ime</script>`,
    ...(extra ? { 'styles.css': extra } : {}),
  }
}

describe('ime keyboard gate', () => {
  it('ignores claim-only and dictation hold', () => {
    const claim = {
      'index.html':
        '<button id="enable">占用</button><script>sepzok.ime.claim()</script>',
    }
    const dictate = {
      'index.html':
        '<button data-ime-hold>按住说话</button><script>sepzok.ime.commit({text:"a"})</script>',
    }
    assert.equal(looksLikeSelectableImePad(claim), false)
    assert.equal(looksLikeSelectableImePad(dictate), false)
    assert.equal(imeKeyboardGateMessage({ files: claim }), null)
    assert.equal(imeKeyboardGateMessage({ files: dictate }), null)
  })

  it('treats letterRowHtml qwerty as a selectable pad', () => {
    const files = {
      'main.js': [
        'void sepzok.ime',
        "document.body.innerHTML = letterRowHtml('qwertyuiop') + actionRowHtml()",
      ].join('\n'),
    }
    assert.equal(looksLikeSelectableImePad(files), true)
    assert.match(imeKeyboardGateMessage({ files }) || '', /acceptKeyboard/)
  })

  it('requires acceptKeyboard on a drawn letter pad', () => {
    const files = letterPad()
    assert.equal(looksLikeSelectableImePad(files), true)
    const msg = imeKeyboardGateMessage({ files })
    assert.match(msg || '', /acceptKeyboard/)
    assert.match(msg || '', /ime-keyboard-skeleton/)
    assert.equal(
      imeKeyboardGateMessage({ files, acceptKeyboard: true }),
      null,
    )
  })

  it('rejects full-page CSS on an opted-in pad, not comments', () => {
    const tall = letterPad('#pad{height:100vh}')
    assert.equal(hasImeFullPageCss(tall), true)
    assert.match(
      imeKeyboardGateMessage({ files: tall, acceptKeyboard: true }) || '',
      /ime-pad-fit/,
    )
    const comment = letterPad('/* never 100vh / 100dvh */ #pad{height:100%}')
    assert.equal(hasImeFullPageCss(comment), false)
    assert.equal(
      imeKeyboardGateMessage({ files: comment, acceptKeyboard: true }),
      null,
    )
  })
})
