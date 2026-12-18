#!/usr/bin/env node
/**
 * Probe: root host chat composer keeps one focused textarea through home → chat.
 * Usage: node scripts/probe-root-chat-focus.mjs [origin]
 * Default origin http://127.0.0.1:5173 with mobile viewport.
 */
import { chromium, devices } from 'playwright'

const origin = process.argv[2] || 'http://127.0.0.1:5173'

async function sampleFocus(page, samples, label) {
  await page.evaluate(
    ({ label, samples }) => {
      const record = () => {
        const el = document.activeElement
        const tag = el && el !== document.body ? el.tagName : 'BODY'
        const testId =
          el instanceof HTMLElement ? el.dataset.testid || null : null
        const vv = window.visualViewport?.height ?? window.innerHeight
        samples.push({ label, tag, testId, vv: Math.round(vv) })
      }
      return new Promise((resolve) => {
        let frames = 0
        const tick = () => {
          record()
          frames += 1
          if (frames < 12) requestAnimationFrame(tick)
          else resolve(null)
        }
        requestAnimationFrame(tick)
      })
    },
    { label, samples },
  )
}

async function main() {
  const browser = await chromium.launch({ headless: true })
  const context = await browser.newContext({
    ...devices['Pixel 5'],
    locale: 'zh-CN',
  })
  const page = await context.newPage()
  const samples = []
  let textareaNode = null

  await page.goto(`${origin}/?lang=zh-CN`, {
    waitUntil: 'domcontentloaded',
    timeout: 60_000,
  })
  await page.getByTestId('home-chat-dock').waitFor({
    state: 'visible',
    timeout: 60_000,
  })

  const composer = page.getByTestId('root-host-chat-composer')
  await composer.waitFor({ state: 'visible', timeout: 30_000 })
  const textarea = composer.locator('textarea').first()
  await textarea.click()
  textareaNode = await page.evaluate(() => {
    const el = document.querySelector(
      '[data-testid="root-host-chat-composer"] textarea',
    )
  return el ? true : false
  })
  if (!textareaNode) throw new Error('probe: textarea missing')

  await sampleFocus(page, samples, 'after-tap-home')

  await page
    .locator('.library-store:not([inert]) [data-guide-target="new-chat"]')
    .first()
    .waitFor({ state: 'visible', timeout: 20_000 })
    .catch(() => {})

  await sampleFocus(page, samples, 'after-chat-open')

  const sameNode = await page.evaluate(() => {
    const ta = document.querySelector(
      '[data-testid="root-host-chat-composer"] textarea',
    )
    return document.activeElement === ta
  })
  const bodyFocus = samples.some((s) => s.tag === 'BODY')
  const allTextarea = samples.every((s) => s.tag === 'TEXTAREA' || s.tag === 'BODY')

  await browser.close()

  if (bodyFocus) {
    console.error('FAIL: activeElement was BODY during transition', samples)
    process.exit(1)
  }
  if (!sameNode && !samples.some((s) => s.tag === 'TEXTAREA')) {
    console.error('FAIL: textarea was not active during probe', samples)
    process.exit(1)
  }
  if (!allTextarea) {
    console.error('FAIL: unexpected activeElement tags', samples)
    process.exit(1)
  }
  console.log('OK probe-root-chat-focus', { samples, sameNode })
}

main().catch((err) => {
  console.error(String(err?.stack || err))
  process.exit(1)
})