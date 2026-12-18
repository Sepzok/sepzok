// Run against a local dev host with POCKET_E2E_ORIGIN set. No model call.
import assert from 'node:assert/strict'
import test from 'node:test'
import { chromium } from 'playwright'
import { chatTimelineFlow } from './guided-docs/flows/chat-timeline/index.js'
import { resolveOrigin } from './guided-docs/origin.js'

test('rapid typing in an existing app survives wrapping and keyboard resize', async () => {
  const origin = resolveOrigin()
  const browser = await chromium.launch({ channel: process.env.POCKET_E2E_BROWSER_CHANNEL })
  try {
    const viewport = { width: 360, height: 640 }
    const page = await browser.newPage({ viewport, isMobile: true, hasTouch: true, locale: 'en-US' })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => {
      if (/Maximum update depth|React error #185|\[pocket\] boot render/.test(message.text())) {
        errors.push(message.text())
      }
    })
    await chatTimelineFlow('en').prepareState(page, null, { origin })
    const area = page.locator('.studio-create-sheet textarea:visible').first()
    await area.click()
    await page.setViewportSize({ width: 360, height: 378 })
    const text = 'Add a 15 second rest option. Run the UI tests and finish.'.repeat(3)
    await area.pressSequentially(text, { delay: 0 })
    await page.setViewportSize(viewport)
    assert.deepEqual(errors, [])
    assert.equal(await area.inputValue(), text)
  } finally {
    await browser.close()
  }
})
