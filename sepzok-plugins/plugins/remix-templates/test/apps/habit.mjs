const key = 'studio-habit.v1'
const today = '2026-04-18'
const beforeWindow = '2026-03-17'
const oldDate = '2024-02-29'
const cell = (date) => '#grid button[aria-label="' + date + '"]'
const name = (en) => en ? 'Lunchtime walk' : '午间散步'
const reading = (en) => en ? 'Read before bed' : '睡前阅读'
const readBook = (p) => p.evaluate((key) => JSON.parse(localStorage.getItem(key)), key)

async function checkLayout(p, assert, editing = false) {
  const controls = [
    '#add', ...(editing ? ['#name', '#save-name', '#cancel'] : ['#habits', '#rename']),
    '#mark', '#grid button:first-child', '#grid button:last-child',
  ]
  for (const [width, height] of [[320, 568], [360, 800], [210, 400]]) {
    await p.setViewportSize({ width, height })
    const result = await p.evaluate(({ controls, phone }) => {
      const page = document.documentElement
      const bad = controls.filter((selector) => {
        const el = document.querySelector(selector)
        const rect = el.getBoundingClientRect()
        if (rect.left < 0 || rect.right > innerWidth || !rect.width || !rect.height) return true
        return phone && (rect.top < 0 || rect.bottom > innerHeight ||
          !el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)))
      })
      return { x: page.scrollWidth - page.clientWidth, y: page.scrollHeight - page.clientHeight, bad }
    }, { controls, phone: width >= 320 })
    assert.equal(result.x, 0, 'Horizontal overflow at width ' + width)
    if (width >= 320) assert.equal(result.y, 0, 'Page scrolls on a phone at width ' + width)
    assert.deepEqual(result.bad, [], 'Unavailable controls at width ' + width)
  }
  await p.setViewportSize({ width: 360, height: 520 })
}

export async function exercise({ p, en, assert, click, fill, expect }) {
  // A local noon keeps the preview and its month boundary stable in either locale.
  await p.clock.setFixedTime(await p.evaluate(() => new Date(2026, 3, 18, 12).getTime()))
  await p.reload()
  assert.equal(await p.locator('#habits option:checked').innerText(), en ? 'Daily walk' : '每天散步')
  await checkLayout(p, assert)

  const legacy = { name: en ? 'Afternoon walk' : '午后散步', days: { [oldDate]: true, [beforeWindow]: true, '2026-04-17': true } }
  await p.evaluate(({ key, legacy }) => localStorage.setItem(key, JSON.stringify(legacy)), { key, legacy })
  await p.reload()
  assert.equal(await p.locator('#habits option:checked').innerText(), legacy.name)
  assert.equal(await p.locator('#grid button').count(), 28)
  assert.deepEqual(await readBook(p), legacy)
  assert.equal(await p.getAttribute(cell('2026-04-17'), 'aria-pressed'), 'true')
  await expect('#streak', '1')

  // A failed write keeps the old journal and gives the person a chance to retry.
  await p.evaluate(() => {
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError') }
    try { document.querySelector('#mark').click() } finally { Storage.prototype.setItem = original }
  })
  await expect('#notice', en ? 'Could not save' : '未能保存')
  assert.equal(await p.getAttribute('#mark', 'aria-pressed'), 'false')
  assert.deepEqual(await readBook(p), legacy)

  await click('#rename')
  await fill('#name', (en ? 'Long name ' : '很长的习惯名字').repeat(6).slice(0, 40))
  await checkLayout(p, assert, true)
  await click('#save-name')
  await checkLayout(p, assert)
  await click('#rename')
  await fill('#name', name(en))
  await p.press('#name', 'Enter')
  assert.deepEqual((await readBook(p)).habits[0], { ...legacy, name: name(en) })

  await click(cell('2026-04-17'))
  // The original six-day exercise, including a stamp on today.
  for (let i = 23; i <= 28; i++) await click('#grid button:nth-child(' + i + ')')
  await expect('#streak', '6')
  await click('#mark')
  await expect('#streak', '5')
  assert.equal(await p.getAttribute(cell(today), 'aria-pressed'), 'false')
  await click('#mark')
  for (const i of [1, 3, 4, 6, 8, 10, 11, 14, 16, 18, 20]) {
    await click('#grid button:nth-child(' + i + ')')
  }
  for (const date of ['2026-03-31', '2026-04-01']) {
    assert.equal(await p.getAttribute(cell(date), 'aria-pressed'), 'true')
  }
  await click(cell('2026-03-31'))
  assert.equal(await p.getAttribute(cell('2026-03-31'), 'aria-pressed'), 'false')
  await p.keyboard.press('Space')
  assert.equal(await p.getAttribute(cell('2026-03-31'), 'aria-pressed'), 'true')

  const first = (await readBook(p)).habits[0]
  await click('#add')
  assert.ok(await p.isDisabled('#mark'))
  assert.ok(await p.isDisabled(cell('2026-03-31')))
  await fill('#name', '   ')
  assert.ok(await p.isDisabled('#save-name'))
  await fill('#name', en ? 'Draft' : '草稿')
  await p.press('#name', 'Escape')
  assert.ok(await p.isEnabled('#mark'))
  assert.ok(await p.isEnabled(cell('2026-03-31')))
  assert.equal(await p.locator('#habits option').count(), 1)
  await click('#add')
  await fill('#name', en ? 'Reading' : '阅读')
  await click('#save-name')
  assert.equal(await p.locator('#grid button[aria-pressed=true]').count(), 0)
  await expect('#streak', '0')
  await click('#mark')
  await click(cell('2026-04-17'))
  await expect('#streak', '2')
  await click('#rename')
  await fill('#name', reading(en))
  await click('#save-name')
  await p.reload()
  assert.equal(await p.locator('#habits option:checked').innerText(), reading(en))
  await expect('#streak', '2')
  assert.deepEqual((await readBook(p)).habits[0], first)

  await p.selectOption('#habits', '0')
  assert.equal(await p.locator('#habits option:checked').innerText(), name(en))
  await expect('#streak', '6')
  await expect('#count', '17 / 28')
  await checkLayout(p, assert)
}

