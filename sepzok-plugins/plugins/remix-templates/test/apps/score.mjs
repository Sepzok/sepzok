const key = 'studio-score.v1'
const storage = (p) => p.evaluate((key) => JSON.parse(localStorage.getItem(key)), key)
const names = (en) => en ? ['Kingfishers', 'Red Foxes'] : ['翠鸟队', '赤狐队']

async function scorePoints(click, left, right) {
  for (let i = 0; i < left; i++) await click('#left')
  for (let i = 0; i < right; i++) await click('#right')
}

async function checkLayout(p, assert) {
  const original = p.viewportSize()
  for (const [width, height] of [[320, 568], [360, 800], [210, 400]]) {
    await p.setViewportSize({ width, height })
    const box = await p.evaluate(() => {
      const root = document.documentElement
      const controls = ['a', 'b', 'left', 'right', 'undo', 'new', 'swap', 'show-history']
      const outside = controls.filter(id => {
        const el = document.getElementById(id)
        const r = el.getBoundingClientRect()
        return !r.width || !r.height || r.x < 0 || r.y < 0 || r.right > innerWidth ||
          (innerWidth >= 320 && (r.bottom > innerHeight ||
            !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))))
      })
      return { width: root.scrollWidth, height: root.scrollHeight, outside }
    })
    assert.equal(box.width, width)
    if (width >= 320) assert.equal(box.height, height)
    assert.deepEqual(box.outside, [])
  }
  await p.setViewportSize(original)
}

async function rename(p, fill, id, value) {
  await fill(id, value)
  await p.keyboard.press('Enter')
}

export async function exercise({ p, en, click, fill, expect, assert }) {
  const [home, away] = names(en)
  await checkLayout(p, assert)
  assert.equal(await p.isDisabled('#new'), true)
  assert.equal(await p.isDisabled('#undo'), true)
  await rename(p, fill, '#a', home)
  await rename(p, fill, '#b', away)
  await scorePoints(click, 11, 9)
  await click('#new')
  await expect('#round', '02')
  await expect('#recent', '11 – 9')

  await click('#swap')
  await p.reload()
  assert.equal(await p.inputValue('#a'), away)
  assert.equal(await p.inputValue('#b'), home)
  await scorePoints(click, 11, 8)
  await click('#new')
  await p.reload()
  await click('#undo')
  assert.equal(await p.textContent('#left'), '11')
  assert.equal(await p.textContent('#right'), '8')
  await expect('#round', '02')
  await click('#new')
  await expect('#round', '03')
  await click('#show-history')
  await expect('#history .result:first-child', '8 – 11')
  assert.deepEqual(await p.locator('#history .result:first-child .name').allTextContents(), [home, away])
  await p.keyboard.press('Escape')
  assert.equal(await p.locator('#log').isVisible(), false)

  // Score and edit the canonical away team from the left side.
  await rename(p, fill, '#a', away + ' 2')
  await click('#left')
  await click('#swap')
  assert.equal(await p.inputValue('#b'), away + ' 2')
  assert.equal(await p.textContent('#right'), '1')
  await click('#undo')
  await rename(p, fill, '#b', away)
  await fill('#a', ' ')
  await p.keyboard.press('Enter')
  assert.equal(await p.inputValue('#a'), home)

  // Original replay checks: 5–2, undo to 5–1, then reopen and score again.
  for (let i = 0; i < 5; i++) await click('#left')
  await click('#right')
  await click('#right')
  await click('#undo')
  await expect('#right', '1')
  // Play out a close rally for the catalog preview.
  for (let i = 0; i < 4; i++) await click('#undo')
  for (const side of ['right', 'left', 'right', 'left', 'right', 'right', 'left']) {
    await click('#' + side)
  }
  assert.equal(await p.textContent('#left'), '5')
  assert.equal(await p.textContent('#right'), '4')
  await p.emulateMedia({ forcedColors: 'active' })
  await click('#right')
  const number = p.locator('#right .digit-text')
  assert.equal(await number.textContent(), '5')
  assert.equal(await number.evaluate(el => getComputedStyle(el).clipPath), 'none')
  assert.equal(await p.locator('#right .digits').isVisible(), false)
  await click('#undo')
  await p.emulateMedia({ forcedColors: 'none' })
  await checkLayout(p, assert)
}

