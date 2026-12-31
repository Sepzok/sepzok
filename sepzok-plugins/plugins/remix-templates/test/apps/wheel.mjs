const key = 'studio-wheel.v1'
const sizes = [[320, 568], [405, 720], [428, 760], [360, 800], [210, 400]]
const saved = (p) => p.evaluate(k => JSON.parse(localStorage.getItem(k)), key)
const dishName = en => en ? 'Chili wontons' : '红油抄手'
const menuName = en => en ? 'Weeknight dinners' : '家常晚餐'

async function checkLayout({ p, assert }, selector, viewports = sizes) {
  for (const [width, height] of viewports) {
    await p.setViewportSize({ width, height })
    const layout = await p.evaluate(selector => {
      const root = document.documentElement
      const controls = [...document.querySelectorAll(selector)].filter(el => el.getClientRects().length)
      return {
        width: root.scrollWidth, height: root.scrollHeight,
        visible: controls.length > 0 && controls.every(el => {
          const b = el.getBoundingClientRect()
          const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)
          return b.width > 0 && b.height > 0 && b.left >= 0 && b.right <= innerWidth + 1 &&
            b.top >= 0 && b.bottom <= innerHeight + 1 && el.contains(hit)
        }),
      }
    }, selector)
    assert.equal(layout.width, width, 'Horizontal overflow at ' + width)
    if (width >= 320) {
      assert.ok(layout.height <= height, 'Page scrolls at ' + width + 'x' + height)
      assert.ok(layout.visible, 'A primary control is outside the viewport or obscured')
    }
  }
  await p.setViewportSize({ width: 360, height: 520 })
}

async function spin(p) {
  await p.click('#spin')
  await p.waitForFunction(() => !document.getElementById('spin').disabled)
}

// Check the displayed angle, independent of any stored winner or app helper.
async function checkLanding({ p, assert }, index, count) {
  const position = await p.evaluate(() => {
    const matrix = new DOMMatrix(getComputedStyle(document.getElementById('menu')).transform)
    const disk = document.querySelector('.wheel').getBoundingClientRect()
    const pin = document.getElementById('pointer').getBoundingClientRect()
    return {
      degrees: Math.atan2(matrix.b, matrix.a) * 180 / Math.PI,
      offset: pin.left + pin.width / 2 - (disk.left + disk.width / 2),
      tip: pin.bottom - disk.top,
    }
  })
  const delta = ((position.degrees + index * 360 / count + 540) % 360) - 180
  assert.ok(Math.abs(delta) < 0.01, 'Selected sector should be centered under the pointer')
  assert.ok(Math.abs(position.offset) <= 1 && position.tip > 0, 'Pointer should reach the top of the disk')
}

