import { readFile } from 'node:fs/promises'

const storageKey = 'studio-palette.v1'
const colors = (p) => p.locator('#codes button').allTextContents()
const initial = ['#202342', '#6556F5', '#B3A6FF', '#FFD08A', '#FF653F']
const saved = (p) => p.evaluate((key) => JSON.parse(localStorage.getItem(key)), storageKey)
const title = (en) => (en ? 'Night garden' : '夜游花园')

// Frozen output of the original HSL implementation, including channel rounding.
async function legacy({ p, assert, click }) {
  const expected = [
    ['#7F982C', '#32AE68', '#386BC4', '#B74CCC', '#D26662'],
    ['#2C9871', '#329DAE', '#386BC4', '#5D4CCC', '#A962D2'],
    ['#142645', '#264885', '#386BC4', '#769AD8', '#B5C8EA'],
  ]
  const records = ['72', '30', '0'].map((rule) => ['#386bc4', rule])
  await p.evaluate(({ storageKey, records }) => localStorage.setItem(storageKey, JSON.stringify(records)), {
    storageKey,
    records,
  })
  await p.reload()
  assert.deepEqual(await saved(p), records)
  for (const [i, row] of expected.entries()) {
    await click('#library')
    await p.locator('.entry button:first-child').nth(i).click()
    assert.deepEqual(await colors(p), row)
  }
  await p.reload()
  assert.deepEqual(
    (await saved(p)).saved.map((s) => s.board.colors),
    expected,
  )
  await p.evaluate((key) => localStorage.removeItem(key), storageKey)
  await p.reload()
}

async function tools({ p, click, fill, assert, expect }) {
  await click('[data-panel=tune]')
  const rect = await p.locator('#sv').boundingBox()
  await p.mouse.move(rect.x + 12, rect.y + 22)
  await p.mouse.down()
  await p.mouse.move(rect.x + 65, rect.y + 86, { steps: 8 })
  await p.mouse.up()
  const changed = await colors(p)
  assert.notDeepEqual(changed, initial)
  await click('#undo')
  assert.deepEqual(await colors(p), initial)
  await click('#redo')
  assert.deepEqual(await colors(p), changed)
  await click('#undo')
  await click('#rule')
  await p.locator('.ruleItem').nth(4).click()
  assert.equal((await colors(p))[1], initial[1])
  assert.notDeepEqual(await colors(p), initial)
  await click('#undo')
  await click('#manage')
  await click('#add')
  await click('#done')
  assert.equal((await colors(p)).length, 6)
  await click('#undo')
  await click('#import')
  await fill('#incoming', '#fff #777777 rgb(80,40,100) hsl(345,100%,50%) #000')
  await click('#accept')
  assert.deepEqual(await colors(p), ['#FFFFFF', '#777777', '#502864', '#FF0040', '#000000'])
  await click('[data-panel=preview]')
  await click('#assign')
  // White text gets black paper automatically. Explicit white paper must still be honored.
  await expect('#readability', '21.00')
  await click('#assignments button:last-child')
  await click('#pigments button:nth-last-child(2)')
  await expect('#readability', '1.00')
  await click('#useRoles')
  await click('#assign')
  await expect('#readability', '1.00')
  await click('#autoRoles')
  await expect('#readability', '21.00')
  await click('#close')
  await click('#undo')
  await click('[data-panel=contrast]')
  await expect('#ratio', '21.00')
  await click('#flip')
  await click('#p1')
  await expect('#ratio', '4.47')
  await click('#fix')
  assert.equal((await colors(p))[1], '#767676')
  for (let i = 0; i < 4; i++) await click('#undo')
  assert.deepEqual(await colors(p), initial)
  await click('[data-panel=blend]')
  await click('#reverse')
  await expect('#deg', '300')
  await click('#undo')
  await click('#export')
  await click('#formats button:nth-child(4)')
  assert.match(await p.inputValue('#output'), /--color-2: #6556F5/)
  const pending = p.waitForEvent('download')
  await click('#card')
  const card = await pending
  const buffer = await readFile(await card.path())
  assert.equal(buffer.subarray(1, 4).toString(), 'PNG')
  await click('#close')
  await click('[data-panel=photoPanel]')
  await p.setInputFiles('#file', { buffer, name: card.suggestedFilename(), mimeType: 'image/png' })
  await p.locator('#photoWrap').waitFor({ state: 'visible' })
  const pic = await p.locator('#photo').boundingBox()
  await p.mouse.click(pic.x + pic.width * 0.19, pic.y + (pic.height * 445) / 1060)
  await expect('#pixel span', '#6556F5')
  await click('#adopt')
  assert.deepEqual(await colors(p), initial)
  await click('[data-panel=preview]')
}

// Exercise optional host saving in an iframe. No real device writes in this test.
async function recovery({ p, click, en, assert, expect }) {
  await click('#save')
  await p.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new Error('quota')
    }
  })
  await click('#store')
  await expect('#toast', en ? 'Could not save' : '未能保存')
  assert.ok(await p.isVisible('#store'))
  assert.deepEqual(await colors(p), initial)
  await p.reload()
  await p.evaluate(async () => {
    const frame = document.createElement('iframe')
    frame.id = 'embedded'
    frame.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:999;background:white'
    frame.src = 'index.html'
    const ready = new Promise((resolve) => (frame.onload = resolve))
    document.body.append(frame)
    await ready
    const results = [{ ok: false }, { ok: true, where: 'browser' }]
    frame.contentWindow.sepzok = {
      files: {
        save: async ({ dataUrl, mimeType }) => {
          if (!dataUrl.startsWith('data:image/png;base64,') || mimeType !== 'image/png')
            throw Error('Invalid PNG')
          return results.shift()
        },
      },
    }
  })
  const frame = p.frameLocator('#embedded')
  await frame.locator('#shuffle').click()
  const current = await frame.locator('#codes button').allTextContents()
  await frame.locator('#saveScene').click()
  assert.equal(
    await frame.locator('#toast').innerText(),
    en ? 'Could not save. Try again.' : '保存失败，请重试',
  )
  assert.deepEqual(await frame.locator('#codes button').allTextContents(), current)
  await frame.locator('#saveScene').click()
  assert.equal(await frame.locator('#toast').innerText(), en ? 'Download started' : '已开始下载')
  await frame.locator('#undo').click()
  await p.locator('#embedded').evaluate((el) => el.remove())
  await p.reload()
  assert.deepEqual(await colors(p), initial)
  await p.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }),
  )
  await click('#codes button:first-child')
  assert.equal(await p.inputValue('.manual'), initial[0])
  await click('#close')
  await p.reload()
}