export async function reopened({ p, en, click, expect, assert }) {
  await expect('#left', '5')
  await click('#left')
  await expect('#left', '6')
  assert.deepEqual(await p.locator('.team input').evaluateAll(inputs => inputs.map(i => i.value)), names(en))
  assert.equal(await p.locator('#recent .result').count(), 2)

  // Exact v1 shape, including free-form results with digits and HTML-like names.
  const legacy = {
    a: 'Blue <B> 12', b: 'Red & Co',
    points: [0, 1, 0],
    history: Array.from({ length: 10 }, (_, i) => 'Blue <B> 12 ' + (20 - i) + ' : 8 Red & Co'),
  }
  await p.evaluate(({ key, legacy }) => localStorage.setItem(key, JSON.stringify(legacy)), { key, legacy })
  await p.reload()
  assert.deepEqual(await storage(p), legacy)
  assert.equal(await p.textContent('#left'), '2')
  await expect('#round', '11')
  await click('#show-history')
  assert.deepEqual(await p.locator('#history .legacy').allTextContents(), legacy.history)
  const viewport = p.viewportSize()
  await p.setViewportSize({ width: 210, height: 400 })
  const log = p.locator('#log')
  assert.equal(await log.evaluate(el => el.scrollWidth <= el.clientWidth), true)
  await p.locator('#history .result:last-child').scrollIntoViewIfNeeded()
  const closeButton = p.locator('#close-log')
  assert.equal(await closeButton.evaluate(el => {
    const rect = el.getBoundingClientRect()
    return el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
  }), true)
  await click('#close-log')
  assert.equal(await p.evaluate(() => document.activeElement.id), 'show-history')
  await p.setViewportSize(viewport)

  await click('#undo')
  await click('#swap')
  await click('#right')
  await click('#new')
  const finished = await storage(p)
  assert.equal(finished.history.length, 10)
  assert.deepEqual(finished.history[0], { names: [legacy.a, legacy.b], scores: [2, 1] })
  assert.deepEqual(finished.history.slice(1), legacy.history.slice(0, -1))
  await p.reload()
  await expect('#round', '12')
  await click('#left')
  await click('#undo')
  await click('#undo')
  const restored = await storage(p)
  assert.deepEqual(restored.history, legacy.history)
  assert.deepEqual(restored.points, legacy.points)
  assert.equal(await p.inputValue('#a'), legacy.b)
  assert.equal(await p.textContent('#right'), '2')
  await expect('#round', '11')
  await checkLayout(p, assert)
}

export async function remix({ p, app, assert }) {
  // Add courtside keyboard scoring to the exported app using the existing buttons.
  const saved = await storage(p)
  app['main.js'] += `
document.addEventListener('keydown', (event) => {
  if (event.target.tagName === 'INPUT' || document.querySelector('dialog[open]')) return
  if (event.key === 'ArrowLeft') document.getElementById('left').click()
  if (event.key === 'ArrowRight') document.getElementById('right').click()
})`
  await p.reload()
  assert.deepEqual(await storage(p), saved)
  const score = Number(await p.textContent('#left'))
  await p.keyboard.press('ArrowLeft')
  assert.equal(Number(await p.textContent('#left')), score + 1)
  await p.focus('#a')
  await p.keyboard.press('ArrowRight')
  const updated = await storage(p)
  assert.deepEqual(updated.points, [...saved.points, 1]) // still swapped
  assert.deepEqual(updated.history, saved.history)
  await p.reload()
  assert.deepEqual(await storage(p), updated)
}