export async function exercise(tools) {
  const { p, en, click, fill, text, assert } = tools
  const home = '#spin, #edit, #menus, #choice, .skip'
  const editing = '#menu-name, #list, #cancel, #save-menu'
  await checkLayout(tools, home)
  const initial = (await p.inputValue('#list')).split('\n')
  // Observe where the real canvas writes the winning label, including its local transform.
  const label = await p.evaluateHandle(name => {
    const ctx = document.getElementById('menu').getContext('2d')
    const original = ctx.fillText
    const point = {}
    ctx.fillText = function (value, x, y, ...rest) {
      if (value === name) {
        const center = new DOMPoint(x, y).matrixTransform(ctx.getTransform())
        Object.assign(point, { x: center.x - 360, y: center.y - 360 })
        ctx.fillText = original
      }
      original.call(this, value, x, y, ...rest)
    }
    Math.random = () => 0.25
    return point
  }, initial[1])
  await click('#spin')
  assert.ok(await p.isDisabled('#spin'))
  assert.ok(await p.isDisabled('#edit'))
  assert.ok(await p.isDisabled('#menus'))
  await p.evaluate(() => {
    document.getElementById('spin').click()
    document.getElementById('edit').click()
  })
  await p.waitForFunction(() => !document.getElementById('spin').disabled)
  assert.ok(await label.evaluate(point => {
    const transform = getComputedStyle(document.getElementById('menu')).transform
    const landed = new DOMPoint(point.x, point.y).matrixTransform(new DOMMatrix(transform))
    return Math.abs(landed.x) < 1 && landed.y < 0
  }), 'The drawn winning label should sit directly below the pointer')
  await label.dispose()
  assert.equal(initial.length, 6)
  assert.equal(await text('#choice'), initial[1])
  await checkLanding(tools, 1, 6)
  // At 60 degrees the square canvas protrudes beyond its circular wrapper.
  assert.ok(await p.evaluate(() => {
    const canvas = document.getElementById('menu')
    const clip = canvas.parentElement.getBoundingClientRect()
    const hit = document.elementFromPoint(clip.left + 3, clip.top + 3)
    return canvas.getBoundingClientRect().width > clip.width + 2 && hit !== canvas &&
      getComputedStyle(canvas.parentElement).overflow === 'hidden'
  }), 'A diagonally rotated square must remain clipped')
  await checkLayout(tools, home)

  // Keep the real-time spin above, and exercise the immediate reduced-motion path below.
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await spin(p)
  assert.notEqual(await text('#choice'), initial[1])
  await p.selectOption('#menus', '1')
  const lunch = await p.inputValue('#list')
  await spin(p)
  const lunchPick = await text('#choice')
  await p.selectOption('#menus', 'new')
  assert.ok(await p.isDisabled('#spin'))
  await fill('#menu-name', en ? 'Packed lunch' : '午餐便当')
  await fill('#list', '')
  await click('#save-menu')
  assert.ok(await text('#notice'))
  await fill('#list', Array.from({ length: 13 }, (_, i) => 'Dish ' + i).join('\n'))
  await click('#save-menu')
  assert.ok(await text('#notice'))
  await checkLayout(tools, editing)
  await fill('#list', 'Rice')
  await click('#save-menu')
  await spin(p)
  assert.equal(await text('#choice'), 'Rice')
  await checkLanding(tools, 0, 1)
  await checkLayout(tools, home)

  // Duplicate dish names must still be excluded by name when an alternative exists.
  await click('#edit')
  await fill('#list', 'Rice\nRice\nSoup')
  await click('#save-menu')
  await spin(p)
  assert.equal(await text('#choice'), 'Soup')
  await checkLanding(tools, 2, 3)
  await click('#avoid')
  await p.evaluate(() => { Math.random = () => 0.95 })
  await spin(p)
  assert.equal(await text('#choice'), 'Soup')
  await p.evaluate(() => { Math.random = () => 0.5 })
  await spin(p)
  assert.equal(await text('#choice'), 'Rice')
  await checkLanding(tools, 1, 3)
  await click('#edit')
  await fill('#menu-name', en ? 'Lunch box' : '便当菜单')
  await click('#save-menu')
  await checkLanding(tools, 1, 3)
  await click('#avoid')
  await p.evaluate(() => { Math.random = () => 0.95 })

  await click('#edit')
  const dozen = Array.from({ length: 12 }, (_, i) => en ? 'Lunch ' + (i + 1) : '午餐' + (i + 1))
  await fill('#list', dozen.join('\n'))
  await click('#save-menu')
  await spin(p)
  assert.equal(await text('#choice'), dozen[11])
  await checkLanding(tools, 11, 12)
  const long = (en ? 'Roasted tomato and basil ' : '焗番茄鲜蘑菇烩饭').repeat(9).trim()
  await click('#edit')
  await fill('#list', long)
  await click('#save-menu')
  await spin(p)
  assert.equal(await text('#choice'), long)
  await checkLayout(tools, home)
  await click('#edit')
  await fill('#list', 'Changed draft')
  await p.evaluate(() => document.getElementById('spin').click())
  await click('#cancel')
  assert.equal(await p.inputValue('#list'), long)
  assert.equal(await text('#choice'), long)
  await click('#edit')
  p.once('dialog', dialog => dialog.accept())
  await click('#remove')
  assert.equal(await p.inputValue('#list'), lunch)
  assert.equal(await text('#choice'), lunchPick)

  // Build the preview through the editor and a final spin.
  await p.selectOption('#menus', '0')
  await click('#edit')
  await fill('#menu-name', menuName(en))
  initial[1] = dishName(en)
  await fill('#list', initial.join('\n'))
  await click('#save-menu')
  const state = await saved(p)
  const eligible = initial.filter(dish => dish !== initial[state.menus[0].last])
  const roll = (eligible.indexOf(dishName(en)) + .5) / eligible.length
  await p.evaluate(roll => { Math.random = () => roll }, roll)
  await p.emulateMedia({ reducedMotion: 'no-preference' })
  await spin(p)
  assert.equal(await text('#choice'), dishName(en))
  await checkLanding(tools, 1, 6)
  await checkLayout(tools, home, [...sizes, [360, 520]])
  await p.setViewportSize({ width: 210, height: 400 })
  const button = await p.locator('#spin').boundingBox()
  assert.ok(button.y >= 0 && button.y + button.height <= 400, 'Spin should be visible in the embedded preview')
  await p.setViewportSize({ width: 360, height: 520 })
}

