import type { T } from '../../base.ts'

export const photo = (t: T) => String.raw`
// Image pixels are read locally. Resampling is confined to the palette analysis.
let photoReady = false,
  dominant = [],
  point = [0, 0],
  pixel,
  photoId = 0
const reader = document.createElement('canvas'),
  cx = reader.getContext('2d', { willReadFrequently: true })
reader.width = reader.height = 1
function lab(r, g, b) {
  r = linear(r / 255)
  g = linear(g / 255)
  b = linear(b / 255)
  const l = Math.cbrt(0.41222147 * r + 0.53633254 * g + 0.05144599 * b)
  const m = Math.cbrt(0.2119035 * r + 0.68069955 * g + 0.10739696 * b)
  const s = Math.cbrt(0.08830246 * r + 0.28171884 * g + 0.6299787 * b)
  return [
    0.21045426 * l + 0.79361779 * m - 0.00407205 * s,
    1.9779985 * l - 2.42859221 * m + 0.45059371 * s,
    0.02590404 * l + 0.78277177 * m - 0.80867577 * s,
  ]
}
const distance = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2
function extract(img) {
  const canvas = document.createElement('canvas'),
    ctx = canvas.getContext('2d')
  const scale = Math.min(1, 180 / Math.max(img.naturalWidth, img.naturalHeight))
  const w = (canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))),
    h = (canvas.height = Math.max(1, Math.round(img.naturalHeight * scale)))
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(img, 0, 0, w, h)
  const a = ctx.getImageData(0, 0, w, h).data,
    histogram = new Map()
  for (let i = 0; i < a.length; i += 4) {
    if (a[i + 3] < 128) continue
    const id = (a[i] << 16) + (a[i + 1] << 8) + a[i + 2],
      x = (i / 4) % w,
      y = Math.floor(i / 4 / w)
    if (!histogram.has(id))
      histogram.set(id, {
        lab: lab(a[i], a[i + 1], a[i + 2]),
        count: 0,
        c: hex(a.subarray(i, i + 3)),
        sx: 0,
        sy: 0,
        rim: 0,
      })
    const cell = histogram.get(id)
    cell.count++
    cell.sx += x
    cell.sy += y
    if (!x || !y || x === w - 1 || y === h - 1) cell.rim++
  }
  const data = [...histogram.values()].sort((a, b) => b.count - a.count)
  if (!data.length) throw Error('empty')
  // Flat artwork: keep exact inks, ignore a continuous outer frame and read in spatial order.
  const solids = data.filter((p) => p.count >= 0.025 * w * h)
  if (solids.length && solids.reduce((n, p) => n + p.count, 0) > 0.64 * w * h) {
    const blocks = (
      solids.length > 5 ? solids.filter((p) => p.rim < 0.8 * (2 * w + 2 * h - 4)) : solids
    ).slice(0, 5)
    const spread = (k) => {
      const v = blocks.map((p) => p[k] / p.count)
      return Math.max(...v) - Math.min(...v)
    }
    const axis = spread('sx') / w > spread('sy') / h ? 'sx' : 'sy'
    return blocks.sort((a, b) => a[axis] / a.count - b[axis] / b.count).map((p) => p.c)
  }
  const centers = [data[0].lab]
  while (centers.length < 5) {
    let best = 0,
      next = null
    for (const p of data) {
      const d = Math.min(...centers.map((c) => distance(p.lab, c)))
      if (d < 0.0009) continue
      const score = d * Math.sqrt(p.count)
      if (score > best) {
        next = p.lab
        best = score
      }
    }
    if (!next) break
    centers.push(next)
  }
  let groups
  for (let k = 0; k < 9; k++) {
    groups = centers.map(() => ({ total: 0, mean: [0, 0, 0], nearest: Infinity }))
    for (const p of data) {
      let idx = 0,
        min = Infinity
      for (let i = 0; i < centers.length; i++) {
        const d = distance(p.lab, centers[i])
        if (d < min) {
          min = d
          idx = i
        }
      }
      const g = groups[idx]
      p.group = idx
      g.total += p.count
      for (let n = 0; n < 3; n++) g.mean[n] += p.count * p.lab[n]
    }
    groups.forEach((g, i) => {
      if (g.total) centers[i] = g.mean.map((x) => x / g.total)
    })
  }
  for (const p of data) {
    const g = groups[p.group],
      d = distance(p.lab, centers[p.group])
    if (d < g.nearest) {
      g.nearest = d
      g.c = p.c
    }
  }
  return groups
    .filter((g) => g.total)
    .sort((a, b) => b.total - a.total)
    .map((g) => g.c)
}
function paintSamples() {
  $('dominants').replaceChildren()
  dominant.forEach((c, i) => {
    $('dominants').append(
      colorButton(c, i, c === pixel, () => {
        pixel = c
        $('aim').hidden = true
        paintSamples()
      }),
    )
  })
  $('pixel').querySelector('i').style.background = pixel
  $('pixel').querySelector('span').textContent = pixel
  $('pick').disabled = !!(state.locks & (1 << state.active))
  $('pick').textContent = $('pick').disabled ? '${t('选中色已锁定', 'Selected color is locked')}' : '${t('替换选中色', 'Use sample')}'
  $('adopt').disabled = dominant.length < 2 || state.locks === (1 << state.colors.length) - 1
}
async function loadImage(file) {
  if (!file) return
  const id = ++photoId,
    u = URL.createObjectURL(file),
    img = new Image()
  try {
    img.src = u
    await img.decode()
    if (id !== photoId) return
    const samples = extract(img)
    const pic = $('photo')
    pic.src = u
    await pic.decode()
    if (id !== photoId) return
    dominant = samples
    pixel = samples[0]
    photoReady = true
    $('droparea').hidden = true
    $('aim').hidden = true
    for (const name of ['photoWrap', 'sampling', 'dominants', 'photoActions']) $(name).hidden = false
    showPanel('photoPanel')
  } catch (err) {
    if (id === photoId) say(err.message === 'empty' ? '${t('没有找到不透明的颜色', 'No opaque colors found')}' : '${t('图片无法读取，请换一张重试', 'Cannot read this image. Try another one.')}')
  } finally {
    URL.revokeObjectURL(u)
  }
}
$('droparea').onclick = $('replace').onclick = () => $('file').click()
$('file').onchange = (e) => {
  loadImage(e.target.files[0])
  e.target.value = ''
}
document.ondragover = (e) => {
  if (e.dataTransfer.types.includes('Files')) e.preventDefault()
}
document.ondrop = (e) => {
  if (!e.dataTransfer.files.length) return
  e.preventDefault()
  if ($('veil').hidden) loadImage(e.dataTransfer.files[0])
}
document.onpaste = (e) => {
  if (!$('veil').hidden) return
  const file = e.clipboardData.files[0]
  if (file) {
    e.preventDefault()
    loadImage(file)
    return
  }
  if (e.target.matches('input,textarea')) return
  const text = e.clipboardData.getData('text/plain')
  if (parseText(text).length) {
    e.preventDefault()
    importer(text)
  }
}
function locate() {
  const wrap = $('photoWrap').getBoundingClientRect(),
    p = $('photo').getBoundingClientRect()
  const x = p.left - wrap.left + point[0] * p.width,
    y = p.top - wrap.top + point[1] * p.height
  $('aim').style.cssText = 'left:' + x + 'px;top:' + y + 'px;background:' + pixel
  $('zoom').style.left = clamp(x - 48, 0, wrap.width - 96) + 'px'
  $('zoom').style.top = y - 126 + 'px'
}
new ResizeObserver(() => {
  if (photoReady && !$('aim').hidden) locate()
}).observe($('photoWrap'))
drag(
  $('photoWrap'),
  (e) => {
    const img = $('photo'),
      r = img.getBoundingClientRect()
    const w = img.naturalWidth,
      h = img.naturalHeight
    const x = clamp(Math.floor(((e.clientX - r.left) * w) / r.width), 0, w - 1),
      y = clamp(Math.floor(((e.clientY - r.top) * h) / r.height), 0, h - 1)
    point = [(x + 0.5) / w, (y + 0.5) / h]
    cx.fillStyle = '#ffffff'
    cx.fillRect(0, 0, 1, 1)
    cx.drawImage(img, x, y, 1, 1, 0, 0, 1, 1)
    pixel = hex(cx.getImageData(0, 0, 1, 1).data.slice(0, 3))
    const zoom = $('zoom'),
      z = zoom.getContext('2d')
    z.fillStyle = 'white'
    z.fillRect(0, 0, 160, 160)
    z.imageSmoothingEnabled = false
    z.drawImage(img, x - 7, y - 7, 15, 15, 0, 0, 160, 160)
    z.strokeStyle = ink(pixel)
    z.lineWidth = 2
    z.strokeRect(74, 74, 12, 12)
    zoom.hidden = false
    $('aim').hidden = false
    locate()
    paintSamples()
  },
  () => {
    $('zoom').hidden = true
  },
)
$('pixel').onclick = () => copyValue(pixel)
$('pick').onclick = () => {
  setAt(state.active, pixel)
  say('${t('已替换选中色', 'Color replaced')}')
}
$('adopt').onclick = () => {
  if (state.locks) {
    const colors = state.colors.slice()
    let n = 0
    for (let i = 0; i < colors.length && n < dominant.length; i++)
      if (!(state.locks & (1 << i))) colors[i] = dominant[n++]
    change({ colors, rule: 0 })
  } else change({ ...newBoard(dominant.slice()), words: state.words ?? {} })
  say('${t('已应用图片配色', 'Photo palette applied')}')
}
// Palette size and order are edited in one transaction.
$('manage').onclick = () => {
  let items = state.colors.map((c, i) => ({ c, i }))
  sheet(
    '${t('编辑色板', 'Edit palette')}',
    '<div id="editList"></div><div class="between"><label id="addColor"><input id="extra" aria-label="${t('选择要添加的颜色', 'Choose a color to add')}" type="color" value="#ffffff">${t('新颜色', 'New color')}</label><button class="soft" id="add">${t('＋ 添加颜色', '+ Add color')}</button></div><button class="dark" id="done">${t('完成', 'Done')}</button>',
  )
  function list() {
    $('editList').replaceChildren()
    items.forEach((item, i) => {
      const row = document.createElement('div')
      row.innerHTML =
        '<i></i><span>' +
        item.c +
        '</span><button class="up" aria-label="${t('前移', 'Move up')}">' +
        icon('down') +
        '</button><button aria-label="${t('后移', 'Move down')}">' +
        icon('down') +
        '</button><button aria-label="${t('移除', 'Remove')}">' +
        icon('del') +
        '</button>'
      row.firstChild.style.background = item.c
      const [up, down, del] = row.querySelectorAll('button')
      up.disabled = i === 0
      down.disabled = i === items.length - 1
      del.disabled = items.length <= 2
      up.onclick = () => {
        items.splice(i - 1, 0, items.splice(i, 1)[0])
        list()
      }
      down.onclick = () => {
        items.splice(i + 1, 0, items.splice(i, 1)[0])
        list()
      }
      del.onclick = () => {
        items.splice(i, 1)
        list()
      }
      $('editList').append(row)
    })
    $('add').disabled = items.length >= 8
  }
  $('add').onclick = () => {
    items.push({ c: $('extra').value.toUpperCase(), i: null })
    list()
  }
  $('done').onclick = () => {
    const locate = (i) => items.findIndex((x) => x.i === i)
    const oldPair = (i) => i < 0 || locate(i) >= 0
    let fg = 0,
      bg = items.length - 1
    if (oldPair(state.fg) && oldPair(state.bg)) {
      fg = state.fg < 0 ? state.fg : locate(state.fg)
      bg = state.bg < 0 ? state.bg : locate(state.bg)
    }
    const locks = items.reduce((n, x, i) => (x.i !== null && state.locks & (1 << x.i) ? n | (1 << i) : n), 0)
    const stops = items.flatMap((x, i) => (x.i === null || state.stops.includes(x.i) ? [i] : []))
    const roles = state.roles
      ? editableRoles(state).map((k, i) => (k < 0 ? k : locate(k) >= 0 ? locate(k) : i % items.length))
      : null
    change({
      roles,
      colors: items.map((x) => x.c),
      active: Math.max(0, locate(state.active)),
      locks,
      fg,
      bg,
      stops: stops.length >= 2 ? stops : items.map((_, i) => i),
    })
    close()
  }
  list()
}
`