export async function exercise(t) {
  const { p, click, fill, assert, en, expect } = t
  assert.deepEqual(await colors(p), initial)
  await legacy(t)
  await tools(t)
  await recovery(t)
  await click('#overviewBtn')
  assert.equal(await p.locator('#overview button').count(), 10)
  await click('#close')
  const render = () => p.locator('#example').evaluate((c) => c.toDataURL('image/jpeg', 0.3))
  const scenes = new Set()
  for (let i = 0; i < 10; i++) {
    await expect('#sceneN', i + 1 + ' / 10')
    scenes.add(await render())
    await click('#nextScene')
  }
  assert.equal(scenes.size, 10)
  const original = await render()
  await click('#l1')
  await click('#shuffle')
  assert.equal((await colors(p))[1], initial[1])
  assert.ok((await render()) !== original)
  await click('#undo')
  await click('#l1')
  await click('#prevScene')
  await click('#rule')
  await p.locator('.ruleItem').last().click()
  await click('#p3')
  await click('#l3')
  await click('#editWords')
  await fill('#headline', en ? 'LUNA' : '年年有余')
  await fill('#tagline', en ? 'YUE' : '予小满')
  await click('#acceptText')
  await click('#save')
  await fill('#project', title(en))
  await click('#store')
  await click('#save')
  assert.equal(await p.locator('.entry').count(), 1)
  await click('.entry button:last-child')
  await click('#close')
  assert.equal((await saved(p)).saved.length, 1)
  await click('#big')
  await click('#bigPrev')
  await expect('#detailName', en ? 'Postcard' : '海岸明信片')
  await click('#bigClose')
  // Keep a clean storefront as the preview, with an edited print in the library.
  for (let i = 0; i < 4; i++) await click('#undo')
  await click('#nextScene')
  await click('#nextScene')
  assert.deepEqual(await colors(p), initial)
  await expect('#sceneName', en ? 'Storefront' : '商品网页')
}

export async function reopened({ p, assert, click, en, expect }) {
  await click('#library')
  await expect('.entry', title(en))
  await click('.entry button:first-child')
  await expect('#sceneName', en ? 'Koi print' : '锦鲤画笺')
  assert.equal(await p.getAttribute('#l3', 'aria-pressed'), 'true')
  assert.equal(await p.getAttribute('#p3', 'aria-pressed'), 'true')
  await click('#editWords')
  assert.equal(await p.inputValue('#headline'), en ? 'LUNA' : '年年有余')
  assert.equal(await p.inputValue('#tagline'), en ? 'YUE' : '予小满')
  await click('#close')
  await p.reload()
  await expect('#sceneName', en ? 'Koi print' : '锦鲤画笺')
}

export async function remix({ p, assert, app, click }) {
  // Pin a brand color to the second slot on every shuffle, respecting the lock.
  const apply = 'change({ colors, index })'
  assert.ok(app['main.js'].includes(apply))
  app['main.js'] = app['main.js'].replace(apply, "if (!(state.locks & 2)) colors[1] = '#207F48'\n" + apply)
  await p.reload()
  await click('#shuffle')
  assert.equal((await colors(p))[1], '#207F48')
  await p.reload()
  await click('#shuffle')
  assert.equal((await colors(p))[1], '#207F48')
  assert.equal(await p.getAttribute('#l3', 'aria-pressed'), 'true')
  await click('#library')
  await click('.entry button:first-child')
  assert.equal((await colors(p))[1], '#309686')
  await click('#library')
  await click('.entry button:last-child')
  await click('.entry button:last-child')
  await p.reload()
  assert.equal((await saved(p)).saved.length, 0)
}
