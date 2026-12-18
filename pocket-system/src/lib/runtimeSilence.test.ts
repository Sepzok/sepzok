import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildRuntimeDocument } from './runtime.ts'
import { HIDDEN_FRAME_SILENCE_SCRIPT } from './runtimeSilence.ts'

const files = { 'index.html': '<!doctype html><html><head></head><body>x</body></html>' }

describe('hidden agent frames are silent', () => {
  it('silences audio, media, and speech in check / test / interact frames', () => {
    for (const options of [
      { observeConsole: true },
      { testHarness: true },
      { interactHarness: true },
    ]) {
      const { srcdoc } = buildRuntimeDocument(files, 'index.html', options)
      assert.ok(srcdoc.includes(HIDDEN_FRAME_SILENCE_SCRIPT))
    }
  })

  it('leaves the visible preview and the run frame audible', () => {
    const { srcdoc } = buildRuntimeDocument(files, 'index.html', {})
    assert.equal(srcdoc.includes('__sepzokSilenced'), false)
  })
})
