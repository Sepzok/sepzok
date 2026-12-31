import type { Page, T } from '../base.ts'

const icons = {
  nib: 'M4 19l2-6L16 3l5 5-10 10-7 2z M6 13l5 5 M14 5l5 5',
  export: 'M12 15V3m-4 4 4-4 4 4 M5 13v6h14v-6',
  undo: 'M9 5 4 10l5 5 M5 10h9a6 6 0 0 1 6 6v2',
  redo: 'm15 5 5 5-5 5 M19 10h-9a6 6 0 0 0-6 6v2',
  erase: 'm4 13 9-9a2 2 0 0 1 3 0l4 4a2 2 0 0 1 0 3l-8 8H9l-5-5z M8 9l8 7 M12 19h8',
  clear: 'M5 6h14 M9 6V3h6v3 M7 6l1 14h8l1-14 M10 10v6m4-6v6',
}
function icon(name: keyof typeof icons) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]}"/></svg>`
}

const markup = (t: T) => `
<section class="studio">
  <div class="mast">
    <h1><span class="stamp">${icon('nib')}</span>${t('随手画', 'Sketch')}</h1>
    <button id="export">${icon('export')}${t('导出', 'Export')}</button>
  </div>
  <div id="feedback" hidden><button id="retry">${t('重试', 'Retry')}</button></div>
  <div class="desk"><canvas width="800" height="800" id="paper" aria-label="${t('画布', 'Canvas')}"></canvas></div>
  <div class="tools">
    <div id="colors" role="group" aria-label="${t('画笔颜色', 'Brush colors')}"></div>
    <div class="brush-line">
      <label for="size">${t('粗细', 'Size')}</label>
      <input type="range" id="size" min="3" max="45" value="12" aria-label="${t('笔刷粗细', 'Brush size')}">
      <output for="size" id="width-value"></output>
      <button id="eraser" aria-pressed="false">${icon('erase')}${t('橡皮擦', 'Eraser')}</button>
    </div>
    <div class="history">
      <button id="undo">${icon('undo')}${t('撤销', 'Undo')}</button>
      <button id="redo">${icon('redo')}${t('重做', 'Redo')}</button>
      <button id="clear">${icon('clear')}${t('清空', 'Clear')}</button>
    </div>
  </div>
</section>
<section id="print" hidden aria-labelledby="print-title">
  <div class="mast"><h2 id="print-title">${t('作品原图', 'Your drawing')}</h2>
    <button id="back">${t('返回画板', 'Back to sketch')}</button></div>
  <div class="desk"><img id="original" alt="${t('作品原图', 'Full-size drawing')}"></div>
  <div class="print-foot">
    <small id="save-hint" role="status"></small>
    <button id="download">${t('保存图片', 'Save image')}</button>
  </div>
</section>`

