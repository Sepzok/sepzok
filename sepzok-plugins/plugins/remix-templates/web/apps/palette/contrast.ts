import type { T } from '../../base.ts'

export const contrast = (t: T) => String.raw`
// Contrast and gradients share the palette by index.
function colorButton(c, index, active, action) {
  const b = document.createElement('button')
  b.style.background = c
  b.style.color = ink(c)
  b.setAttribute('aria-label', '${t('颜色 ', 'Color ')}' + (index + 1) + ' ' + c)
  b.setAttribute('aria-pressed', active)
  if (active) b.innerHTML = icon('check')
  b.onclick = action
  return b
}
function pairValue(i) {
  return i === -1 ? '#FFFFFF' : i === -2 ? '#000000' : state.colors[i]
}
function choosePair(role) {
  const other = role === 'fg' ? 'bg' : 'fg'
  sheet(
    role === 'fg' ? '${t('选择文字色', 'Text color')}' : '${t('选择背景色', 'Background color')}',
    '<div id="pairs" class="choices"></div><div class="flex" id="bw"></div><div id="specific"></div>',
  )
  function use(i) {
    change({ [role]: i, [other]: i === state[other] ? state[role] : state[other] })
    close()
  }
  for (const i of [-1, -2]) {
    const b = document.createElement('button')
    b.className = 'outline'
    b.innerHTML = '<i style="background:' + pairValue(i) + '"></i>' + (i === -1 ? '${t('纯白', 'White')}' : '${t('纯黑', 'Black')}')
    b.onclick = () => use(i)
    $('bw').append(b)
  }
  state.colors.forEach((c, i) => {
    const b = colorButton(c, i, i === state[role], () => use(i))
    $('pairs').append(b)
  })
  if (state[role] < 0) return
  const b = document.createElement('button')
  b.className = 'outline'
  b.style.width = '100%'
  b.textContent = '${t('精调', 'Edit ')}' + (role === 'fg' ? '${t('文字色', 'text')}' : '${t('背景色', 'background')}') + ' ' + state.colors[state[role]]
  b.onclick = () => {
    close()
    selectColor(state[role])
    showPanel('tune')
  }
  $('specific').append(b)
}
$('fg').onclick = () => choosePair('fg')
$('bg').onclick = () => choosePair('bg')
$('flip').onclick = () => change({ fg: state.bg, bg: state.fg })
function contrast() {
  const { colors, fg, bg } = state,
    a = pairValue(fg),
    b = pairValue(bg),
    r = ratio(a, b)
  for (const id of ['fg', 'bg']) {
    const c = pairValue(state[id])
    $(id).querySelector('i').style.background = c
    $(id).querySelector('b').textContent = c
  }
  $('sample').style.color = a
  $('sample').style.background = b
  $('ratio').textContent = (Math.floor(r * 100) / 100).toFixed(2) + ' : 1'
  $('rating').textContent =
    r >= 7 ? '${t('正文 AAA 通过', 'AAA pass')}' : r >= 4.5 ? '${t('正文 AA 通过', 'AA pass')}' : r >= 3 ? '${t('仅大字 AA 通过', 'AA large only')}' : '${t('对比度不足', 'Low contrast')}'
  $('rating').style.color = r >= 4.5 ? '#04735b' : '#ab451b'
  $('fix').hidden = r >= 4.5 || fg < 0
  $('fix').textContent = state.locks & (1 << fg) ? '${t('文字色已锁定', 'Text color is locked')}' : '${t('调整至 AA', 'Meet AA')}'
  $('fix').disabled = !!(state.locks & (1 << fg))
}
$('fix').onclick = () => {
  const { colors, fg, bg } = state,
    c = colors[fg],
    back = pairValue(bg)
  const [h, s, l] = hsl(c)
  for (let i = 1; i <= 1000; i++) {
    for (const sign of [-1, 1]) {
      const color = fromHSL(h, s, clamp(l + (sign * i) / 1000))
      if (ratio(color, back) >= 4.5) {
        setAt(fg, color)
        return
      }
    }
  }
}
function gradient() {
  return 'linear-gradient(' + state.angle + 'deg, ' + state.stops.map((i) => state.colors[i]).join(', ') + ')'
}
function toggleStop(i) {
  const on = state.stops.includes(i)
  if (on && state.stops.length === 2) {
    say('${t('渐变至少需要两个颜色', 'A gradient needs at least two colors')}')
    return
  }
  const stops = on ? state.stops.filter((n) => n !== i) : [...state.stops, i].sort((a, b) => a - b)
  change({ stops })
}
$('reverse').onclick = () => change({ angle: (state.angle + 180) % 360 })
function blend() {
  $('angle').value = state.angle
  paintGradient()
}
function paintGradient() {
  $('blendView').style.background = gradient()
  $('deg').textContent = state.angle + '°'
}
let angleStart = null
$('angle').oninput = (e) => {
  if (!angleStart) angleStart = state
  state = { ...state, angle: Number(e.target.value) }
  paintGradient()
}
$('angle').onchange = () => {
  if (angleStart) {
    remember(angleStart)
    angleStart = null
  }
}
$('gradientCSS').onclick = () => copyValue('background: ' + gradient() + ';')
$('gradientPNG').onclick = () => {
  const c = document.createElement('canvas')
  c.width = 1920
  c.height = 1080
  const ctx = c.getContext('2d'),
    a = (state.angle * Math.PI) / 180,
    dx = Math.sin(a),
    dy = -Math.cos(a)
  const w = c.width / 2,
    h = c.height / 2,
    l = w * Math.abs(dx) + h * Math.abs(dy)
  const g = ctx.createLinearGradient(w - l * dx, h - l * dy, w + l * dx, h + l * dy)
  state.stops.forEach((k, i) => g.addColorStop(i / (state.stops.length - 1), state.colors[k]))
  ctx.fillStyle = g
  ctx.fillRect(0, 0, c.width, c.height)
  download(c, '${t('渐变背景', 'Gradient')}')
}
`