const oldDishes = en => en ? ['Wontons', 'Biryani', 'Pasta'] : ['馄饨', '炒饭', '凉面']

export async function reopened(tools) {
  const { p, en, click, text, assert } = tools
  assert.equal(await text('#choice'), dishName(en))
  assert.equal(await p.locator('#menus option:checked').innerText(), menuName(en))
  await checkLanding(tools, 1, 6)
  const legacy = oldDishes(en)
  await p.evaluate(([key, dishes]) => localStorage.setItem(key, JSON.stringify(dishes)), [key, legacy])
  await p.reload()
  await click('#edit')
  assert.equal(await p.inputValue('#list'), legacy.join('\n'))
  await click('#cancel')
  assert.deepEqual(await saved(p), legacy, 'Reading and cancelling must preserve the old array')

  // No allow-forms in the personal web host. Use same-origin storage for this exported-file fixture.
  await p.evaluate(() => {
    const frame = document.createElement('iframe')
    frame.sandbox = 'allow-scripts allow-same-origin'
    frame.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0'
    frame.src = location.href
    document.body.replaceChildren(frame)
  })
  const embedded = p.frameLocator('iframe')
  await embedded.locator('#edit').click()
  await embedded.locator('#save-menu').click()
  assert.ok(await embedded.locator('#editor').isHidden(), 'Menus must save in a sandbox without form submission')
  assert.deepEqual((await saved(p)).menus[0].dishes, legacy)
  await p.reload()
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.evaluate(() => { Math.random = () => 0 })
  await spin(p)
  await p.reload()
  assert.deepEqual((await saved(p)).menus[0].dishes, legacy)
  assert.equal(await text('#choice'), legacy[0])
  await checkLanding(tools, 0, legacy.length)
  await spin(p)
  assert.notEqual(await text('#choice'), legacy[0], 'Avoid the saved last pick across reloads')
}

export async function remix({ p, app, en, assert }) {
  const before = await saved(p)
  // A local remix adds alphabetical sorting to the editor in main.js alone.
  app['main.js'] += `
;(() => {
  const sort = document.createElement('button')
  sort.id = 'sort-dishes'
  sort.type = 'button'
  sort.textContent = document.documentElement.lang === 'en' ? 'Sort by name' : '按名称排序'
  const list = document.getElementById('list')
  list.after(sort)
  sort.onclick = () => {
    const locale = document.documentElement.lang
    list.value = list.value.split('\\n').sort((a, b) => a.localeCompare(b, locale)).join('\\n')
  }
})()`
  await p.reload()
  assert.deepEqual(await saved(p), before)
  await p.click('#edit')
  const legacy = oldDishes(en)
  assert.equal(await p.inputValue('#list'), legacy.join('\n'))
  await p.click('#sort-dishes')
  const sorted = await p.evaluate(dishes => dishes.sort((a, b) => a.localeCompare(b, document.documentElement.lang)), legacy)
  assert.notDeepEqual(sorted, legacy)
  assert.equal(await p.inputValue('#list'), sorted.join('\n'))
  await p.click('#save-menu')
  await p.reload()
  const after = await saved(p)
  assert.deepEqual(after.menus[0].dishes, sorted)
  assert.deepEqual(after.menus[1], before.menus[1])
  assert.equal(await p.innerText('#choice'), legacy[before.menus[0].last])
}
