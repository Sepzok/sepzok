import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  lightAppFilesNeedHostGlobalRewrite,
  rewriteLightAppHostGlobals,
} from './rewriteLightAppHostGlobals.ts'

describe('rewriteLightAppHostGlobals', () => {
  it('rewrites window and bare host globals onto sepzok', () => {
    const files = {
      'main.js': [
        "window.zaoget.capability.invoke('zaoget-llm','x')",
        'window.pocket.alert.present({})',
        'window.sepzap.ai.chat({})',
        'window.suyzoy.speech.speak({})',
        'typeof zaoget !== "undefined"',
        'sepzap.capability.invoke("x")',
        'zaoget.remind.schedule({})',
      ].join('\n'),
    }
    const out = rewriteLightAppHostGlobals(files)
    assert.match(out['main.js']!, /window\.sepzok\.capability/)
    assert.match(out['main.js']!, /window\.sepzok\.alert/)
    assert.match(out['main.js']!, /window\.sepzok\.ai/)
    assert.match(out['main.js']!, /window\.sepzok\.speech/)
    assert.match(out['main.js']!, /typeof sepzok !==/)
    assert.match(out['main.js']!, /sepzok\.capability\.invoke/)
    assert.match(out['main.js']!, /sepzok\.remind\.schedule/)
    assert.match(out['main.js']!, /'zaoget-llm'/)
    assert.doesNotMatch(out['main.js']!, /window\.zaoget\b/)
    assert.doesNotMatch(out['main.js']!, /window\.pocket\b/)
    assert.doesNotMatch(out['main.js']!, /(?<![\w-])zaoget(?![\w-])/)
    assert.doesNotMatch(out['main.js']!, /(?<![\w-])sepzap(?![\w-])/)
  })

  it('leaves pocketTest, bare pocket, and connection ids alone', () => {
    const body = [
      'window.pocketTest.run(async function () {})',
      'const pocket = window.sepzok',
      'pocket.items.push(1)',
      "invoke('zaoget-llm', 'chat')",
      "capability.invoke('sepzap-web', 'web_search')",
    ].join('\n')
    const out = rewriteLightAppHostGlobals({ 'main.js': body })
    assert.equal(out['main.js'], body)
  })

  it('skips non-text asset paths', () => {
    const png = 'window.zaoget.fake'
    const out = rewriteLightAppHostGlobals({
      'icon.png': png,
      'tone.mp3': 'zaoget',
      'main.js': 'window.zaoget.x()',
    })
    assert.equal(out['icon.png'], png)
    assert.equal(out['tone.mp3'], 'zaoget')
    assert.equal(out['main.js'], 'window.sepzok.x()')
  })

  it('detects whether rewrite is needed', () => {
    assert.equal(
      lightAppFilesNeedHostGlobalRewrite({
        'main.js': 'window.sepzok.ai.chat({})',
      }),
      false,
    )
    assert.equal(
      lightAppFilesNeedHostGlobalRewrite({
        'main.js': 'window.zaoget.ai.chat({})',
      }),
      true,
    )
    assert.equal(lightAppFilesNeedHostGlobalRewrite(null), false)
  })

  it('rewrites leftover sepzok.slm / sepzok-slm onto reply', () => {
    const body = [
      'window.sepzok.slm.chat({})',
      "sepzok.capability.invoke('sepzok-slm','chat_completions')",
      "invoke('pocket-slm','x')",
    ].join('\n')
    const out = rewriteLightAppHostGlobals({ 'main.js': body })
    assert.match(out['main.js']!, /window\.sepzok\.reply\.chat/)
    assert.match(out['main.js']!, /'sepzok-reply'/)
    assert.doesNotMatch(out['main.js']!, /sepzok\.slm/)
    assert.doesNotMatch(out['main.js']!, /sepzok-slm/)
    assert.doesNotMatch(out['main.js']!, /pocket-slm/)
  })
})
