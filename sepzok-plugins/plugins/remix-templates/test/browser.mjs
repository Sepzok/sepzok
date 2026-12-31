// Pass the directory exported by promoEndToEnd.test.ts. Never invoke a provider.
import { createRequire } from 'node:module'
import { parseArgs } from 'node:util'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { authored } from '../web/collection.ts'
import * as trip from './apps/trip.mjs'
import * as three from './apps/three.mjs'
import * as palette from './apps/palette.mjs'
import * as draw from './apps/draw.mjs'
import * as habit from './apps/habit.mjs'
import * as reading from './apps/reading.mjs'
import * as memory from './apps/memory.mjs'
import * as wheel from './apps/wheel.mjs'
import * as sip from './apps/sip.mjs'
import * as focus from './apps/focus.mjs'
import * as score from './apps/score.mjs'

const cases = {
  'studio-trip': trip,
  'studio-three': three,
  'studio-draw': draw,
  'studio-palette': palette,
  'studio-habit': habit,
  'studio-reading': reading,
  'studio-memory': memory,
  'studio-wheel': wheel,
  'studio-sip': sip,
  'studio-focus': focus,
  'studio-score': score,
}

const { chromium } = createRequire(import.meta.url)('playwright')
const dir = process.env.REMIX_EXPORT_DIR
const { values } = parseArgs({ options: { only: { type: 'string' }, shots: { type: 'boolean' } } })
const selected = values.only
const files = readdirSync(dir).filter((f) => /^(studio-|promo-).*-(en|zh-CN)\.json$/.test(f))
if (selected !== undefined) assert.ok(Object.hasOwn(cases, selected), 'Unknown standalone template: ' + selected)
const targets = selected ? ['en', 'zh-CN'].map((lang) => selected + '-' + lang + '.json') : files
assert.equal(targets.length, selected ? 2 : 48)
for (const name of targets) assert.ok(files.includes(name), 'Missing replay: ' + name)
// Check both empty and populated screens. Capture the last viewport at its native ratio.
const phoneSizes = [[320, 568], [360, 720], [360, 800], [390, 844], [412, 915], [360, 780]]
async function checkPhone(p) {
  for (const [width, height] of phoneSizes) {
    await p.setViewportSize({ width, height })
    const size = await p.evaluate(() => [
      document.documentElement.scrollWidth, document.documentElement.scrollHeight,
    ])
    assert.deepEqual(size, [width, height], 'Page overflows ' + width + '×' + height + ' at ' + size.join('×'))
  }
}
const previews = new Map()
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const shots = fileURLToPath(new URL('../web/shots/', import.meta.url))
let passed = 0
for (const file of targets) {
  const app = JSON.parse(readFileSync(join(dir, file), 'utf8'))
  const p = await browser.newPage({
    viewport: { width: 360, height: 520 },
    locale: file.includes('-en.') ? 'en-US' : 'zh-CN',
  })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname.slice(1)
    if (url.origin !== 'https://template.test' || !(path in app)) return route.abort()
    await route.fulfill({
      body: app[path],
      contentType: path.endsWith('.js')
        ? 'application/javascript'
        : path.endsWith('.css')
          ? 'text/css'
          : 'text/html; charset=utf-8',
    })
  })
  p.setDefaultTimeout(5000)
  const en = file.includes('-en.'),
    click = (s) => p.click(s),
    fill = (s, v) => p.fill(s, v),
    text = (s) => p.innerText(s)
  const id = file.replace(/-(en|zh-CN).json$/, '')
  const expect = async (s, v) =>
    assert.ok((await text(s)).includes(v), s + ' expected ' + v + ' got ' + (await text(s)))
  try {
    await p.goto('https://template.test/index.html')
    assert.deepEqual(errors, [])
    const checkPreview = async () => {
      if (!id.startsWith('studio-')) return
      await p.setViewportSize({ width: 210, height: 400 })
      const overflow = await p.evaluate(() =>
        [...document.querySelectorAll('main, section, .row, .between, section > div')]
          .filter((el) =>
            el.getBoundingClientRect().right > innerWidth + 1 ||
            (getComputedStyle(el).overflowX === 'visible' && el.scrollWidth > el.clientWidth + 2),
          )
          .map((el) => el.id || el.className || el.tagName),
      )
      assert.deepEqual(overflow, [], 'Studio preview overflow: ' + overflow.join(', '))
      await p.setViewportSize({ width: 360, height: 520 })
    }
    await checkPreview()
    const scenario = cases[id]
    const tools = { p, en, click, fill, text, expect, assert, app }
    if (scenario) {
      await checkPhone(p)
      await scenario.exercise(tools)
    } else switch (id) {
      case 'studio-days':
        await fill('#title', en ? 'Beach holiday' : '海边假期')
        await click('#form button')
        await expect('#days', '7')
        break
      case 'studio-split':
        await fill('#bill', '100')
        await p.keyboard.press('Tab')
        await expect('#shares', '33.34')
        break
      case 'studio-mood':
        await click('#faces button:nth-child(4)')
        await fill('#note', en ? 'Sunlight through the trees' : '阳光透过树梢')
        await click('#save')
        await expect('#past', en ? 'Sunlight' : '阳光')
        break
      case 'studio-scale':
        await p.focus('#guests')
        await p.keyboard.press('ArrowRight')
        await expect('#result', '300 g')
        break
      case 'studio-cards':
        await click('#flip')
        await expect('#flip', en ? 'Hello' : 'ocean')
        await click('#got')
        await expect('#progress', '1 / 3')
        break
      case 'studio-math': {
        const [a, b] = (await text('#question')).split(' × ').map(Number)
        await p
          .locator('#keys button')
          .getByText(String(a * b), { exact: true })
          .first()
          .click()
        await expect('#review', en ? 'Correct' : '答对')
        break
      }
      case 'studio-goal':
        await fill('#cash', '450')
        await click('#add button')
        await expect('#left', '550')
        break
      case 'studio-shift':
        await fill('#start', '21:00')
        await fill('#end', '06:00')
        await click('#form button')
        await expect('#total', '8 h')
        break
      case 'studio-breathe':
        await click('#start')
        await p.waitForTimeout(1200)
        await click('#start')
        await expect('#time', '59')
        break
      case 'promo-s1-rest':
        await click('#mainBtn')
        await click('#mainBtn')
        await click('#resetBtn')
        break
      case 'promo-s2-whack':
        if (en) {
          await click('#btn-starter')
          await click('#btn-start')
        } else await click('#startBtn')
        await p.waitForTimeout(450)
        break
      case 'promo-s3-ledger':
        if (en) await click('#addBtn')
        await fill(en ? '#amountInput' : '#amount', '126')
        await click('#saveBtn')
        await expect('body', '126')
        break
      case 'promo-s4-list':
        await fill(en ? '#nameInput' : '#add-name', en ? 'Bread' : '面包')
        await click(en ? '#addBtn' : '#add-form button')
        await expect('#list', en ? 'Bread' : '面包')
        break
      default:
        throw Error(id)
    }
    assert.deepEqual(errors, [])
    await p.evaluate(() => {
      document.activeElement.blur()
      window.scrollTo(0, 0)
    })
    await checkPreview()
    if (scenario) await checkPhone(p)
    // Let the final viewport paint before capturing the phone preview.
    if (id === 'studio-three' || id === 'studio-trip' || id === 'studio-palette') {
      await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    }
    if (values.shots) previews.set(file, await p.screenshot({ type: 'jpeg', quality: 85 }))
    if (scenario) {
      const jpeg = previews.get(file) ?? readFileSync(join(shots, file.replace('.json', '.jpg')))
      const actual = await p.evaluate(async (data) => {
        const image = new Image()
        image.src = 'data:image/jpeg;base64,' + data
        await image.decode()
        return [image.naturalWidth, image.naturalHeight]
      }, jpeg.toString('base64'))
      assert.deepEqual(actual, [360, authored.find((row) => row.replayId === id).shotHeight])
      assert.deepEqual(actual, phoneSizes.at(-1))
    }
    const saved = await p.evaluate(() => JSON.stringify(localStorage))
    // Make an actual one-file feature change in the exported app and reopen it.
    // The new large-text control must work alongside the app's existing UI.
    app['main.js'] += `
;(() => {
  const control = document.createElement('button')
  control.id = 'larger-type'
  control.textContent = 'A+'
  control.style.cssText = 'position:fixed;top:2px;right:2px;z-index:2147483647'
  control.onclick = () => {
    document.documentElement.style.fontSize = '22px'
    document.body.style.fontSize = '22px'
  }
  document.body.append(control)
})()`
    await p.setViewportSize({ width: 320, height: 600 })
    await p.reload()
    await click('#larger-type')
    assert.equal(await p.evaluate(() => getComputedStyle(document.body).fontSize), '22px')
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 320)
    if (id.startsWith('studio-'))
      assert.equal(await p.evaluate(() => JSON.stringify(localStorage)), saved)
    await scenario?.reopened?.(tools)
    if (id === 'studio-goal') await expect('#sum', '450')
    if (id === 'studio-shift') await expect('#total', '8 h')
    if (id === 'promo-s4-list') await expect('#list', en ? 'Bread' : '面包')
    if (id === 'promo-s3-ledger') await expect('body', '126')
    await scenario?.remix?.(tools)
    assert.deepEqual(errors, [])
    passed++
  } catch (err) {
    console.error(file, err.message.slice(0, 260), errors)
  } finally {
    await p.close()
  }
}
await browser.close()
console.log('Browser cases passed:', passed)
assert.equal(passed, targets.length)
// Keep existing catalog previews intact when any scenario fails.
for (const [name, data] of previews) writeFileSync(join(shots, name.replace('.json', '.jpg')), data)
