export async function exercise({ click, fill, expect, en, p }) {
  await click('#items input')
  await fill('#name', en ? 'Hat' : '遮阳帽')
  await click('#form button')
  await expect('#count', '1 / 6')
  await fill('#name', en ? 'Sunglasses' : '太阳镜')
  await click('#form button')
  await click('#items .entry:nth-child(4) label')
  await click('#items .entry:nth-child(6) label')
  await p.locator('#form button').blur()
  await expect('#count', '3 / 7')
}

export async function reopened({ p, en, click, expect, assert }) {
  await expect('#count', '3 / 7')
  await expect('#items', en ? 'Sunglasses' : '太阳镜')
  await click('#left')
  assert.equal(await p.locator('.entry').count(), 4)
  await click('#items button')
  await expect('#count', '3 / 6')
  await click('#undo')
  await expect('#items', en ? 'Sunglasses' : '太阳镜')
  for (let i = 0; i < 4; i++) await click('#items label')
  await expect('#count', '7 / 7')
  await click('#undo')
  await expect('#count', '6 / 7')
  await click('#reset')
  await expect('#count', '0 / 7')
  await click('#undo')
  await expect('#count', '6 / 7')
  await click('#reset')
  await p.reload()
  await expect('#count', '0 / 7')
}

export async function remix({ app, p, assert, click, fill, expect }) {
  const legacy = Array.from({ length: 40 }, (_, i) => ({ name: 'Bag ' + i, packed: i !== 39 }))
  await p.evaluate(data => localStorage.setItem('studio-trip.v1', JSON.stringify(data)), legacy)
  await p.reload()
  await expect('#count', '39 / 40')
  await fill('#name', 'X'.repeat(60))
  await click('#form button')
  for (const [width, height] of [[210, 400], [320, 568], [360, 800], [390, 844]]) {
    await p.setViewportSize({ width, height })
    assert.ok(await p.evaluate(() => {
      const list = document.querySelector('#items')
      return list.scrollWidth <= list.clientWidth && list.scrollHeight > list.clientHeight &&
        list.clientHeight >= 44 && document.documentElement.scrollWidth === innerWidth &&
        document.querySelector('#progress').getBoundingClientRect().top >= 0 &&
        document.querySelector('#form').getBoundingClientRect().bottom <= innerHeight
    }))
    await p.locator('.entry').last().scrollIntoViewIfNeeded()
    await click('#left')
    await expect('#items', 'Bag 39')
    assert.equal(await p.locator('.entry').count(), 2)
    await click('#all')
  }
  app['main.js'] = app['main.js'].replace('name, packed: false }, ...items', 'name, packed: true }, ...items')
  await p.reload()
  await fill('#name', 'USB')
  await click('#form button')
  await expect('#count', '40 / 42')
  assert.ok(await p.locator('#items input').first().isChecked())
}
