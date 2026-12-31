const key = 'studio-draw.v1'
const paper = '#fff8e7'
const ink = '#263d4d'
const cobalt = '#356cb3'
const mist = '#9abecb'
const pine = '#256752'
const fern = '#87a45e'
const brick = '#b95045'
const orange = '#eb703a'
const gold = '#f3b449'

const saved = p => p.evaluate(key => localStorage.getItem(key), key)
const snapshot = p => p.locator('#paper').evaluate(c => c.toDataURL())

async function pixel(p, x, y, original = false) {
  return p.evaluate(({ x, y, original }) => {
    let canvas = document.getElementById('paper')
    if (original) {
      canvas = document.createElement('canvas')
      canvas.width = canvas.height = 800
      canvas.getContext('2d').drawImage(document.getElementById('original'), 0, 0)
    }
    return Array.from(canvas.getContext('2d').getImageData(x, y, 1, 1).data)
  }, { x, y, original })
}

async function layout(p, assert, width, height) {
  await p.setViewportSize({ width, height })
  const result = await p.evaluate(() => {
    const root = document.documentElement
    const paper = document.getElementById('paper').getBoundingClientRect()
    const controls = [...document.querySelectorAll('.studio button, .studio input, #paper, #print button, #download, #original')]
    return {
      overflow: [root.scrollWidth - root.clientWidth, root.scrollHeight - root.clientHeight],
      outside: controls.filter(el => {
        if (!el.getClientRects().length) return false
        const r = el.getBoundingClientRect()
        return r.left < 0 || r.right > innerWidth + 0.5 || r.top < 0 || r.bottom > innerHeight + 0.5
      }).map(el => el.id || el.tagName),
      square: Math.abs(paper.width - paper.height) < 1,
    }
  })
  assert.deepEqual(result, { overflow: [0, 0], outside: [], square: true }, width + ' × ' + height)
}

async function mouseStroke(p, rect, points) {
  for (const [i, [x, y]] of points.entries()) {
    await p.mouse.move(rect.x + rect.width * x / 256, rect.y + rect.height * y / 256)
    if (i === 0) await p.mouse.down()
  }
  await p.mouse.up()
}

