const key = 'studio-sip.v1'
const oldDate = '2025-04-20'
const saved = (p) => p.evaluate((key) => JSON.parse(localStorage.getItem(key)), key)

async function fits({ p, assert }, width, height) {
  await p.setViewportSize({ width, height })
  const layout = await p.evaluate(() => {
    const modal = document.querySelector('dialog[open]')
    const panel = modal?.getBoundingClientRect()
    const controls = modal ? modal.querySelectorAll('button,input') :
      document.querySelectorAll('#goal,#cups button,#undo,#browse,#week button')
    const outside = [...controls].filter((el) => {
      const r = el.getBoundingClientRect()
      return r.width < 1 || r.left < -1 || r.right > innerWidth + 1 ||
        (innerWidth >= 320 && (r.top < -1 || r.bottom > innerHeight + 1))
    })
    return {
      width: document.documentElement.scrollWidth,
      height: document.documentElement.scrollHeight,
      outside: outside.map((el) => el.id || el.textContent),
      modalOverflow: modal && modal.scrollWidth - modal.clientWidth,
      centered: !panel || (Math.abs(panel.left + panel.right - innerWidth) <= 2 &&
        Math.abs(panel.top + panel.bottom - innerHeight) <= 2),
    }
  })
  assert.equal(layout.width, width, 'page width')
  if (width >= 320) assert.equal(layout.height, height, 'primary controls must fit on one screen')
  assert.deepEqual(layout.outside, [], 'controls outside viewport')
  assert.ok(!layout.modalOverflow || layout.modalOverflow <= 1, 'dialog width')
  assert.ok(layout.centered, 'dialog centered in viewport')
}

async function setAmount({ click, fill }, trigger, value) {
  await click(trigger)
  await fill('#amount', String(value))
  await click('#apply')
}

export async function exercise(tools) {
  const { p, click, fill, assert, expect } = tools
  const start = await p.evaluate(() => new Date(2025, 4, 5, 12).getTime())
  await p.clock.install({ time: start })
  await p.evaluate(({ key, oldDate }) => {
    localStorage.setItem(key, JSON.stringify({ [oldDate]: [175, 225] }))
  }, { key, oldDate })
  await p.reload()
  await fits(tools, 320, 568)
  await fits(tools, 360, 800)
  await fits(tools, 210, 400)
  await click('#browse')
  await fill('#log-date', oldDate)
  await expect('#log-summary', '400 ml')
  assert.equal(await p.locator('#entries li').count(), 2)
  await fits(tools, 210, 400)
  await click('#journal .close')

  // Build the seven chart columns using actual drinks and six local-midnight changes.
  await fits(tools, 360, 520)
  const dailyCups = [[500, 500], [500, 500, 500, 250], [500, 500, 250],
    [500, 500, 500, 500], [500, 250], [500, 500, 500, 250]]
  for (const amounts of dailyCups) {
    for (const ml of amounts) await p.locator('#cups button', { hasText: '+' + ml }).click()
    await p.clock.fastForward(24 * 60 * 60 * 1000)
    assert.equal(await p.textContent('#total'), '0')
    assert.ok(await p.isDisabled('#undo'))
  }
  for (let i = 0; i < 3; i++) await click('#cups button:nth-child(2)')
  await click('#undo')
  await expect('#total', '500')
  await setAmount(tools, '#goal', 1800)
  const before = await p.getAttribute('#liquid', 'transform')
  await click('#custom')
  for (const invalid of ['0', '-1', '1.5', '1000000']) {
    await fill('#amount', invalid)
    await click('#apply')
    assert.ok(await p.isVisible('#editor'))
    assert.equal(await p.textContent('#total'), '500')
  }

  await p.evaluate(() => {
    const setItem = Storage.prototype.setItem
    Storage.prototype.setItem = function () {
      Storage.prototype.setItem = setItem
      throw new DOMException('Test quota', 'QuotaExceededError')
    }
  })
  await fill('#amount', '325')
  await click('#apply')
  assert.ok(await p.textContent('#edit-error'))
  assert.equal(await p.inputValue('#amount'), '325')
  assert.equal(await p.textContent('#total'), '500')
  await click('#apply')
  assert.equal(await p.textContent('#total'), '825')
  assert.notEqual(await p.getAttribute('#liquid', 'transform'), before)
  await click('#cups button:nth-child(3)')
  assert.equal(await p.textContent('#week button:nth-child(2) .volume'), '1750')
  await click('#week button:nth-child(4)')
  await expect('#log-summary', '2000 ml')
  await expect('#entries li:first-child', '500 ml')
  await click('#journal .close')
  for (const [w, h] of [[320, 568], [360, 800], [210, 400]]) {
    await fits(tools, w, h)
    await click('#goal')
    await fits(tools, w, h)
    await click('#editor .close')
    assert.equal(await p.evaluate(() => document.activeElement.id), 'goal')
  }
  await fits(tools, 360, 520)
}

export async function reopened(tools) {
  const { p, click, fill, assert, expect } = tools
  await click('#custom')
  assert.equal(await p.inputValue('#amount'), '325')
  await click('#editor .close')
  assert.equal(await p.textContent('#total'), '1325')
  assert.equal(await p.textContent('#goal-ml'), '1800')
  assert.deepEqual((await saved(p))[oldDate], [175, 225])
  await click('#undo')
  await click('#undo')
  await expect('#total', '500')
  await click('#undo')
  await expect('#total', '250')

  // Both the picture and the chart must stay readable when the goal is exceeded.
  await setAmount(tools, '#custom', 999999)
  assert.equal(await p.textContent('#total'), '1000249')
  assert.equal(await p.getAttribute('#liquid', 'transform'), 'translate(0 33)')
  await fits(tools, 320, 568)
  await fits(tools, 210, 400)
  await click('#week button:last-child')
  await expect('#log-summary', '1000249 ml')
  await fits(tools, 210, 400)
  await fill('#log-date', oldDate)
  await expect('#entries li:first-child', '225 ml')
  await click('#journal .close')
  await click('#undo')
  await fits(tools, 360, 800)
}

export async function remix({ p, app, assert, click, expect }) {
  const before = await saved(p)
  const original = app['main.js']
  app['main.js'] = original.replace('const cups = [150, 250, 500]', 'const cups = [150, 330, 500]')
  assert.notEqual(app['main.js'], original)
  await p.reload()
  assert.deepEqual(await saved(p), before)
  await expect('#cups button:nth-child(2)', '+330')
  await click('#cups button:nth-child(2)')
  assert.equal(await p.textContent('#total'), '580')
  await p.reload()
  await click('#browse')
  await expect('#entries li:first-child', '330 ml')
  assert.equal(await p.textContent('#goal-ml'), '1800')
  assert.deepEqual((await saved(p))[oldDate], [175, 225])
}
