import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { existsSync } from 'node:fs'

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..')

/**
 * Load Playwright from e2e/ (product root does not depend on it).
 * @returns {import('playwright').ChromiumBrowserType}
 */
export function loadChromium() {
  const e2ePkg = join(REPO_ROOT, 'e2e/package.json')
  if (!existsSync(e2ePkg)) {
    throw new Error('playwright missing — e2e/package.json not found')
  }
  const require = createRequire(e2ePkg)
  try {
    const pw = require('playwright')
    if (!pw?.chromium) throw new Error('no chromium export')
    return pw.chromium
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    throw new Error(
      `playwright missing — run npm install in e2e/ (${msg})`,
    )
  }
}

/**
 * Run a sandboxed srcdoc in system Chrome and collect sepzok-runtime errors
 * (same contract as runPreviewCheck's iframe path).
 * @param {string} srcdoc
 * @param {number} waitMs
 */
export async function runPreviewSrcdocInChrome(srcdoc, waitMs) {
  const chromium = loadChromium()
  let browser
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    throw new Error(`Chrome launch failed: ${msg}`)
  }
  try {
    const page = await browser.newPage()
    // setContent stays on about:blank. Current Chrome crashes srcdoc iframes there
    // (SiteInstanceImpl has_site_). A data-URL parent has a site.
    await page.goto(
      'data:text/html;charset=utf-8,' +
        encodeURIComponent('<!doctype html><title>sepzok-data-verify</title><body></body>'),
    )
    const result = await page.evaluate(
      async ({ doc, ms }) => {
        const EARLY_EXIT_DEBOUNCE_MS = 80
        const collected = []
        let settled = false
        let earlyTimer
        let settleTimer

        const iframe = document.createElement('iframe')
        iframe.setAttribute(
          'sandbox',
          'allow-scripts allow-forms allow-modals allow-popups',
        )
        iframe.setAttribute('aria-hidden', 'true')
        iframe.title = 'pocket-preview-check'
        iframe.style.cssText =
          'position:fixed;left:-9999px;top:0;width:320px;height:480px;opacity:0;pointer-events:none;border:0'

        const partition = (payloads) => {
          const errors = []
          const consoles = []
          for (const p of payloads) {
            if (p.type === 'console') consoles.push(p)
            else errors.push(p)
          }
          return { errors, consoles: consoles.slice(-30) }
        }

        return await new Promise((resolve) => {
          const finish = () => {
            if (settled) return
            settled = true
            window.clearTimeout(earlyTimer)
            window.clearTimeout(settleTimer)
            window.removeEventListener('message', onMessage)
            iframe.remove()
            const { errors, consoles } = partition(collected)
            resolve({
              ok: errors.length === 0,
              waitMs: ms,
              errors,
              consoles,
            })
          }

          const onMessage = (event) => {
            if (iframe.contentWindow && event.source !== iframe.contentWindow) {
              return
            }
            const data = event.data
            if (
              !data ||
              typeof data !== 'object' ||
              data.source !== 'sepzok-runtime' ||
              !data.payload?.message
            ) {
              return
            }
            collected.push(data.payload)
            if (data.payload.type !== 'console') {
              window.clearTimeout(earlyTimer)
              earlyTimer = window.setTimeout(finish, EARLY_EXIT_DEBOUNCE_MS)
            }
          }

          window.addEventListener('message', onMessage)
          document.body.appendChild(iframe)
          iframe.srcdoc = doc
          settleTimer = window.setTimeout(finish, ms)
        })
      },
      { doc: srcdoc, ms: waitMs },
    )
    return result
  } finally {
    await browser.close().catch(() => {})
  }
}

/**
 * Run app-test srcdoc in Chrome; wait for suyzoy-test / legacy done message.
 * Stub capability: reply error so tests that need fixtures fail honestly.
 * @param {string} srcdoc
 * @param {number} waitMs
 * @param {'ui' | 'unit'} suiteLabel
 */
export async function runAppTestSrcdocInChrome(srcdoc, waitMs, suiteLabel) {
  const chromium = loadChromium()
  let browser
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    throw new Error(`Chrome launch failed: ${msg}`)
  }
  try {
    const page = await browser.newPage()
    await page.goto(
      'data:text/html;charset=utf-8,' +
        encodeURIComponent(
          '<!doctype html><title>sepzok-data-verify-test</title><body></body>',
        ),
    )
    const result = await page.evaluate(
      async ({ doc, ms, label }) => {
        let settled = false
        let settleTimer
        const runtimeErrors = []

        const iframe = document.createElement('iframe')
        iframe.setAttribute(
          'sandbox',
          'allow-scripts allow-forms allow-modals allow-popups',
        )
        iframe.setAttribute('aria-hidden', 'true')
        iframe.title = 'pocket-app-tests'
        // Keep opacity:1 so layout / timers behave; park off-screen.
        iframe.style.cssText =
          'position:fixed;left:-9999px;top:0;width:320px;height:480px;opacity:1;pointer-events:none;border:0'

        const isTestSource = (source) =>
          source === 'suyzoy-test' ||
          source === 'sepzap-test' ||
          source === 'zaoget-test' ||
          source === 'pocket-test'

        return await new Promise((resolve) => {
          const finish = (partial) => {
            if (settled) return
            settled = true
            window.clearTimeout(settleTimer)
            window.removeEventListener('message', onMessage)
            iframe.remove()
            resolve({
              ok: false,
              waitMs: ms,
              suite: label,
              capabilityMode: 'stub',
              results: [],
              screenshots: [],
              runtimeErrors,
              ...partial,
            })
          }

          const onMessage = (event) => {
            if (iframe.contentWindow && event.source !== iframe.contentWindow) {
              return
            }
            const data = event.data
            if (!data || typeof data !== 'object') return

            if (
              data.source === 'sepzok-runtime' &&
              data.payload?.message &&
              data.payload.type !== 'console'
            ) {
              runtimeErrors.push(String(data.payload.message))
              return
            }

            if (
              data.type === 'capability' ||
              data.type === 'capability_stream'
            ) {
              try {
                event.source?.postMessage?.(
                  {
                    source: 'sepzok-host',
                    type: 'capability_result',
                    id: data.id,
                    ok: false,
                    error: 'sepzok-data verify: capability stub only — use fixtures or Studio',
                  },
                  '*',
                )
              } catch {
                /* ignore */
              }
              return
            }

            if (!isTestSource(data.source)) return
            if (data.type === 'screenshot') return
            if (data.type !== 'done' || !data.payload) return
            const payload = data.payload
            const results = Array.isArray(payload.results) ? payload.results : []
            const screenshots = Array.isArray(payload.screenshots)
              ? payload.screenshots
              : []
            finish({
              ok: Boolean(payload.ok) && runtimeErrors.length === 0,
              results,
              screenshots,
              runtimeErrors,
            })
          }

          window.addEventListener('message', onMessage)
          document.body.appendChild(iframe)
          iframe.srcdoc = doc
          settleTimer = window.setTimeout(() => {
            finish({
              ok: false,
              message: 'app test timed out (no done message)',
              results: [
                {
                  ok: false,
                  name: 'timeout',
                  detail: 'app test timed out (no done message)',
                },
              ],
            })
          }, ms)
        })
      },
      { doc: srcdoc, ms: waitMs, label: suiteLabel },
    )
    return result
  } finally {
    await browser.close().catch(() => {})
  }
}

export { REPO_ROOT as VERIFY_REPO_ROOT }