const css = `
:root { --desk:#193d37; --type:#f7edd6; --brass:#f7c86e; --rule:#557169; --sheet:#fff8e7; }
body { display:flex; min-height:100vh; color:var(--type); background-color:var(--desk);
  background-image:repeating-linear-gradient(100deg, transparent 0 3px, #ffffff03 3px 4px); }
main { padding:8px 16px; padding-top:max(8px, env(safe-area-inset-top)); padding-bottom:max(8px, env(safe-area-inset-bottom));
  margin:auto; width:100%; max-width:500px; height:min(100vh, calc(100vw + 166px), 666px); display:flex; }
main > header, #notice:empty { display:none; }
main > section { flex:1; display:flex; flex-direction:column; gap:0; padding:0; margin:0; background:none; box-shadow:none; border-radius:0; }
.studio svg { width:17px; height:17px; flex:none; }
.mast, .mast h1, button, .brush-line, .history, .print-foot, #feedback { display:flex; align-items:center; }
button, #download { justify-content:center; min-height:34px; padding:3px 10px; border-radius:5px;
  background:transparent; color:var(--type); font:600 13px/1.1 system-ui,sans-serif; gap:5px; white-space:nowrap; }
button:disabled { opacity:.47; cursor:default; }
.mast { justify-content:space-between; flex:none; min-height:40px; }
.mast h1, .mast h2 { font:700 27px/1.1 Georgia,"Songti SC","Noto Serif CJK SC",serif; letter-spacing:-.03em; }
.mast h1 { gap:9px; }
:lang(en) .mast h1 { font-style:italic; font-size:31px; }
.stamp { display:grid; place-items:center; width:26px; height:26px; transform:rotate(-5deg);
  background:var(--brass); color:var(--desk); border-radius:6px 4px 5px 3px; }
.stamp svg { width:21px; height:21px; }
#export, #back { border:1px solid #7f9485; }
.desk { display:flex; flex:1; min-height:0; justify-content:center; align-items:center; padding:6px 0 9px; }
#paper, #original { display:block; width:auto; height:auto; max-width:100%; max-height:100%; aspect-ratio:1;
  background:var(--sheet); box-shadow:1px 2px 0 #bdb6a2, 2px 4px 0 #e8dec7, 3px 6px 5px #09201e75; }
#paper { touch-action:none; cursor:crosshair; }
.tools { flex:none; }
#colors { display:flex; align-items:center; padding:1px 2px; border-bottom:1px solid var(--rule); }
#colors button { position:relative; flex:1; height:38px; min-width:0; padding:0; border:none; background:none; }
#colors button::before { content:""; position:absolute; inset:8px 3px; background-color:var(--pigment);
  background-image:linear-gradient(164deg,#ffffff20 0 32%,transparent 34%),linear-gradient(0deg,#0003 0 12%,transparent 14%);
  clip-path:polygon(4% 4%,88% 0,100% 14%,96% 89%,85% 100%,3% 94%,0 69%); }
#colors button[aria-pressed=true]::after { content:""; position:absolute; width:6px; height:6px; bottom:0;
  border-radius:1px; transform:rotate(45deg); background:var(--type); }
.brush-line { min-height:40px; gap:9px; }
.brush-line label, .brush-line output { font:600 12px/1 system-ui,sans-serif; color:var(--type); }
.brush-line output { min-width:34px; white-space:nowrap; font-weight:450; }
#size { flex:1; min-width:18px; width:0; height:34px; min-height:34px; margin:0; padding:0; border:0; background:none;
  -webkit-appearance:none; cursor:pointer; }
#size::-webkit-slider-runnable-track { height:4px; border-radius:3px; background:linear-gradient(to right,var(--brass) var(--level),#769087 var(--level)); }
#size::-webkit-slider-thumb { -webkit-appearance:none; margin-top:-6px; width:16px; height:16px; border-radius:50%; background:var(--type); border:2px solid var(--desk); box-shadow:0 0 0 1px var(--brass); }
#eraser { border:1px solid var(--rule); min-height:31px; }
#eraser[aria-pressed=true], #download { background:var(--brass); color:var(--desk); }
.history { border-top:1px solid var(--rule); gap:8px; }
.history button { min-height:35px; padding:3px 4px; }
#clear { margin-left:auto; }
#feedback { flex:none; gap:3px; color:#432b16; background:#ffe7b6; padding:1px 5px; border-radius:3px; }
#feedback #notice, #feedback button { color:inherit; font-size:12px; }
#feedback #notice { flex:1; padding:2px; background:none; }
#retry { text-decoration:underline; }
.print-foot { min-height:46px; justify-content:space-between; gap:4px; }
.print-foot small { font:12px/1.3 system-ui,sans-serif; color:var(--type); }
#download { display:inline-flex; align-items:center; text-decoration:none; }
:focus-visible { outline:2px solid var(--brass); outline-offset:1px; }
@media (min-width:300px) and (min-height:550px) {
  main { height:min(100vh, calc(100vw + 238px), 738px); }
  .mast { min-height:54px; }
  #export, #back, #eraser, #size, .history button { min-height:44px; }
  #colors button { height:48px; }
  #colors button::before { inset-block:11px; }
  .brush-line { min-height:56px; }
  .history { padding-top:3px; }
}
@media (min-width: 320px) and (min-height: 720px) and (max-aspect-ratio: 9/16) {
  main { height:min(100vh, calc(100vw + min(44vh, 390px)), 890px); }
  .mast { min-height:68px; }
  #colors button { height:62px; }
  #colors button::before { inset-block:14px; }
  #colors button[aria-pressed=true]::after { bottom:3px; }
  .brush-line { min-height:76px; }
  .history { padding-top:9px; }
  .history button, #export, #eraser, #size { min-height:48px; font-size:15px; }
}
@media (max-width:280px) {
  main { padding-inline:8px; }
  .mast h1, :lang(en) .mast h1, .mast h2 { font-size:22px; }
  .mast h1 { gap:5px; } .stamp { width:20px; height:20px; } .stamp svg { width:16px; height:16px; }
  #colors button::before { left:2px; right:2px; }
  .brush-line, .history { gap:4px; } .brush-line output { min-width:28px; }
  button, #download { font-size:12px; padding-inline:5px; } .studio svg { width:14px; }
}
`

