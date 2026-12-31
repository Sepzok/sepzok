import type { T } from '../../base.ts'

export const controls = (t: T) => String.raw`
function remember(before) {
  if (JSON.stringify(state) === JSON.stringify(before)) return false
  undo.push(before)
  if (undo.length > 80) undo.shift()
  redo = []
  store()
  update()
  return true
}
function change(patch) {
  const before = state
  state = { ...state, ...patch }
  syncPicker()
  return remember(before)
}
function moveHistory(from, to) {
  if (!from.length) return
  to.push(state)
  state = from.pop()
  syncPicker()
  store()
  update()
}
$('undo').onclick = () => moveHistory(undo, redo)
$('redo').onclick = () => moveHistory(redo, undo)
function sheet(title, html) {
  clearTimeout(toastTimer)
  $('toast').textContent = ''
  if ($('veil').hidden) returnTo = document.activeElement
  $('heading').textContent = title
  $('body').innerHTML = html
  $('veil').hidden = false
  document.querySelector('main').setAttribute('inert', '')
  document.querySelector('aside').scrollTop = 0
  $('close').focus({ preventScroll: true })
}
function close() {
  $('veil').hidden = true
  $('body').replaceChildren()
  document.querySelector('main').removeAttribute('inert')
  returnTo?.focus({ preventScroll: true })
}
$('close').onclick = close
$('veil').onclick = (e) => {
  if (e.target === $('veil')) close()
}
document.addEventListener('keydown', (e) => {
  if (!$('veil').hidden) {
    if (e.key === 'Escape') close()
    return
  }
  if (e.target.matches('input,textarea,select')) return
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault()
    $(e.shiftKey ? 'redo' : 'undo').click()
  }
  if (e.key === ' ' && e.target === document.body) {
    e.preventDefault()
    $('shuffle').click()
  }
})
async function copyValue(value) {
  try {
    await navigator.clipboard.writeText(value)
    say(value.length === 7 ? '${t('已复制 ', 'Copied ')}' + value : '${t('已复制', 'Copied')}')
  } catch {
    sheet('${t('选中后复制', 'Select and copy')}', '<textarea readonly class="manual" rows="6" aria-label="${t('复制内容', 'Copy text')}"></textarea>')
    const el = document.querySelector('.manual')
    el.value = value
    el.select()
  }
}
function bar(colors) {
  const span = document.createElement('div')
  span.className = 'bar'
  for (const c of colors) {
    const i = document.createElement('i')
    i.style.background = c
    span.append(i)
  }
  return span
}
function selected() {
  return state.colors[state.active]
}
function syncPicker() {
  picker = hsv(selected(), picker?.[0] ?? 0)
}
function setAt(i, color) {
  const colors = state.colors.slice()
  colors[i] = color
  change({ colors })
}
function selectColor(i) {
  state = { ...state, active: i }
  syncPicker()
  store()
  update()
}
function makeStrip() {
  $('strip').replaceChildren()
  $('codes').replaceChildren()
  const n = state.colors.length
  document.querySelector('main').style.setProperty('--n', n)
  $('codes').dataset.dense = n > 5
  $('codes').dataset.count = n
  state.colors.forEach((c, i) => {
    const wrap = document.createElement('div')
    wrap.className = 'swatch'
    wrap.innerHTML =
      '<button id="p' + i + '" class="paint"></button><button id="l' + i + '" class="lock"></button>'
    $('strip').append(wrap)
    $('p' + i).onclick = () => {
      if (mode === 'preview') bindSwatch(i)
      else if (mode === 'contrast') {
        if (state.bg === i) change({ active: i, fg: i, bg: state.fg })
        else change({ active: i, fg: i })
      } else if (mode === 'blend') toggleStop(i)
      else selectColor(i)
    }
    $('l' + i).onclick = () => change({ locks: state.locks ^ (1 << i) })
    const b = document.createElement('button')
    b.onclick = () => copyValue(state.colors[i])
    $('codes').append(b)
  })
}
function update() {
  const { active, colors, locks } = state
  if ($('strip').children.length !== colors.length) makeStrip()
  colors.forEach((c, i) => {
    const wrap = $('strip').children[i],
      label = $('codes').children[i],
      lock = $('l' + i),
      on = !!(locks & (1 << i))
    wrap.style.background = c
    wrap.style.color = ink(c)
    const onBoard =
      mode === 'preview'
        ? roleMap(state)[1] === i
        : mode === 'contrast'
          ? i === state.fg
          : mode === 'blend'
            ? state.stops.includes(i)
            : i === active
    $('p' + i).setAttribute('aria-pressed', onBoard)
    $('p' + i).setAttribute('aria-label', '${t('选择 ', 'Select ')}' + c)
    if (lock.getAttribute('aria-pressed') !== String(on)) lock.innerHTML = icon(on ? 'lock' : 'unlock')
    lock.setAttribute('aria-pressed', on)
    lock.setAttribute('aria-label', (on ? '${t('解锁 ', 'Unlock ')}' : '${t('锁定 ', 'Lock ')}') + c)
    label.textContent = c
    label.setAttribute('aria-current', onBoard)
    label.setAttribute('aria-label', '${t('复制 ', 'Copy ')}' + c)
  })
  $('undo').disabled = !undo.length
  $('redo').disabled = !redo.length
  $('shuffle').disabled = locks === (1 << colors.length) - 1
  $('shuffle').lastElementChild.textContent = '${t('换一组', 'Shuffle')}'
  $('rule').setAttribute('aria-label', '${t('配色规则，当前为', 'Harmony, currently ')}' + schemes[state.rule])
  const kept = saved.some(matchesCurrent)
  $('save').setAttribute('aria-pressed', kept)
  $('save').lastElementChild.textContent = kept ? '${t('已收藏', 'Saved')}' : '${t('收藏', 'Save')}'
  if (mode === 'preview') renderCurrent()
  if (mode === 'tune') showPicker()
  if (mode === 'contrast') contrast()
  if (mode === 'blend') blend()
  if (mode === 'photoPanel' && photoReady) paintSamples()
}
function showPanel(id) {
  clearTimeout(toastTimer)
  $('toast').textContent = ''
  mode = id
  document.querySelector('main').classList.toggle('inPreview', id === 'preview')
  document.querySelectorAll('nav button').forEach((b) => {
    const on = b.dataset.panel === id
    $(b.dataset.panel).hidden = !on
    b.setAttribute('aria-pressed', on)
  })
  update()
}
document.querySelectorAll('nav button').forEach((b) => (b.onclick = () => showPanel(b.dataset.panel)))
function showPicker() {
  const c = selected(),
    [h, s, v] = picker
  $('dot').style.background = c
  $('hex').value = c
  $('sv').style.setProperty('--hue', 'hsl(' + h + ' 100% 50%)')
  $('knob').style.cssText = 'left:' + s * 100 + '%;top:' + (1 - v) * 100 + '%;background:' + c
  $('hueKnob').style.cssText = 'left:' + h / 3.6 + '%;background:hsl(' + h + ' 100% 50%)'
  $('rail').setAttribute('aria-valuenow', Math.round(h))
  const kind = $('mode').value
  const channels =
    kind === 'RGB' ? rgb(c) : (kind === 'HSV' ? picker : hsl(c, h)).map((x, i) => Math.round(i ? x * 100 : x))
  channels.forEach((v, i) => {
    const el = $('v' + i)
    el.value = v
    el.previousElementSibling.textContent = kind[i]
    el.setAttribute('aria-label', kind[i] + (kind !== 'RGB' && i ? '${t(' 百分比', ' percent')}' : ''))
  })
}
$('mode').onchange = showPicker
$('copy').onclick = () => copyValue(selected())
$('hex').onchange = (e) => {
  const c = parseHex(e.target.value)
  if (!c) {
    say('${t('请输入三位或六位 HEX 色值', 'Enter a 3- or 6-digit hex code')}')
    showPicker()
    return
  }
  setAt(state.active, c)
  showPicker()
}
for (const input of document.querySelectorAll('#components input,#hex')) {
  input.onfocus = () => input.select()
  input.onkeydown = (e) => {
    if (e.key === 'Enter') input.blur()
    if (e.key === 'Escape') {
      showPicker()
      input.blur()
    }
  }
}
for (let i = 0; i < 3; i++) {
  $('v' + i).onchange = (e) => {
    const v = e.target.value.trim(),
      kind = $('mode').value,
      max = kind === 'RGB' ? 255 : i === 0 ? 360 : 100
    if (!v || !Number.isFinite(+v) || +v < 0 || +v > max) {
      say('${t('数值范围为 0 到 ', 'Enter a number from 0 to ')}' + max)
      showPicker()
      return
    }
    if (kind === 'RGB') {
      const a = rgb(selected())
      a[i] = +v
      setAt(state.active, hex(a))
    } else {
      const a = kind === 'HSL' ? hsl(selected(), picker[0]) : picker.slice()
      a[i] = i ? +v / 100 : +v
      const c = kind === 'HSL' ? fromHSL(...a) : fromHSV(...a)
      setAt(state.active, c)
      picker = kind === 'HSV' ? a : hsv(c, a[0])
    }
    showPicker()
  }
}
function drag(el, onMove, onEnd) {
  let before = null,
    id
  const finish = () => {
    if (before) {
      const old = before
      before = null
      onEnd(old)
    }
  }
  el.onpointerdown = (e) => {
    if (before || e.button !== 0) return
    e.preventDefault()
    id = e.pointerId
    before = state
    el.setPointerCapture(id)
    onMove(e)
  }
  el.onpointermove = (e) => {
    if (before && id === e.pointerId) onMove(e)
  }
  el.onlostpointercapture = finish
  el.onpointerup = finish
  el.onpointercancel = finish
}
function applyPicker() {
  const colors = state.colors.slice()
  colors[state.active] = fromHSV(...picker)
  state = { ...state, colors }
  update()
}
drag(
  $('sv'),
  (e) => {
    const r = $('sv').getBoundingClientRect()
    picker[1] = clamp((e.clientX - r.x) / r.width)
    picker[2] = 1 - clamp((e.clientY - r.y) / r.height)
    applyPicker()
  },
  remember,
)
drag(
  $('rail'),
  (e) => {
    const r = $('hue').getBoundingClientRect()
    picker[0] = clamp((e.clientX - r.x) / r.width) * 360
    applyPicker()
  },
  remember,
)
for (const el of [$('sv'), $('rail')])
  el.onkeydown = (e) => {
    if (!e.key.startsWith('Arrow')) return
    e.preventDefault()
    const old = state,
      amount = (e.shiftKey ? 10 : 1) * (['ArrowUp', 'ArrowRight'].includes(e.key) ? 1 : -1)
    if (el === $('rail')) picker[0] = clamp(picker[0] + amount, 0, 360)
    else {
      const i = ['ArrowRight', 'ArrowLeft'].includes(e.key) ? 1 : 2
      picker[i] = clamp(picker[i] + amount / 100)
    }
    applyPicker()
    remember(old)
  }
`