// Paint a still life with the same swatches, slider and pointer gestures as a user.
// Coordinates are on a 256-unit square so the composition survives preview resizes.
async function paintStillLife(p) {
  const rect = await p.locator('#paper').boundingBox()
  const range = await p.locator('#size').boundingBox()
  let pigment, brush
  async function stroke(color, width, points) {
    if (color !== pigment) {
      await p.click('#colors [data-color="' + color + '"]')
      pigment = color
    }
    const pixels = Math.round(width * 800 / 256)
    if (brush !== pixels) {
      await p.mouse.click(range.x + 8 + (range.width - 16) * (pixels - 3) / 42, range.y + range.height / 2)
      brush = pixels
    }
    await mouseStroke(p, rect, points)
  }
  // Work back and forth inside each silhouette with one continuous brushstroke.
  async function shape(color, outline) {
    const ys = outline.map(point => point[1])
    const points = []
    for (let y = Math.min(...ys) + 1; y < Math.max(...ys); y += 2.4) {
      const ends = []
      for (let i = 0; i < outline.length; i++) {
        const [x1, y1] = outline[i], [x2, y2] = outline[(i + 1) % outline.length]
        if ((y1 <= y && y < y2) || (y2 <= y && y < y1))
          ends.push(x1 + (y - y1) * (x2 - x1) / (y2 - y1))
      }
      ends.sort((a, b) => a - b)
      if (Math.round(points.length / 2) % 2) ends.reverse()
      for (const x of ends) points.push([x, y])
    }
    await stroke(color, 3.5, points)
  }
  async function leaf(base, tip, breadth, light) {
    const dx = tip[0] - base[0], dy = tip[1] - base[1], length = Math.hypot(dx, dy)
    const at = (t, side) => [base[0] + dx * t - dy / length * side, base[1] + dy * t + dx / length * side]
    await shape(light ? fern : pine, [base, at(.28, breadth * .7), at(.58, breadth),
      at(.83, breadth * .55), tip, at(.73, -breadth * .65), at(.42, -breadth * .8), at(.18, -breadth * .5)])
    const vein = light ? pine : fern
    await stroke(vein, 1.2, [at(.04, 0), at(.4, 1), at(.73, .7)])
    if (breadth >= 8) {
      await stroke(vein, 1, [at(.29, 1),at(.45, breadth * .55)])
      await stroke(vein, 1, [at(.46, 1),at(.63, -breadth * .35)])
    }
  }
  async function fruit(x, y, radius) {
    const at = (u, v) => [x + radius * u, y + radius * v]
    await shape(orange, [[-.15,-.86],[-.55,-.9],[-.83,-.68],[-1,-.23],[-.97,.29],
      [-.75,.7],[-.33,.96],[.15,1],[.65,.84],[.96,.44],[1,-.12],[.85,-.58],[.48,-.86],[.15,-.9]]
      .map(([u, v]) => at(u, v)))
    await stroke(brick, 3, [at(.89,.13),at(.84,.41),at(.61,.67),at(.31,.82),at(.06,.84)])
    await stroke(gold, 3.5, [at(-.73,-.18),at(-.65,-.39),at(-.45,-.57)])
    await stroke(gold, 1.5, [at(-.8,.08),at(-.79,.01)])
    await stroke(pine, 2.4, [at(-.33,-.83),at(-.04,-.78),at(.04,-1.04),at(.02,-.8),at(.23,-.66)])
    for (const [u,v] of [[.43,.47],[.57,.28],[.22,.61]]) await stroke(brick, 1.5, [at(u,v)])
  }
  async function blossom(x, y) {
    const petals = Array.from({ length: 5 }, (_, i) => {
      const angle = (i / 5 - .25) * Math.PI * 2
      return [x + 4.5 * Math.cos(angle), y + 4.5 * Math.sin(angle)]
    })
    for (const [px,py] of petals) await stroke(mist, 6, [[px,py],[x,y]])
    for (const [px,py] of petals) await stroke(paper, 4, [[px,py-.6],[x,y]])
    await stroke(gold, 4, [[x,y]])
    await stroke(brick, 1.2, [[x+1,y]])
  }

  // Loose gingham cloth and the cast shadow under the pitcher.
  await shape(mist, [[4,216],[77,201],[241,211],[250,225],[181,244],[18,234]])
  for (const x of [18,48,78,108,138,168,198])
    await stroke(paper, 1.8, [[x,216 - 9 * Math.sin(x / 80)], [x + 28,233 + 5 * Math.sin(x / 80)]])
  await stroke(paper, 2, [[13,224],[87,210],[232,219]])
  await stroke(paper, 1.3, [[31,232],[96,219],[217,227]])
  await shape(cobalt, [[81,218],[126,211],[176,212],[193,217],[163,222],[108,223]])

  // Branches are laid down first, so fruit and foliage sit in front of them.
  await stroke(pine, 3.8, [[125,156],[117,134],[104,112],[91,91],[69,66],[43,53]])
  await stroke(pine, 3.3, [[129,151],[132,122],[141,95],[153,71],[161,45],[175,26]])
  await stroke(pine, 2.7, [[138,104],[161,90],[181,73],[203,66]])
  await stroke(pine, 2.5, [[149,79],[142,62],[138,48],[124,32]])
  await stroke(pine, 2.2, [[99,104],[77,97],[64,85],[62,71]])
  await leaf([66,68],[25,50],8,false)
  await leaf([88,88],[75,39],10,true)
  await leaf([97,105],[52,112],9,false)
  await leaf([113,130],[71,135],7,true)
  await leaf([153,68],[185,28],9.5,false)
  await leaf([161,45],[156,14],6,true)
  await leaf([178,76],[220,52],8,false)
  await leaf([150,98],[175,122],7,true)
  await leaf([141,60],[109,28],7.5,false)
  await stroke(pine, 1.8, [[59,61],[49,53],[47,42],[43,36]])
  await blossom(43,35)
  await stroke(pine, 1.8, [[193,68],[207,66],[217,72]])
  await blossom(219,73)
  await fruit(61,83,20)
  await fruit(128,52,15)
  await fruit(184,94,23)

  // Blue stoneware jug, with a hollow handle and painted ivory stripes.
  await stroke(ink, 9, [[155,158],[168,151],[179,151],[185,157],[186,170],[181,184],[171,193],[159,194]])
  await stroke(cobalt, 6, [[156,157],[168,151],[178,151],[184,157],[185,169],[180,182],[169,191],[159,192]])
  await shape(cobalt, [[88,141],[112,146],[152,143],[160,146],[155,159],[160,172],
    [167,188],[167,200],[163,210],[153,218],[109,218],[99,213],[94,204],[92,191],[96,173],[99,159]])
  await shape(mist, [[89,142],[110,146],[152,143],[156,146],[151,150],[108,153],[98,149]])
  await stroke(ink, 2.5, [[91,142],[109,147],[128,147],[154,144]])
  await stroke(paper, 4, [[102,158],[119,161],[137,160],[152,156]])
  for (const x of [102,112,148,156]) {
    const bend = (x - 129) / 8
    await stroke(paper, 3.3, [[x,169],[x + bend,178],[x + 1.5*bend,192],[x + bend,202],[x,208]])
  }
  await stroke(mist, 2, [[127,203],[131,192],[130,180]])
  await stroke(paper, 3, [[130,196],[125,191],[123,187],[127,189],[130,194]])
  await stroke(paper, 3, [[131,191],[136,184],[138,183],[137,187],[132,191]])
  for (const tip of [[125,176],[128,172],[132,172],[136,176],[133,181],[128,181]])
    await stroke(paper, 3.3, [tip,[131,177]])
  await stroke(gold, 3.5, [[131,177]])
  await stroke(mist, 2.4, [[104,211],[119,215],[145,215],[157,211]])

  // A fallen mandarin and a pair of leaves balance the still life on the cloth.
  await leaf([63,190],[35,175],5,false)
  await fruit(66,201,16)
  await leaf([69,188],[91,177],4.5,true)
  await p.click('#colors [data-color="' + orange + '"]')
  await p.locator('#size').press('Home')
  await p.locator('#size').press('ArrowRight')
  await p.locator('#size').press('ArrowRight')
}

