import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  BUSY_MAIN_THREAD_HINT,
  DEFAULT_EVAL_TIMEOUT_MS,
  cdpValue,
  evalTimeoutMs,
  formatEvalOutput,
  isImeKeyboardUrl,
  isLivePreviewFrameUrl,
  isStudioToolHostUrl,
  pickDefaultContextIdForFrame,
  pickLiveEntryFrameId,
  pickLivePreviewPages,
  pickRunnerFrameId,
  pickWebviewPages,
  raceTimeout,
  timeoutError,
  wantRunnerFrame,
} from './webview-cdp.mjs'

const here = dirname(fileURLToPath(import.meta.url))

describe('webview-cdp', () => {
  it('prints a JSON line for undefined so empty stdout is not a fake success', () => {
    assert.equal(formatEvalOutput(undefined), 'null')
    assert.equal(formatEvalOutput({ a: 1 }), '{"a":1}')
    assert.equal(formatEvalOutput('plain'), 'plain')
  })

  it('rejects an evaluate reply with no result instead of returning undefined', () => {
    assert.throws(() => cdpValue({ id: 1 }), /empty-cdp-result/)
    assert.throws(() => cdpValue({ result: {} }), /empty-cdp-result/)
    assert.equal(cdpValue({ result: { result: { value: 2 } } }), 2)
  })

  it('reads WEBVIEW_EVAL_TIMEOUT_MS and keeps a hard default', () => {
    assert.equal(evalTimeoutMs({}), DEFAULT_EVAL_TIMEOUT_MS)
    assert.equal(evalTimeoutMs({ WEBVIEW_EVAL_TIMEOUT_MS: '4000' }), 4000)
    assert.equal(evalTimeoutMs({ WEBVIEW_EVAL_TIMEOUT_MS: 'nope' }), DEFAULT_EVAL_TIMEOUT_MS)
  })

  it('timeout error names first-run TTS and the emulator ready command', () => {
    const err = timeoutError(6000)
    assert.match(err.message, /cdp-timeout 6000ms/)
    assert.match(err.message, /npm run emu:cdp -- ready/)
    assert.match(BUSY_MAIN_THREAD_HINT, /speakFirstRunLine/)
    assert.match(BUSY_MAIN_THREAD_HINT, /-no-audio/)
  })

  it('default CDP page skips the Studio tool WebView', () => {
    const studio = {
      type: 'page',
      url: 'https://appassets.androidplatform.net/index.html?studioToolHost=1',
    }
    const host = {
      type: 'page',
      url: 'https://appassets.androidplatform.net/index.html',
    }
    assert.equal(isStudioToolHostUrl(studio.url), true)
    assert.equal(isStudioToolHostUrl(host.url), false)
    assert.deepEqual(pickWebviewPages([studio, host], {}), [host])
    assert.deepEqual(pickWebviewPages([studio, host], { WEBVIEW_TARGET: '0' }), [studio])
    assert.deepEqual(pickWebviewPages([studio], {}), [studio])
  })

  it('default CDP page skips the claimed IME keyboard WebView', () => {
    const ime = {
      type: 'page',
      url: 'https://ime.pocket.runtime/',
    }
    const host = {
      type: 'page',
      url: 'https://appassets.androidplatform.net/index.html',
    }
    assert.equal(isImeKeyboardUrl(ime.url), true)
    assert.equal(isImeKeyboardUrl(host.url), false)
    assert.deepEqual(pickWebviewPages([ime, host], {}), [host])
    assert.deepEqual(pickWebviewPages([ime], {}), [])
  })

  it('default CDP page skips the native live preview overlay', () => {
    const preview = {
      type: 'page',
      url: 'https://appassets.androidplatform.net/preview-frame?entry=index.html&w=390&h=844&bezel=1',
    }
    const host = {
      type: 'page',
      url: 'https://appassets.androidplatform.net/index.html',
    }
    assert.equal(isLivePreviewFrameUrl(preview.url), true)
    assert.equal(isLivePreviewFrameUrl(host.url), false)
    assert.deepEqual(pickWebviewPages([preview, host], {}), [host])
    assert.deepEqual(pickWebviewPages([preview], {}), [])
    assert.deepEqual(pickLivePreviewPages([preview, host]), [preview])
    assert.deepEqual(pickLivePreviewPages([host]), [])
  })

  it('WEBVIEW_FRAME selects the sandboxed srcdoc runner', () => {
    assert.equal(wantRunnerFrame({}), false)
    assert.equal(wantRunnerFrame({ WEBVIEW_FRAME: '1' }), true)
    assert.equal(wantRunnerFrame({ WEBVIEW_FRAME: 'runner' }), true)
    assert.equal(
      pickRunnerFrameId({
        frameTree: {
          frame: { id: 'main' },
          childFrames: [{ frame: { id: 'app', url: 'about:srcdoc' } }],
        },
      }),
      'app',
    )
    assert.equal(
      pickLiveEntryFrameId({
        frameTree: {
          frame: { id: 'preview' },
          childFrames: [
            {
              frame: {
                id: 'live',
                url: 'https://appassets.androidplatform.net/live/index.html',
              },
            },
          ],
        },
      }),
      'live',
    )
    assert.equal(
      pickDefaultContextIdForFrame(
        [
          {
            method: 'Runtime.executionContextCreated',
            params: {
              context: { id: 2, auxData: { frameId: 'app', isDefault: true } },
            },
          },
        ],
        'app',
      ),
      2,
    )
  })

  it('webview-eval default path uses pickWebviewPages', () => {
    const src = readFileSync(join(here, '../webview-eval.mjs'), 'utf8')
    assert.match(src, /pickWebviewPages\(pages, process\.env\)/)
    assert.match(src, /wantRunnerFrame/)
    assert.match(src, /WEBVIEW_FRAME/)
    assert.doesNotMatch(
      src,
      /wantIdxRaw != null && wantIdxRaw !== ''/,
    )
  })

  it('raceTimeout closes and rejects instead of hanging a second send', async () => {
    let closed = false
    const hanging = new Promise(() => {})
    await assert.rejects(
      () => raceTimeout(hanging, 20, () => { closed = true }),
      /cdp-timeout 20ms/,
    )
    assert.equal(closed, true)
  })

  it('forbids Playwright connectOverCDP as the WebView path', () => {
    const evalSrc = readFileSync(join(here, '../webview-eval.mjs'), 'utf8')
    assert.match(evalSrc, /connectOverCDP/)
    assert.match(evalSrc, /Browser context management is not supported/)
    assert.match(evalSrc, /Zero-dependency/)
    assert.doesNotMatch(evalSrc, /chromium\.connectOverCDP\(/)
  })
})
