const key = 'studio-focus.v1'
const saved = p => p.evaluate(key => JSON.parse(localStorage.getItem(key)), key)
const minute = 60_000
const hour = 60 * minute

async function checkSizes(p, assert) {
  const original = p.viewportSize()
  for (const [width, height] of [[320, 568], [360, 800], [210, 400]]) {
    await p.setViewportSize({ width, height })
    const layout = await p.evaluate(() => {
      const page = document.documentElement
      const outside = [...document.querySelectorAll('main button, main input, #time, #week, #status')]
        .filter(el => el.getClientRects().length)
        .filter(el => {
          const rect = el.getBoundingClientRect()
          return rect.x < 0 || rect.right > innerWidth || (innerWidth >= 320 && rect.bottom > innerHeight)
        }).map(el => el.id || el.textContent)
      return { width: page.scrollWidth, height: page.scrollHeight, outside }
    })
    assert.equal(layout.width, width)
    if (width >= 320) assert.equal(layout.height, height)
    assert.deepEqual(layout.outside, [])
  }
  await p.setViewportSize(original)
}

async function setHidden(p, hidden) {
  await p.evaluate(hidden => {
    if (hidden) Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    else delete document.hidden
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
}

export async function exercise({ p, en, click, fill, expect, text, assert }) {
  await p.clock.install({ time: new Date('2026-06-10T09:00:00') })
  await p.clock.pauseAt(new Date('2026-06-10T09:01:00'))
  await p.reload()
  await checkSizes(p, assert)
  await click('#lengths button')
  await click('#start')
  await click('#start')
  await expect('#time', '15:')
  await expect('#start', en ? 'Resume' : '继续')
  await click('#reset')
  await expect('#time', '15:00')
  await click('#custom')
  assert.equal(await p.locator('#start:disabled, #reset:disabled').count(), 2)
  await checkSizes(p, assert)
  for (const value of ['0', '181', '2.5', '']) {
    await fill('#minutes', value)
    await click('#custom-form button[type=submit]')
    assert.equal(await p.locator('#minutes:invalid').count(), 1)
    assert.equal((await saved(p)).minutes, 15)
  }
  await fill('#minutes', '8')
  await click('#cancel')
  assert.equal(await p.locator('#start:enabled, #reset:enabled').count(), 2)
  await expect('#time', '15:00')
  await click('#custom')
  await fill('#minutes', '180')
  await click('#custom-form button[type=submit]')
  await expect('#time', '180:00')
  await checkSizes(p, assert)
  await click('#custom')
  await fill('#minutes', '1')
  await p.keyboard.press('Enter')
  await expect('#time', '1:00')

  await p.evaluate(() => {
    const originalSet = window.setTimeout
    const originalClear = window.clearTimeout
    const originalWrite = Storage.prototype.setItem
    const pending = new Set()
    window.probe = { pending, writes: 0, announcements: 0 }
    const observer = new MutationObserver(() => window.probe.announcements++)
    observer.observe(document.getElementById('status'), { childList: true })
    window.setTimeout = (fn, ms, ...args) => {
      const id = originalSet(() => { pending.delete(id); fn(...args) }, ms)
      pending.add(id)
      return id
    }
    window.clearTimeout = id => { pending.delete(id); originalClear(id) }
    Storage.prototype.setItem = function (...args) {
      if (window.probe.rejectWrite) throw new DOMException('Storage full', 'QuotaExceededError')
      window.probe.writes++
      return originalWrite.apply(this, args)
    }
  })
  await click('#start')
  assert.equal(await p.locator('#reset:disabled, #custom:disabled, #lengths button:disabled').count(), 5)
  await p.evaluate(() => document.getElementById('reset').click())
  const running = await saved(p)
  const announcements = await p.evaluate(() => window.probe.announcements)
  await p.clock.runFor(3000)
  assert.equal(await p.evaluate(() => window.probe.announcements), announcements)
  await expect('#time', '0:57')
  assert.deepEqual(await saved(p), running)
  assert.equal(await p.evaluate(() => window.probe.writes), 1)
  await setHidden(p, true)
  assert.equal(await p.evaluate(() => window.probe.pending.size), 0)
  await p.clock.fastForward(2 * minute)
  assert.deepEqual(await saved(p), running)
  await p.evaluate(() => { window.probe.rejectWrite = true })
  await setHidden(p, false)
  await expect('#action', en ? 'Retry save' : '重新保存')
  assert.equal(await text('#count'), '0')
  assert.equal(await p.evaluate(() => window.probe.pending.size), 0)
  await checkSizes(p, assert)
  await p.evaluate(() => { window.probe.rejectWrite = false })
  await click('#start')
  await expect('#count', '1')
  await expect('#status', en ? 'Complete' : '已完成')
  await setHidden(p, false)
  assert.equal(await p.evaluate(() => window.probe.writes), 2)
  await p.reload()
  assert.equal(await text('#count'), '1')

  // Build the preview history by actually starting and finishing sessions.
  const finishOne = async () => {
    await click('#start')
    await p.clock.fastForward(minute)
    await expect('#time', '0:00')
  }
  await finishOne()
  await p.clock.fastForward(24 * hour)
  assert.equal(await text('#count'), '0')
  const counts = [1, 0, 3, 2, 1, 2]
  for (const [index, count] of counts.entries()) {
    if (index) await p.clock.fastForward(24 * hour)
    for (let n = 0; n < count; n++) await finishOne()
  }
  assert.deepEqual(await p.locator('#week b').allTextContents(), ['2', '1', '0', '3', '2', '1', '2'])
  await click('#lengths [data-minutes="25"]')
  await click('#start')
  await p.clock.fastForward(7 * minute + 18_000)
  await click('#start')
  await expect('#time', '17:42')
  await p.clock.fastForward(minute)
  await expect('#time', '17:42')
  await checkSizes(p, assert)
  await p.reload()
  await expect('#start', en ? 'Resume' : '继续')
  await click('#start')
  await expect('#status', en ? 'In focus' : '专注中')
  await checkSizes(p, assert)
}

export async function reopened({ p, en, text, expect, assert }) {
  await expect('#time', '17:42')
  assert.equal(await text('#count'), '2')
  // Original v1 shape: no pause flag. Finish yesterday, exactly once across reopens.
  await p.evaluate(key => localStorage.setItem(key, JSON.stringify({
    minutes: 15, remaining: 900, end: Date.now() - 86400000, history: {},
  })), key)
  await p.reload()
  assert.equal(await text('#count'), '0')
  assert.deepEqual(Object.values((await saved(p)).history), [1])
  assert.equal(await p.locator('#week li:nth-last-child(2) b').innerText(), '1')
  await p.reload()
  assert.deepEqual(Object.values((await saved(p)).history), [1])

  await p.evaluate(key => {
    const old = JSON.parse(localStorage.getItem(key))
    localStorage.setItem(key, JSON.stringify({ minutes: 15, remaining: 390, end: 0, history: old.history }))
  }, key)
  await p.reload()
  await expect('#time', '6:30')
  await expect('#start', en ? 'Resume' : '继续')
}

export async function remix({ p, app, click, expect, assert }) {
  const before = await saved(p)
  const old = 'const presets = [15, 25, 45]'
  assert.ok(app['main.js'].includes(old))
  app['main.js'] = app['main.js'].replace(old, 'const presets = [5, 15, 25, 45]')
  await p.reload()
  assert.deepEqual(await saved(p), before)
  await expect('#time', '6:30')
  await click('#start')
  await p.clock.fastForward(2000)
  await click('#start')
  await expect('#time', '6:28')
  await click('#lengths [data-minutes="5"]')
  await expect('#time', '5:00')
  await p.reload()
  await expect('#time', '5:00')
  assert.deepEqual((await saved(p)).history, before.history)
  assert.equal(await p.locator('#lengths [data-minutes="5"][aria-pressed="true"]').count(), 1)
}