export async function reopened({ p, en, assert, expect }) {
  await expect('#streak', '6')
  assert.equal(await p.locator('#habits option:checked').innerText(), name(en))
  const saved = await readBook(p)
  assert.deepEqual(saved.habits[1], { name: reading(en), days: { [today]: true, '2026-04-17': true } })
  assert.equal(saved.habits[0].days[oldDate], true)
  assert.equal(saved.habits[0].days[beforeWindow], true)
}

export async function remix({ p, app, assert, click, expect }) {
  // Expand the calendar by a week. A formerly hidden legacy stamp becomes editable.
  const original = 'const visibleWeeks = 4'
  assert.ok(app['main.js'].includes(original))
  const saved = await readBook(p)
  app['main.js'] = app['main.js'].replace(original, 'const visibleWeeks = 5')
  await p.reload()
  assert.equal(await p.locator('#grid button').count(), 35)
  assert.equal(await p.getAttribute(cell(beforeWindow), 'aria-pressed'), 'true')
  await expect('#count', '18 / 35')
  await expect('#streak', '6')
  assert.deepEqual(await readBook(p), saved)
  await click(cell(beforeWindow))
  await expect('#count', '17 / 35')
  await p.reload()
  assert.equal(await p.getAttribute(cell(beforeWindow), 'aria-pressed'), 'false')
  const after = await readBook(p)
  const expected = structuredClone(saved)
  delete expected.habits[0].days[beforeWindow]
  assert.deepEqual(after, expected)

  await p.clock.install({ time: await p.evaluate(() => new Date(2026, 3, 18, 23, 59, 40).getTime()) })
  await p.reload()
  await p.clock.fastForward(21000)
  assert.equal(await p.getAttribute('#date', 'datetime'), '2026-04-19')
  assert.equal(await p.getAttribute('#mark', 'aria-pressed'), 'false')
  await expect('#streak', '6')
  assert.deepEqual(await readBook(p), expected)
}