export async function exercise({ p, click, assert, en }) {
  await layout(p, assert, 320, 568)
  const rect = await p.locator('#paper').boundingBox()
  // Original color, width, mountain/sun drawing and undo checks.
  for (const [index, points] of [
    [4, [[25,200],[90,110],[160,198]]],
    [3, [[90,200],[195,80],[255,200]]],
    [2, Array.from({ length:40 }, (_, i) => [95 + 30 * Math.cos(i/6),60 + 30 * Math.sin(i/6)])],
  ]) {
    await click('#colors button:nth-child(' + (index + 1) + ')')
    await mouseStroke(p, rect, points)
  }
  assert.ok(await p.isEnabled('#undo'))
  const mountains = await snapshot(p)
  await click('#clear')
  await p.reload()
  await click('#undo')
  assert.equal(await snapshot(p), mountains, 'recover cleared drawing after reopening')
  const oldStroke = await p.evaluateHandle(() => CanvasRenderingContext2D.prototype.stroke)
  await p.evaluate(() => {
    CanvasRenderingContext2D.prototype.stroke = () => { throw Error('Repainted the cleared sheet') }
  })
  try {
    await click('#redo')
  } finally {
    await p.evaluate(fn => { CanvasRenderingContext2D.prototype.stroke = fn }, oldStroke)
    await oldStroke.dispose()
  }
  const blank = await snapshot(p)
  assert.notEqual(blank, mountains)

  await click('#colors button')
  await p.locator('#size').press('End')
  await mouseStroke(p, rect, [[128,128]])
  assert.deepEqual(await pixel(p,400,400), [38,61,77,255])
  assert.equal(await p.isEnabled('#redo'), false, 'new marks start a fresh history branch')
  await click('#eraser')
  await mouseStroke(p, rect, [[122,128],[135,128]])
  assert.equal((await pixel(p,400,400))[3], 0)
  await click('#undo')
  assert.deepEqual(await pixel(p,400,400), [38,61,77,255])

  await click('#colors button')
  const beforeCancel = await snapshot(p)
  const beforeWrite = await saved(p)
  const touch = await p.context().newCDPSession(p)
  await touch.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{ x:rect.x+30,y:rect.y+30 }] })
  await touch.send('Input.dispatchTouchEvent', { type:'touchMove', touchPoints:[{ x:rect.x+65,y:rect.y+60 }] })
  assert.notEqual(await snapshot(p), beforeCancel, 'touch moves paint before lift')
  assert.equal(await saved(p), beforeWrite, 'moving does not write a partial stroke')
  await touch.send('Input.dispatchTouchEvent', { type:'touchCancel', touchPoints:[] })
  await touch.detach()
  assert.equal(await saved(p), beforeWrite)
  assert.equal(await snapshot(p), beforeCancel, 'touch cancel repaints committed marks')
  await click('#colors button')
  await p.mouse.move(rect.x + 10, rect.y + 10)
  await p.mouse.down()
  await layout(p, assert, 360, 800)
  await p.mouse.up()
  assert.equal(await saved(p), beforeWrite, 'resizing during a stroke adds no stray line')
  assert.equal(await snapshot(p), beforeCancel, 'resize restores committed marks')
  await layout(p, assert, 210, 400)

  // A quota error keeps the paper editable and exportable, then retries the current drawing.
  await p.evaluate(() => {
    window.restoreDrawStorage = Storage.prototype.setItem
    Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError') }
  })
  const small = await p.locator('#paper').boundingBox()
  await mouseStroke(p, small, [[50,50],[75,50]])
  assert.ok(await p.isVisible('#retry'))
  assert.match(await p.innerText('#notice'), en ? /Could not save/ : /未能保存/)
  assert.equal(await saved(p), beforeWrite)
  await layout(p, assert, 320, 568)
  await click('#export')
  await p.locator('#original').evaluate(img => img.decode())
  assert.deepEqual(await pixel(p,400,400,true), [38,61,77,255])
  assert.deepEqual(await pixel(p,0,0,true), [255,248,231,255])
  assert.deepEqual(await p.locator('#original').evaluate(img => [img.naturalWidth,img.naturalHeight]), [800,800])
  const downloading = p.waitForEvent('download')
  await click('#download')
  const download = await downloading
  assert.equal(await download.failure(), null)
  assert.match(download.suggestedFilename(), /\.png$/)
  await layout(p, assert, 210, 400)
  await click('#back')
  assert.ok(await p.isVisible('#retry'))
  await p.evaluate(() => {
    Storage.prototype.setItem = window.restoreDrawStorage
    delete window.restoreDrawStorage
  })
  await click('#retry')
  assert.equal(await p.isVisible('#retry'), false)
  const retried = await saved(p)
  assert.equal(JSON.parse(retried).undone.length, 0, 'a new stroke discards the redo branch')
  assert.deepEqual(await pixel(p,188,156), [38,61,77,255])
  await p.reload()
  assert.equal(await saved(p), retried)
  assert.deepEqual(await pixel(p,188,156), [38,61,77,255], 'failed stroke restored after retry')
  await click('#clear')
  await layout(p, assert, 360, 520)
  await paintStillLife(p)
  assert.ok(await p.isEnabled('#undo'))
  for (const [w,h] of [[360,800],[320,568],[210,400],[360,520]]) await layout(p, assert, w, h)
}

