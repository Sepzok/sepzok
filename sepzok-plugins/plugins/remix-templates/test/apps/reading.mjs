const key = 'studio-reading.v1'
const shelf = p => p.evaluate(key => JSON.parse(localStorage.getItem(key)), key)
const titles = en => en
  ? ['The Secret Garden', 'Letters from the Pines', 'Cloud Atlas']
  : ['秘密花园', '松林来信', '云层之上']
const choose = (p, title) => p.locator('.spine').filter({ has: p.getByText(title, { exact: true }) }).click()

async function checkSize(p, assert, controls) {
  const initial = p.viewportSize()
  for (const [width, height] of [[320, 568], [360, 800], [210, 400]]) {
    await p.setViewportSize({ width, height })
    const issues = await p.evaluate(({ controls, phone }) => {
      const root = document.documentElement
      const issues = []
      if (root.scrollWidth > root.clientWidth || (phone && root.scrollHeight > root.clientHeight))
        issues.push('document ' + root.scrollWidth + ' × ' + root.scrollHeight)
      for (const id of controls) {
        const el = document.getElementById(id)
        const r = el.getBoundingClientRect()
        if (!r.width || !r.height || r.left < 0 || r.right > innerWidth + 1 ||
          (phone && (r.top < 0 || r.bottom > innerHeight + 1))) issues.push(id)
        if (id === 'page' && el.scrollWidth > el.clientWidth + 1) issues.push('clipped page number')
        if (phone && r.width && !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)))
          issues.push('covered: ' + id)
      }
      return issues
    }, { controls, phone: width >= 320 })
    assert.deepEqual(issues, [], width + ' × ' + height + ': ' + issues.join(', '))
  }
  await p.setViewportSize(initial)
}

export async function exercise({ p, en, click, fill, expect, assert }) {
  const [garden, letters, atlas] = titles(en)
  await p.setViewportSize({ width: 320, height: 568 })
  await checkSize(p, assert, ['name', 'total', 'page', 'record'])
  assert.equal(await shelf(p), null)
  await fill('#name', garden)
  await fill('#page', '120')
  await click('#form button')
  await expect('#percent', '40%')
  await expect('#left', en ? '180 pages left' : '还剩 180 页')
  await click('#advance')
  assert.equal((await shelf(p))[0][2], 130)
  await fill('#page', '120')
  assert.equal(await p.isDisabled('#advance'), true)
  await click('#record')
  await checkSize(p, assert, ['add', 'edit', 'page', 'advance', 'record', 'books'])

  await click('#add')
  await fill('#name', ' ' + garden.toUpperCase() + ' ')
  await click('#record')
  await expect('#notice', en ? 'already on the shelf' : '同名')
  assert.equal((await shelf(p)).length, 1)
  const longTitle = (en ? 'Evergreen' : '山间札记').repeat(en ? 8 : 20)
  await fill('#name', longTitle)
  for (const value of ['0', '2.5', '100000', '']) {
    await fill('#total', value)
    await click('#record')
    await expect('#notice', '99999')
  }
  await fill('#total', '99999')
  for (const value of ['100000', '-1', '2.5', '']) {
    await fill('#page', value)
    await click('#record')
    await expect('#notice', en ? 'page number' : '书签页数')
  }
  await checkSize(p, assert, ['name', 'page', 'record', 'notice'])
  await fill('#page', '99998')
  await click('#record')
  await checkSize(p, assert, ['page', 'advance', 'record', 'books'])
  await click('#advance')
  assert.deepEqual((await shelf(p))[0], [longTitle, 99999, 99999])
  assert.equal(await p.textContent('#status'), en ? 'Finished' : '已读完')

  await p.setViewportSize({ width: 360, height: 800 })
  await click('#edit')
  await fill('#name', garden)
  await click('#record')
  await expect('#notice', en ? 'already on the shelf' : '同名')
  await fill('#name', letters)
  await fill('#total', '216')
  await click('#record')
  await expect('#notice', '216')
  await fill('#page', '108')
  await click('#record')
  assert.deepEqual(await shelf(p), [[letters, 216, 108], [garden, 300, 120]])
  await click('#edit')
  await click('#finish')
  await expect('#percent', '100%')
  assert.equal((await shelf(p))[0][2], 216)

  await click('#add')
  await fill('#name', atlas)
  await fill('#total', '100')
  await fill('#page', '29')
  await click('#record')
  await expect('#percent', '29%')
  await click('#edit')
  await checkSize(p, assert, ['name', 'page', 'record', 'remove', 'finish', 'cancel'])
  await fill('#total', '288')
  await fill('#page', '72')
  await click('#record')
  await click('#edit')
  await click('#remove')
  await expect('#question', atlas)
  await checkSize(p, assert, ['question', 'keep', 'discard'])
  await click('#keep')
  await click('#cancel')
  assert.equal((await shelf(p)).length, 3)
  await choose(p, garden)
  await expect('#percent', '40%')
  await checkSize(p, assert, ['add', 'edit', 'page', 'advance', 'books'])
  await p.setViewportSize({ width: 360, height: 520 })
}

export async function reopened({ p, en, click, fill, expect, assert }) {
  const [garden, letters, atlas] = titles(en)
  await expect('#percent', '40%')
  await expect('#title', garden)
  assert.deepEqual(await shelf(p), [[garden, 300, 120], [atlas, 288, 72], [letters, 216, 216]])

  for (const name of [garden, atlas, letters]) {
    await click('#edit')
    await click('#remove')
    await expect('#question', name)
    await click('#discard')
  }
  assert.deepEqual(await shelf(p), [])
  await p.reload()
  assert.equal(await p.inputValue('#name'), '')
  await expect('#title', en ? 'Your first book' : '第一本藏书')
  await fill('#name', garden)
  await fill('#page', '120')
  await click('#record')
  await expect('#percent', '40%')

  // Reopen an old array shelf long enough to scroll, and carry it into the remix.
  const notes = Array.from({ length: 10 }, (_, n) => ['Field notes ' + (n + 1), 80, n])
  const poems = 'Garden poems'
  const legacy = [['Old atlas', 400, 160], ...notes, [poems, 192, 12]]
  await p.evaluate(({ key, rows }) => localStorage.setItem(key, JSON.stringify(rows)), { key, rows: legacy })
  await p.reload()
  await expect('#percent', '40%')
  assert.equal(await p.locator('#books').evaluate(el => el.scrollHeight > el.clientHeight), true)
  await choose(p, poems)
  await checkSize(p, assert, ['edit', 'page', 'record', 'books'])
  await p.reload()
  await expect('#title', poems)
  await click('#edit')
  await fill('#name', 'Little poems')
  await click('#record')
  assert.deepEqual(await shelf(p), [['Little poems', 192, 12], ...legacy.slice(0, -1)])
}

export async function remix({ p, app, en, assert, click, expect }) {
  // Change the quick bookmark increment in the exported source, then use it on a saved book.
  const previous = await shelf(p)
  const source = app['main.js']
  app['main.js'] = source.replace('quickPages: 10', 'quickPages: 5')
  assert.notEqual(app['main.js'], source)
  await p.reload()
  assert.deepEqual(await shelf(p), previous)
  await expect('#advance', en ? '+5 pages' : '+5 页')
  await click('#advance')
  await p.reload()
  assert.deepEqual(await shelf(p), [['Little poems', 192, 17], ...previous.slice(1)])
  assert.equal(await p.inputValue('#page'), '17')
}