const logic = String.raw`
// Each swatch is [pigment, Chinese name, English name]. Brush sizes use paper pixels.
const palette = [
  ['#263d4d', '墨蓝', 'Ink'], ['#356cb3', '钴蓝', 'Cobalt'], ['#9abecb', '雾蓝', 'Mist'],
  ['#256752', '松绿', 'Pine'], ['#87a45e', '草绿', 'Fern'], ['#b95045', '砖红', 'Brick'],
  ['#eb703a', '橘红', 'Tangerine'],
  ['#f3b449', '金黄', 'Ochre'], ['#fff8e7', '象牙白', 'Ivory'],
]
const canvas = $('paper'), ctx = canvas.getContext('2d')
const extent = canvas.width
const size = $('size')
let color = palette[0][0], erasing = false, active = null
$('feedback').prepend($('notice'))

// A plain array from the first release is the visible part of the timeline.
let strokes = [], undone = []

function persist() {
  $('feedback').hidden = save({ strokes, undone })
}
on('retry', persist)

function updateBrush() {
  for (const button of $('colors').children)
    button.setAttribute('aria-pressed', !erasing && button.dataset.color === color)
  $('eraser').setAttribute('aria-pressed', erasing)
  $('width-value').value = size.value + ' px'
  const level = (size.value - size.min) / (size.max - size.min)
  size.style.setProperty('--level', 100 * level + '%')
}
for (const [pigment, zh, en] of palette) {
  const button = document.createElement('button')
  button.style.setProperty('--pigment', pigment)
  button.dataset.color = pigment
  button.setAttribute('aria-label', t(zh, en))
  button.title = t(zh, en)
  button.onclick = () => { color = pigment; erasing = false; updateBrush() }
  $('colors').append(button)
}
on('eraser', () => { erasing = !erasing; updateBrush() })
size.oninput = updateBrush

function stamp(stroke, from, to) {
  ctx.globalCompositeOperation = stroke.erase ? 'destination-out' : 'source-over'
  ctx.fillStyle = ctx.strokeStyle = stroke.color
  ctx.lineWidth = stroke.width
  ctx.lineCap = 'round'
  ctx.beginPath()
  if (!from) {
    ctx.arc(to[0], to[1], stroke.width / 2, 0, 2 * Math.PI)
    ctx.fill()
  } else {
    ctx.moveTo(...from)
    ctx.lineTo(...to)
    ctx.stroke()
  }
}
function redraw() {
  ctx.clearRect(0, 0, extent, extent)
  const first = strokes.findIndex(stroke => stroke.clear) + 1
  for (let i = first; i < strokes.length; i++) {
    const stroke = strokes[i]
    stroke.points.forEach((point, index) => stamp(stroke, stroke.points[index - 1], point))
  }
}
function historyButtons() {
  $('undo').disabled = !!active || !strokes.length
  $('redo').disabled = !!active || !undone.length
  $('clear').disabled = !!active || !strokes.length || !!strokes[strokes.length - 1].clear
  $('export').disabled = !!active
}
function commit(stroke) {
  strokes.push(stroke)
  undone = []
  historyButtons()
  persist()
}
on('undo', () => { undone.push(strokes.pop()); redraw(); historyButtons(); persist() })
on('redo', () => { strokes.push(undone.pop()); redraw(); historyButtons(); persist() })
on('clear', () => {
  // Keep the last sheet recoverable after reopening without archiving every cleared sheet.
  const previous = strokes.findIndex(stroke => stroke.clear)
  if (previous >= 0) strokes = strokes.slice(previous + 1)
  ctx.clearRect(0, 0, extent, extent)
  commit({ clear: true })
})

function point(event, rect) {
  return [Math.round((event.clientX - rect.left) * extent / rect.width),
    Math.round((event.clientY - rect.top) * extent / rect.height)]
}
function extend(event, rect) {
  const stroke = active.stroke
  const next = point(event, rect), last = stroke.points[stroke.points.length - 1]
  if (last[0] === next[0] && last[1] === next[1]) return
  stamp(stroke, last, next)
  stroke.points.push(next)
}
canvas.onpointerdown = event => {
  if (!event.isPrimary || event.button !== 0 || active) return
  canvas.setPointerCapture(event.pointerId)
  const rect = canvas.getBoundingClientRect()
  const start = point(event, rect)
  const stroke = { color, width: Number(size.value), points: [start] }
  if (erasing) stroke.erase = true
  active = { pointer: event.pointerId, stroke, rect }
  stamp(stroke, null, start)
  historyButtons()
}
function cancelStroke() {
  if (!active) return
  active = null
  redraw()
  historyButtons()
}
function currentRect(event) {
  if (!active || active.pointer !== event.pointerId) return null
  const rect = canvas.getBoundingClientRect(), start = active.rect
  if (rect.width !== start.width || rect.top !== start.top || rect.left !== start.left) {
    cancelStroke()
    return null
  }
  return rect
}
canvas.onpointermove = event => {
  const rect = currentRect(event)
  if (!rect) return
  const samples = event.getCoalescedEvents ? event.getCoalescedEvents() : []
  for (const sample of samples) extend(sample, rect)
  extend(event, rect)
}
canvas.onpointerup = event => {
  const rect = currentRect(event)
  if (!rect) return
  extend(event, rect)
  const stroke = active.stroke
  active = null
  commit(stroke)
}
canvas.onpointercancel = canvas.onlostpointercapture = event => {
  if (active && active.pointer === event.pointerId) cancelStroke()
}

on('export', () => {
  const image = document.createElement('canvas')
  image.width = image.height = extent
  const out = image.getContext('2d')
  out.fillStyle = getComputedStyle(canvas).backgroundColor
  out.fillRect(0, 0, extent, extent)
  out.drawImage(canvas, 0, 0)
  const png = image.toDataURL('image/png')
  $('original').src = png
  $('save-hint').textContent = 'PNG · ' + extent + ' × ' + extent
  document.querySelector('.studio').hidden = true
  $('print').hidden = false
  $('back').focus()
})
// A standalone page downloads locally. Inside the host only its file API may save.
on('download', async () => {
  const dataUrl = $('original').src
  const name = t('随手画', 'Sketch') + '.png'
  const status = $('save-hint')
  $('download').disabled = $('back').disabled = true
  status.textContent = t('正在保存…', 'Saving…')
  try {
    if (window.self === window.top) {
      const link = document.createElement('a')
      link.href = dataUrl
      link.download = name
      link.click()
      status.textContent = t('已开始下载', 'Download started')
    } else {
      const result = await window.sepzok.files.save({ name, mimeType: 'image/png', dataUrl })
      if (!result?.ok) throw new Error('Save failed')
      status.textContent = result.where === 'browser'
        ? t('已开始下载', 'Download started') : t('图片已保存', 'Image saved')
    }
  } catch {
    status.textContent = t('保存失败，请重试', 'Could not save. Try again.')
  } finally {
    $('download').disabled = $('back').disabled = false
  }
})
on('back', () => {
  $('print').hidden = true
  document.querySelector('.studio').hidden = false
  $('original').removeAttribute('src')
  $('export').focus()
})
updateBrush()
try {
  const stored = load([])
  strokes = Array.isArray(stored) ? stored : stored.strokes
  undone = Array.isArray(stored) ? [] : stored.undone
  if (!Array.isArray(strokes) || !Array.isArray(undone)) throw new Error('Invalid drawing')
  redraw()
  historyButtons()
} catch {
  // Keep the saved document intact if storage is unreachable or the record is unreadable.
  notice(t('无法读取保存的画稿，请重试', 'Could not open the saved drawing. Try again.'))
  $('feedback').hidden = false
  $('export').disabled = true
  canvas.hidden = document.querySelector('.tools').hidden = true
  on('retry', () => location.reload())
}
`

export const draw = (t: T): Page => ({
  html: markup(t),
  css,
  js: logic,
  test: "pocketTest.click('#colors button');pocketTest.expectText('#undo','" + t('撤销', 'Undo') + "')",
})
