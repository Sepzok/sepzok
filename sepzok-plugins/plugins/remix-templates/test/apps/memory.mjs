const key = 'studio-memory.v1'
const levels = [4, 6, 8]
const level = (p, size) => p.locator('#levels button[value="' + size + '"]')
const card = (p, index) => p.locator('#board button').nth(index)

async function readSave(p) {
  return p.evaluate((key) => JSON.parse(localStorage.getItem(key)), key)
}

// Locate the two printed copies of each motif, then play through the actual buttons.
async function copies(p) {
  const ids = await p.locator('#board .face use').evaluateAll((els) =>
    els.map((el) => el.getAttribute('href').slice(1)),
  )
  const result = new Map()
  ids.forEach((id, index) => {
    if (!result.has(id)) result.set(id, [])
    result.get(id).push(index)
  })
  return result
}

async function turnPair(p, indexes) {
  for (const index of indexes) await card(p, index).click()
}

async function finish(p, assert) {
  const cards = await copies(p)
  for (const indexes of cards.values()) {
    assert.equal(indexes.length, 2)
    await turnPair(p, indexes)
  }
  assert.equal(await p.locator('#board button:disabled.found').count(), 2 * cards.size)
}

async function checkLayout(p, assert) {
  for (const [width, height] of [[320, 568], [360, 800], [210, 400]]) {
    await p.setViewportSize({ width, height })
    const errors = await p.evaluate(() => {
      const issues = []
      const page = document.documentElement
      if (page.scrollWidth > page.clientWidth) issues.push('horizontal scroll')
      if (innerWidth >= 320 && page.scrollHeight > page.clientHeight) issues.push('vertical scroll')
      for (const el of document.querySelectorAll('h1:not(header h1), #hint, #levels button, .stat, #board button, #pairs, #reset')) {
        const r = el.getBoundingClientRect()
        if (!r.width || !r.height || r.left < -1 || r.right > innerWidth + 1 ||
            (innerWidth >= 320 && (r.top < -1 || r.bottom > innerHeight + 1))) {
          issues.push(el.id || el.textContent.trim())
        }
      }
      return issues
    })
    assert.deepEqual(errors, [], width + '×' + height)
  }
  await p.setViewportSize({ width: 360, height: 520 })
}

