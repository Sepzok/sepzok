const examples = en => en
  ? ['Pick up fresh tulips', 'Take Dad to lunch', 'Sketch by the lake']
  : ['买一束郁金香', '陪爸爸吃午饭', '去湖边画速写']

async function layouts(p, assert) {
  for (const [width, height] of [[210,400],[320,568],[360,800],[390,844],[360,360]]) {
    await p.setViewportSize({width, height})
    await p.clock.runFor(50)
    assert.deepEqual(await p.evaluate(() => {
      const elements = [...document.querySelectorAll('textarea, .entry input, #n, #stamp, #today')]
      return elements.filter(el => {
        const r = el.getBoundingClientRect()
        return !r.width || r.right > innerWidth || r.bottom > innerHeight ||
          el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1
      }).map(el => el.outerHTML)
    }), [], width + '×' + height)
  }
  await p.setViewportSize({width:360,height:780})
}

export async function exercise({p, en, click, fill, expect, assert}) {
  await p.clock.install({time: new Date('2026-04-17T23:59:00')})
  await p.clock.pauseAt(new Date('2026-04-17T23:59:58'))
  await p.evaluate(() => localStorage.setItem('studio-three.v1', JSON.stringify({
    '2026-04-16': [{text:'Old',done:true},{text:'',done:false},{text:'',done:false}],
  })))
  await p.reload()
  const fields = p.locator('textarea')
  await layouts(p, assert)
  await click('#prev')
  assert.equal(await fields.first().inputValue(), 'Old')
  await expect('#n', '1 / 3')
  await click('#today')
  await fields.first().focus()
  await fields.first().dispatchEvent('keydown', {key:'Enter', isComposing:true})
  assert.equal(await fields.first().evaluate(el => el === document.activeElement), true)
  await fields.first().evaluate(el => el.dispatchEvent(new InputEvent('beforeinput', {
    inputType:'insertLineBreak', cancelable:true,
  })))
  assert.equal(await fields.nth(1).evaluate(el => el === document.activeElement), true)
  await p.evaluate(() => {
    window.writes = 0
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (...args) {
      window.writes++
      if (window.writes === 1) throw new DOMException('Full', 'QuotaExceededError')
      return write.apply(this, args)
    }
  })
  await fields.first().pressSequentially('Friday')
  await p.clock.runFor(500)
  assert.equal(await p.evaluate(() => window.writes), 1)
  assert.ok(await p.innerText('#notice'))
  await p.clock.fastForward(3000)
  assert.equal(await p.inputValue('#date'), '2026-04-17')
  await p.keyboard.insertText(' evening')
  await click('#next')
  assert.equal(await p.evaluate(() => window.writes), 2)
  assert.equal(await p.innerText('#notice'), '')
  assert.equal(await fields.first().inputValue(), '')
  await fill('#date', '2026-04-17')
  assert.equal(await fields.first().inputValue(), 'Friday evening')
  await click('#today')
  await p.clock.fastForward(86400000)
  assert.equal(await p.inputValue('#date'), '2026-04-19')
  await fields.last().fill('Sunday')
  await p.reload()
  assert.equal(await fields.last().inputValue(), 'Sunday')
  await click('#week button:first-child')
  assert.equal(await p.inputValue('#date'), '2026-04-13')
  await click('#today')
  for (const [i, value] of examples(en).entries()) {
    await fields.nth(i).fill(value)
    await p.keyboard.press('Enter')
    if (i < 2) assert.equal(await fields.nth(i+1).evaluate(el => el === document.activeElement), true)
  }
  const checks = p.locator('.entry input')
  for (const check of await checks.all()) await check.click()
  await expect('#n', '3 / 3')
  await checks.nth(1).click()
  await fields.last().fill(' ')
  assert.equal(await checks.last().isDisabled(), true)
  await fields.last().fill(examples(en)[2])
  await fields.last().blur()
  await expect('#n', '1 / 3')
  await layouts(p, assert)
  await p.clock.resume()
}

export async function reopened({p, en, expect, assert}) {
  await expect('#n', '1 / 3')
  assert.deepEqual(await p.locator('textarea').evaluateAll(nodes => nodes.map(el => el.value)), examples(en))
  assert.equal(await p.isChecked('.entry input'), true)
}

export async function remix(tools) {
  const {p, app, assert, click} = tools
  app['main.js'] = app['main.js'].replace('const limit = 100', 'const limit = 120')
  await p.reload()
  await reopened(tools)
  await click('#next')
  await p.locator('textarea').first().fill('x'.repeat(125))
  assert.equal((await p.inputValue('textarea')).length, 120)
  await click('#today')
  await reopened(tools)
}