export async function reopened({ p, assert, click }) {
  assert.ok(await p.isEnabled('#undo'))
  const artwork = await snapshot(p)
  await p.reload()
  assert.equal(await snapshot(p), artwork, 'reopening restores the still life')

  await p.evaluate(key => localStorage.setItem(key, '{'), key)
  await p.reload()
  assert.ok(await p.isVisible('#retry'))
  assert.equal(await saved(p), '{', 'an unreadable drawing is never overwritten')

  // Load an actual v1 array with an out-of-palette pigment and a one-point stroke.
  const old = [{ color:'#9943a3', width:12, points:[[240,220],[400,400]] },
    { color:'#1b936f', width:20, points:[[100,100]] }]
  await p.evaluate(({ key, old }) => localStorage.setItem(key, JSON.stringify(old)), { key, old })
  await Promise.all([p.waitForNavigation(), click('#retry')])
  assert.deepEqual(await pixel(p,400,400), [153,67,163,255])
  assert.deepEqual(await pixel(p,100,100), [27,147,111,255])
  await click('#undo')
  assert.equal((await pixel(p,100,100))[3], 0)
  await click('#redo')
  await p.reload()
  assert.deepEqual(await pixel(p,100,100), [27,147,111,255])

  // Downloads are restricted inside the host frame. The embedded result must be a real PNG.
  const element = await p.evaluateHandle(() => {
    const iframe = document.createElement('iframe')
    iframe.sandbox = 'allow-scripts allow-same-origin'
    iframe.src = 'index.html'
    iframe.style.cssText = 'position:fixed;inset:0;width:210px;height:400px;border:0'
    document.body.append(iframe)
    return iframe
  })
  const frame = await element.asElement().contentFrame()
  await frame.click('#export')
  await frame.locator('#original').evaluate(img => img.decode())
  assert.ok(await frame.isVisible('#save-hint'))
  assert.ok(await frame.isVisible('#download'))
  const original = await frame.getAttribute('#original', 'src')
  await frame.evaluate(() => {
    window.saves = []
    window.sepzok = { files: { save: async (payload) => {
      window.saves.push(payload)
      if (window.saves.length === 1) throw new Error('Full')
      return { ok: true, where: 'pictures' }
    } } }
  })
  await frame.click('#download')
  assert.match(await frame.innerText('#save-hint'), /失败|Could not save/)
  assert.equal(await frame.getAttribute('#original', 'src'), original)
  await frame.click('#download')
  assert.match(await frame.innerText('#save-hint'), /已保存|Image saved/)
  assert.ok(await frame.evaluate(png => window.saves.length === 2 &&
    window.saves.every(x => x.dataUrl === png && x.mimeType === 'image/png' && x.name.endsWith('.png')), original))
  assert.deepEqual(await pixel(frame,100,100,true), [27,147,111,255])
  assert.equal(await frame.evaluate(() => document.documentElement.scrollWidth), 210)
  await element.evaluate(iframe => iframe.remove())
  await element.dispose()
}

export async function remix({ p, app, assert }) {
  // Extend the editable pigment list and make a mark beside the restored v1 strokes.
  const before = await saved(p)
  const source = app['main.js']
  app['main.js'] = source.replace("['#fff8e7', '象牙白', 'Ivory'],",
    "['#fff8e7', '象牙白', 'Ivory'], ['#ab3576', '莓红', 'Berry'],")
  assert.notEqual(app['main.js'], source)
  await p.reload()
  assert.equal(await saved(p), before)
  await p.click('#colors [data-color="#ab3576"]')
  await mouseStroke(p, await p.locator('#paper').boundingBox(), [[192,192]])
  await p.reload()
  assert.deepEqual(await pixel(p,600,600), [171,53,118,255])
  assert.deepEqual(await pixel(p,400,400), [153,67,163,255])
  assert.deepEqual(await pixel(p,100,100), [27,147,111,255])
}