export async function exercise({ p, click, expect, assert, en }) {
  // Retain the original replay's two-card interaction and move check.
  await click('#board button')
  await click('#board button:nth-child(3)')
  await expect('#moves', '1')
  assert.equal(await p.locator('#board button').count(), 12)
  await checkLayout(p, assert)

  // Reproducible shuffles for both catalog previews. Only the test page supplies this seed.
  await p.addInitScript(() => {
    let seed = 940
    Math.random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296)
  })
  await p.evaluate((key) => localStorage.setItem(key, '11'), key)
  await p.reload()
  assert.equal(await readSave(p), 11)
  await expect('#best', '11')

  const firstDeck = await copies(p)
  const cards = [...firstDeck.values()]
  await card(p, cards[0][0]).focus()
  await p.keyboard.press('Enter')
  await p.keyboard.press('Enter')
  assert.equal(await p.locator('.open').count(), 1)
  assert.equal(await p.locator('#moves').innerText(), '0')
  await card(p, cards[1][0]).click()
  await card(p, cards[2][0]).click()
  assert.equal(await p.locator('.open').count(), 2)
  await p.waitForFunction(() => !document.querySelector('#board .open'))

  await turnPair(p, [cards[0][0], cards[1][0]])
  await click('#reset')
  assert.notDeepEqual(await copies(p), firstDeck)
  await click('#board button')
  await p.waitForTimeout(950)
  assert.equal(await p.locator('.open').count(), 1)
  assert.equal(await p.locator('#moves').innerText(), '0')

  const next = [...(await copies(p)).values()].find((indexes) => !indexes.includes(0))
  await card(p, next[0]).click()
  await level(p, 4).click()
  assert.equal(await p.locator('#board button').count(), 8)
  await expect('#best', '—')
  await checkLayout(p, assert)
  await p.evaluate((key) => localStorage.setItem(key, 'unreadable'), key)
  await finish(p, assert)
  await expect('#notice', en ? 'Unable to read' : '无法读取')
  await expect('#reset', en ? 'Play again' : '再来一局')
  assert.equal(await p.evaluate((key) => localStorage.getItem(key), key), 'unreadable')
  await checkLayout(p, assert)
  await p.evaluate((key) => localStorage.setItem(key, '11'), key)
  await click('#reset')
  await finish(p, assert)
  assert.equal(await p.locator('#notice').innerText(), '')
  await expect('#hint', en ? 'All pairs found' : '全部配对成功')
  await expect('#reset', en ? 'Play again' : '再来一局')
  assert.deepEqual(await readSave(p), { 4: 4, 6: 11 })
  await checkLayout(p, assert)
  await click('#reset')
  assert.equal(await p.locator('.found').count(), 0)
  const quick = [...(await copies(p)).values()]
  await turnPair(p, [quick[0][0], quick[1][0]])
  await p.waitForFunction(() => !document.querySelector('#board .open'))
  await finish(p, assert)
  assert.equal(await p.locator('#moves').innerText(), '5')
  assert.equal(await p.locator('#best').innerText(), '4')

  await p.reload()
  await expect('#best', '11')
  // A different round can update another difficulty while this six-pair board is open.
  await p.evaluate((key) => {
    const records = JSON.parse(localStorage.getItem(key))
    localStorage.setItem(key, JSON.stringify({ ...records, 8: 13 }))
  }, key)
  await finish(p, assert)
  await expect('#best', '6')
  assert.deepEqual(await readSave(p), { 4: 4, 6: 6, 8: 13 })
  await level(p, 8).click()
  await expect('#best', '13')
  await checkLayout(p, assert)
  await p.emulateMedia({ reducedMotion: 'reduce' })
  assert.equal(await p.locator('.leaf').first().evaluate((el) => getComputedStyle(el).transitionDuration), '0s')
  await finish(p, assert)
  assert.deepEqual(await readSave(p), { 4: 4, 6: 6, 8: 8 })
  await checkLayout(p, assert)
  await p.emulateMedia({ reducedMotion: 'no-preference' })

  // Capture a live round with three matched pairs and one card still in play.
  await p.reload()
  const table = await copies(p)
  await turnPair(p, [table.get('peak')[0], table.get('orb')[0]])
  await p.waitForFunction(() => !document.querySelector('#board .open'))
  for (const id of ['nova', 'prism', 'sol']) await turnPair(p, table.get(id))
  await card(p, table.get('heart')[0]).click()
  await expect('#pairs', '3 / 6')
  await checkLayout(p, assert)
  await p.locator('#board .open .leaf').evaluate((el) =>
    Promise.all(el.getAnimations().map((animation) => animation.finished)),
  )
}

export async function reopened({ p, assert }) {
  for (const size of levels) {
    await level(p, size).click()
    assert.equal(await p.locator('#best').innerText(), String(size))
    assert.equal(await p.locator('#board button').count(), 2 * size)
  }
  assert.deepEqual(await readSave(p), { 4: 4, 6: 6, 8: 8 })
}

export async function remix({ p, app, assert }) {
  const source = app['main.js']
  app['main.js'] = source.replace('const difficulties = [4, 6, 8]', 'const difficulties = [4, 5, 6, 8]')
  assert.notEqual(app['main.js'], source)
  await p.reload()
  await level(p, 5).click()
  assert.equal(await p.locator('#board button').count(), 10)
  await finish(p, assert)
  await p.reload()
  await level(p, 5).click()
  assert.equal(await p.locator('#best').innerText(), '5')
  assert.deepEqual(await readSave(p), { 4: 4, 5: 5, 6: 6, 8: 8 })
}
