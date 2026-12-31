import{n as e}from"./rolldown-runtime-BWaJ3C7D.js";import{A as t,M as n,j as r}from"./index-D8LlU8FH.js";var i,ee;function a(){return(a=e((()=>{i=`
* {
  box-sizing: border-box;
}
body {
  margin: 0;
  font:
    16px/1.45 system-ui,
    sans-serif;
  background: var(--paper);
  color: #182437;
  font-variant-numeric: tabular-nums;
}
main {
  max-width: 520px;
  margin: auto;
  padding: calc(24px + env(safe-area-inset-top)) 18px calc(36px + env(safe-area-inset-bottom));
}
header,
.row,
.between {
  display: flex;
  align-items: center;
  gap: 10px;
}
header,
.between {
  justify-content: space-between;
}
header {
  margin: 0 0 20px;
  color: var(--accent);
}
header svg {
  width: 40px;
  height: 14px;
}
h1,
h2,
p {
  margin: 0;
  overflow-wrap: anywhere;
}
h1 {
  font-size: 26px;
  letter-spacing: -0.035em;
}
h2 {
  font-size: 19px;
}
section,
.stack,
form {
  display: grid;
  gap: 12px;
  min-width: 0;
}
section {
  background: #fff;
  border-radius: 24px;
  padding: 18px;
  box-shadow: 0 8px 32px #13224009;
}
main > * + * {
  margin-top: 16px;
}
.row > * {
  flex: 1;
  min-width: 0;
}
button,
input,
select,
textarea {
  font: inherit;
  color: inherit;
  min-width: 0;
  border: 0;
  border-radius: 14px;
  padding: 11px;
  min-height: 46px;
}
button {
  background: var(--paper);
  color: var(--accent);
  font-weight: 650;
  cursor: pointer;
  touch-action: manipulation;
  overflow-wrap: anywhere;
}
button:active {
  transform: scale(0.97);
}
button:disabled {
  opacity: 0.5;
}
.primary,
.hero,
button[aria-pressed='true'] {
  background: var(--accent);
  color: white;
}
.primary {
  width: 100%;
  min-height: 52px;
}
input,
textarea,
select {
  display: block;
  width: 100%;
  background: #f1f4f8;
  color: #172339;
  border: 1px solid #dce2eb;
}
label,
small,
.muted {
  font-size: 14px;
  color: #536073;
  overflow-wrap: anywhere;
}
label input,
label select {
  margin-top: 5px;
}
input[type='range'] {
  accent-color: var(--accent);
  padding: 0;
}
.hero {
  padding: 22px;
}
.hero small {
  color: inherit;
}
.big {
  font-size: clamp(34px, 11vw, 58px);
  font-weight: 750;
  letter-spacing: -0.045em;
  line-height: 1.15;
  overflow-wrap: anywhere;
}
.center {
  text-align: center;
}
.bar {
  height: 12px;
  border-radius: 10px;
  background: #dce4eb;
  overflow: hidden;
}
.hero .bar {
  background: #ffffff47;
}
.hero .bar i {
  background: #ffe29b;
}
.bar i {
  display: block;
  height: 100%;
  background: var(--accent);
  border-radius: inherit;
}
.item {
  padding: 10px 0;
  border-bottom: 1px solid #e8ecf0;
  overflow-wrap: anywhere;
}
.item > span {
  min-width: 0;
}
.item button {
  flex-shrink: 0;
}
[hidden] {
  display: none !important;
}
#notice:not(:empty) {
  padding: 10px;
  background: #ffe4df;
  color: #902d18;
  border-radius: 10px;
}
:focus-visible {
  outline: 3px solid #437ffc;
  outline-offset: 2px;
}
/* The Studio preview can be narrower than a phone. */
@media (max-width: 319px) {
  main { padding-inline: 8px; }
  section, .hero { padding: 9px; border-radius: 16px; }
  section, form, .stack { grid-template-columns: minmax(0, 1fr); }
  .row, .between { gap: 5px; }
  .between { flex-wrap: wrap; }
  button, input, select, textarea { padding-inline: 4px; font-size: 14px; }
  h1 { font-size: 22px; }
  h2 { font-size: 16px; }
}
@media (prefers-reduced-motion: reduce) {
  * {
    transition: none !important;
    animation: none !important;
  }
}
`,ee=String.raw`
const $ = (id) => document.getElementById(id)
const t = (zh, en) => (document.documentElement.lang === 'en' ? en : zh)
const esc = (v) =>
  String(v)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const day = (offset = 0, timestamp = Date.now()) => {
  const d = new Date(timestamp)
  d.setDate(d.getDate() + offset)
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
function notice(msg) {
  $('notice').textContent = msg
}
function save(data) {
  try {
    localStorage.setItem(key, JSON.stringify(data))
    notice('')
    return true
  } catch {
    notice(t('未能保存，请检查存储空间后重试', 'Could not save. Check storage and retry.'))
    return false
  }
}
function load(initial) {
  try {
    const raw = localStorage.getItem(key)
    return raw === null ? initial : JSON.parse(raw)
  } catch (err) {
    notice(t('无法读取保存的记录', 'Unable to read saved entries'))
    throw err
  }
}
function bar(n) {
  return '<div class="bar"><i style="width:' + Math.min(100, Math.max(0, n)) + '%"></i></div>'
}
function daily(data) {
  return Object.fromEntries(Object.entries(data).sort().slice(-366))
}
function on(id, fn) {
  $(id).onclick = fn
}
function submit(id, fn) {
  $(id).onsubmit = (e) => {
    e.preventDefault()
    fn()
  }
}
`})))()}var o;function s(){return(s=e((()=>{o=e=>({html:`<section class="instrument" aria-label="${e(`倒计时`,`Countdown`)}">
    <div class="glass">
      <svg class="gauge" viewBox="10 -2 280 128" aria-hidden="true">
        <path class="rail" d="M46.15 75.04 A112 112 0 0 1 253.85 75.04"/>
        <path id="arc" pathLength="100" d="M46.15 75.04 A112 112 0 0 1 253.85 75.04"/>
        <g id="scale"></g>
        <text class="unit" x="21" y="116">${e(`分钟`,`MIN`)}</text>
        <g id="hand">
          <path d="M148 117 L149.1 13 Q150 9 150.9 13 L152 117 Z"/>
        </g>
        <circle cx="150" cy="117" r="6" fill="#3b443e"/>
        <circle cx="150" cy="117" r="2.3" fill="#a29a80"/>
      </svg>
    </div>
    <div class="readout"><b id="time" role="timer">25:00</b><span id="status" role="status"></span></div>
  </section>
  <div class="controls">
    <div id="duration-row">
      <div id="lengths" role="group" aria-label="${e(`预设时长`,`Preset durations`)}"></div>
      <button id="custom" aria-expanded="false" aria-controls="custom-form">${e(`自定义`,`Custom`)}</button>
    </div>
    <form id="custom-form" hidden>
      <label for="minutes">${e(`分钟`,`Minutes`)}</label>
      <input id="minutes" type="number" inputmode="numeric" step="1" required>
      <button type="submit">${e(`确定`,`Set`)}</button>
      <button type="button" id="cancel">${e(`取消`,`Cancel`)}</button>
    </form>
    <div class="actions">
      <button id="start" class="primary"><span class="symbol" aria-hidden="true"></span><span id="action"></span></button>
      <button id="reset">${e(`重置`,`Reset`)}</button>
    </div>
  </div>
  <section class="journal" aria-labelledby="week-heading">
    <div class="journal-heading">
      <h2 id="week-heading">${e(`近七天`,`Last 7 days`)}</h2>
      <span>${e(`今日完成 `,``)}<b id="count">0</b><span id="count-unit"></span></span>
    </div>
    <ol id="week"></ol>
  </section>`,css:`
:root {
  --ink: #203c34;
  --case: #23473d;
  --cream: #f5f1e5;
  --line: #c9c6b6;
  --orange: #bf542f;
}
body {
  background: #f4f1e7;
  color: var(--ink);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}
main {
  max-width: 420px;
  padding: calc(14px + env(safe-area-inset-top)) 17px calc(14px + env(safe-area-inset-bottom));
}
main > * + * { margin-top: 0; }
header { color: var(--ink); margin: 0 1px 11px; }
header svg { display: none; }
h1 {
  font: 600 32px/1.12 Georgia, "Songti SC", "Noto Serif CJK SC", serif;
  letter-spacing: -.045em;
}
header time { font-size: 12px; font-weight: 550; }
#notice:not(:empty) { margin-bottom: 8px; }
.instrument {
  display: block;
  position: relative;
  padding: 10px 10px 0;
  border: 1px solid #193b32;
  border-radius: 15px;
  background: linear-gradient(110deg, #36584b, var(--case) 56%, #1c3c34);
  box-shadow: inset 0 1px #ffffff38, inset 0 -3px #17392f, 0 3px 5px #35413521;
}
.glass {
  border: 2px solid #182f27;
  border-radius: 8px;
  background: linear-gradient(165deg, #e7dfc4, #f8efd6 57%, #e9e1c8);
  box-shadow: inset 0 3px 6px #514b3030, 0 1px #ffffff38;
}
.gauge { display: block; width: 100%; height: auto; max-height: 140px; }
#scale line { stroke: #385248; }
#scale text { fill: #293e34; font: 600 11px/1 ui-monospace, Menlo, monospace; }
.rail, #arc { fill: none; stroke-width: 2; }
.rail { stroke: #b7b49e; }
#arc { stroke: #b86c43; }
.gauge .unit { font: 600 9px sans-serif; letter-spacing: 1.5px; fill: #5c614c; }
#hand { fill: var(--orange); }
.readout { display: flex; align-items: center; justify-content: space-between; padding: 7px 9px 10px; gap: 5px; color: var(--cream); }
#time {
  font: 500 clamp(34px, 12vw, 48px)/1 ui-monospace, "SFMono-Regular", Consolas, monospace;
  letter-spacing: -.075em;
  white-space: nowrap;
}
#status { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 550; }
#status::before { content: ''; width: 7px; height: 7px; border-radius: 50%; background: #c1c8ae; }
[data-mode="running"] #status::before { background: #ffae77; box-shadow: 0 0 5px #ffae7755; }
.controls { margin-top: 13px; }
#duration-row, #custom-form { display: flex; align-items: stretch; gap: 4px; }
#lengths { flex: 3; display: flex; gap: 4px; min-width: 0; }
#lengths button, #custom { flex: 1; }
button, input {
  border-radius: 6px; border: 1px solid var(--line); min-height: 38px;
  padding: 5px; font-size: 14px; line-height: 1.15; font-weight: 600;
}
button { background: transparent; color: var(--ink); }
button[aria-pressed="true"] { background: #dbe3d6; border-color: #617b68; color: #203f32; }
button:disabled { opacity: .65; cursor: default; }
#lengths button { white-space: nowrap; }
#lengths small { color: inherit; font-size: 10px; font-weight: 500; margin-left: 2px; }
#custom-form { align-items: center; }
#custom-form label { color: var(--ink); padding-right: 4px; }
#minutes { flex: 1; width: 0; background: #fffdf6; color: var(--ink); padding-left: 8px; }
#custom-form button { padding-inline: 12px; }
.actions { display: grid; grid-template-columns: 2.2fr 1fr; gap: 7px; margin-top: 8px; }
.actions button { min-height: 43px; }
#start { display: flex; align-items: center; justify-content: center; gap: 8px; background: var(--ink); color: #fffaf0; border-color: var(--ink); }
.symbol { width: 0; height: 0; border: solid transparent; border-width: 5px 0 5px 8px; border-left-color: currentColor; }
[data-mode="running"] .symbol { width: 8px; height: 10px; border: solid currentColor; border-width: 0 3px; }
.journal { display: block; border-radius: 0; box-shadow: none; background: none; margin-top: 18px; border-top: 1px solid var(--line); padding: 10px 1px 0; }
.journal-heading { display: flex; align-items: baseline; justify-content: space-between; gap: 6px; }
h2 { font: 600 19px/1.2 Georgia, "Songti SC", "Noto Serif CJK SC", serif; letter-spacing: -.03em; }
.journal-heading span { font-size: 12px; color: #526258; }
#count { font-weight: 700; color: var(--ink); }
#week { list-style: none; padding: 0; margin: 8px 0 0; display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; }
#week li { display: flex; flex-direction: column; align-items: center; justify-content: flex-end; font-size: 11px; color: #526258; }
#week b { font: 550 12px/1.3 ui-monospace, Menlo, monospace; color: var(--ink); }
#week i { width: 52%; max-width: 27px; background: #6e8474; border-radius: 2px 2px 0 0; }
#week span { width: 100%; padding-top: 3px; border-top: 1px solid var(--line); text-align: center; }
#week [aria-current="date"] i { background: var(--orange); }
#week [aria-current="date"] span { color: #944421; font-weight: 700; }
@media (min-height: 640px) and (min-width: 320px) {
  main { padding-top: calc(28px + env(safe-area-inset-top)); }
  header { margin-bottom: 18px; }
  .controls, .journal { margin-top: 21px; }
  #duration-row button, #custom-form input, #custom-form button { min-height: 44px; }
  .actions button { min-height: 48px; }
}
@media (min-width: 320px) and (min-height: 720px) and (max-aspect-ratio: 9/16) {
  main { padding-top: calc(4vh + env(safe-area-inset-top)); }
  header { margin-bottom: 3vh; }
  .gauge { max-height: 184px; }
  .readout { padding-block: 2.2vh; }
  #time { font-size: min(13vw, 56px); }
  .controls, .journal { margin-top: 3.7vh; }
  #duration-row button, #custom-form input, #custom-form button { min-height: 6.5vh; }
  .actions { margin-top: 1.7vh; }
  .actions button { min-height: 7.2vh; font-size: 17px; }
  .journal { padding-top: 2.6vh; }
  #week { margin-top: 2vh; --plot: clamp(56px, calc(42vh - 227px), 155px); }
  #week li { min-height: calc(var(--plot) + 44px); font-size: 12px; }
  #week b { font-size: 14px; padding-bottom: 4px; }
}
@media (max-width: 319px) {
  main { padding-inline: 8px; }
  h1 { font-size: 25px; }
  header time { font-size: 10px; }
  .instrument { padding: 6px 6px 0; }
  .readout { padding: 6px 1px 8px; }
  #time { font-size: 30px; }
  #status { font-size: 11px; gap: 3px; }
  #duration-row, #lengths, #custom-form { gap: 3px; }
  #lengths small { display: block; margin-left: 0; }
  button { padding-inline: 2px; font-size: 12px; }
  #custom-form button { padding-inline: 5px; }
  #custom-form label, .journal-heading span { font-size: 11px; }
  h2 { font-size: 16px; }
  #week { gap: 1px; }
}
`,js:String.raw`
// Timer settings. Durations are in minutes; the saved deadline is in milliseconds.
const presets = [15, 25, 45]
const defaultMinutes = 25
const maxMinutes = 180
let state = load({ minutes: defaultMinutes, remaining: defaultMinutes * 60, end: 0, history: {} })
let wakeup
let shownDay
let shownHistory
let shownMinutes
const labels = {
  ready: [t('准备专注', 'Ready'), t('开始专注', 'Start focus')],
  running: [t('专注中', 'In focus'), t('暂停', 'Pause')],
  paused: [t('已暂停', 'Paused'), t('继续专注', 'Resume')],
  done: [t('已完成', 'Complete'), t('再次专注', 'Start again')],
  retry: [t('待保存', 'Unsaved'), t('重新保存', 'Retry save')],
}

const headerDate = document.createElement('time')
document.querySelector('header').append(headerDate)
const locale = document.documentElement.lang
const shortDate = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' })
const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' })
$('minutes').min = '1'
$('minutes').max = maxMinutes
for (const minutes of presets) {
  const button = document.createElement('button')
  button.dataset.minutes = minutes
  button.innerHTML = minutes + '<small>' + t('分钟', 'min') + '</small>'
  button.onclick = () => choose(minutes)
  $('lengths').append(button)
}

// The six numbered intervals use whole minutes even for a custom duration.
function scaleStep() {
  return [1, 5, 10, 20, 30].find(step => step * 6 >= state.minutes) || Math.ceil(state.minutes / 6)
}
function drawScale() {
  let marks = ''
  for (let i = 0; i <= 30; i++) {
    const major = i % 5 === 0
    const angle = -68 + 136 * i / 30
    marks += '<line transform="rotate(' + angle + ' 150 117)" x1="150" x2="150" y1="8" y2="' +
      (major ? 20 : 14) + '" stroke-width="' + (major ? 2 : 1) + '"/>'
    if (major) {
      const radians = angle * Math.PI / 180
      const x = 150 + 86 * Math.sin(radians)
      const y = 121 - 86 * Math.cos(radians)
      marks += '<text x="' + x + '" y="' + y + '" text-anchor="middle">' + (i / 5 * scaleStep()) + '</text>'
    }
  }
  $('scale').innerHTML = marks
}

function renderWeek(now) {
  const today = day(0, now)
  if (shownDay === today && shownHistory === state.history) return
  shownDay = today
  shownHistory = state.history
  headerDate.dateTime = today
  headerDate.textContent = shortDate.format(now)
  const count = state.history[today] || 0
  $('count').textContent = count
  $('count-unit').textContent = t(' 次', count === 1 ? ' session today' : ' sessions today')
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(now)
    date.setDate(date.getDate() + i - 6)
    return { date, count: state.history[day(0, date)] || 0 }
  })
  const peak = Math.max(1, ...days.map(item => item.count))
  $('week').innerHTML = days.map(({ date, count }, i) =>
    '<li' + (i === 6 ? ' aria-current="date"' : '') + ' aria-label="' +
    esc(shortDate.format(date) + t('，完成 ', ', ') + count + t(' 次', count === 1 ? ' session' : ' sessions')) +
    '"><b>' + esc(count) + '</b><i style="height:' + (count ? 'max(3px, calc(var(--plot, 25px) * ' + count / peak + '))' : '1px') +
    '"></i><span>' + esc(weekday.format(date)) + '</span></li>'
  ).join('')
}

// Only user actions and completion write to storage. Older records infer pause from remaining.
function commit(next) {
  if (!save(next)) return false
  state = next
  return true
}
function render() {
  clearTimeout(wakeup)
  if (document.hidden) return
  const now = Date.now()
  const seconds = state.end ? Math.max(0, Math.ceil((state.end - now) / 1000)) : state.remaining
  let retry = false
  if (state.end && !seconds) {
    const finished = day(0, state.end)
    const history = { ...state.history, [finished]: (state.history[finished] || 0) + 1 }
    retry = !commit({ ...state, remaining: 0, end: 0, paused: false, history: daily(history) })
  }
  let mode = 'ready'
  if (retry) mode = 'retry'
  else if (state.end) mode = 'running'
  else if (!seconds) mode = 'done'
  else if (state.paused || seconds < state.minutes * 60) mode = 'paused'

  if (document.body.dataset.mode !== mode || shownMinutes !== state.minutes) {
    document.body.dataset.mode = mode
    const [status, action] = labels[mode]
    if ($('status').textContent !== status) $('status').textContent = status
    $('action').textContent = action
    for (const button of $('lengths').children) {
      button.disabled = !!state.end
      button.setAttribute('aria-pressed', Number(button.dataset.minutes) === state.minutes)
    }
    $('custom').disabled = !!state.end
    $('reset').disabled = !!state.end || !$('custom-form').hidden
    $('custom').setAttribute('aria-pressed', !presets.includes(state.minutes))
    if (shownMinutes !== state.minutes) drawScale()
    shownMinutes = state.minutes
  }
  $('time').textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
  const fraction = Math.min(1, seconds / (6 * scaleStep() * 60))
  $('hand').setAttribute('transform', 'rotate(' + (-68 + 136 * fraction) + ' 150 117)')
  $('arc').setAttribute('stroke-dasharray', (100 * fraction) + ' 100')
  renderWeek(now)
  // A visible running clock wakes at the next second boundary. An idle one wakes only at midnight.
  if (retry) return
  const midnight = new Date(now)
  midnight.setHours(24, 0, 0, 0)
  const delay = state.end ? state.end - now - (seconds - 1) * 1000 : midnight.getTime() - now
  wakeup = setTimeout(render, Math.min(delay, midnight.getTime() - now))
}
function choose(minutes) {
  if (state.end) return false
  const ok = commit({ ...state, minutes, remaining: minutes * 60, end: 0, paused: false })
  render()
  return ok
}
function editDuration(open) {
  $('duration-row').hidden = open
  $('custom-form').hidden = !open
  $('start').disabled = $('reset').disabled = open
  $('custom').setAttribute('aria-expanded', open)
  if (open) {
    $('minutes').value = state.minutes
    $('minutes').focus()
    $('minutes').select()
  } else $('custom').focus()
}
on('custom', () => editDuration(true))
on('cancel', () => editDuration(false))
$('minutes').onkeydown = event => {
  if (event.key === 'Escape') editDuration(false)
}
submit('custom-form', () => {
  const minutes = $('minutes').valueAsNumber
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > maxMinutes) return
  if (choose(minutes)) editDuration(false)
})
on('reset', () => choose(state.minutes))
on('start', () => {
  const now = Date.now()
  if (state.end && state.end <= now) {
    render()
    return
  }
  if (state.end) {
    commit({ ...state, remaining: Math.ceil((state.end - now) / 1000), end: 0, paused: true })
  } else {
    const remaining = state.remaining || state.minutes * 60
    commit({ ...state, remaining, end: now + remaining * 1000, paused: false })
  }
  render()
})
document.addEventListener('visibilitychange', render)
render()
`,test:`pocketTest.click('#reset'); pocketTest.click('#lengths button'); pocketTest.expectText('#time','15:00')`})})))()}var c,l,u,d,f,p,m;function h(){return(h=e((()=>{c=`<svg class="glass" viewBox="0 0 174 184" aria-hidden="true">
  <defs>
    <linearGradient id="wall" x2="1" y2=".1" gradientUnits="objectBoundingBox">
      <stop stop-color="#91cdd0"/><stop offset=".16" stop-color="#f6fffb"/>
      <stop offset=".48" stop-color="#ddf4eb"/><stop offset=".84" stop-color="#b8dfdb"/><stop offset="1" stop-color="#81bcbd"/>
    </linearGradient>
    <linearGradient id="water" x1="0" y1="0" x2=".8" y2="1">
      <stop stop-color="#56d9dd"/><stop offset=".48" stop-color="#12a6bc"/><stop offset="1" stop-color="#087898"/>
    </linearGradient>
    <linearGradient id="reflection">
      <stop stop-color="#14677c" stop-opacity=".25"/><stop offset=".22" stop-color="#fff" stop-opacity=".14"/>
      <stop offset=".58" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#125d73" stop-opacity=".25"/>
    </linearGradient>
    <radialGradient id="shadow"><stop stop-color="#408c8f" stop-opacity=".42"/><stop offset="1" stop-color="#408c8f" stop-opacity="0"/></radialGradient>
    <clipPath id="inside"><path d="M28 24 Q83 40 145 23 L132 151 C129 167 48 167 43 151Z"/></clipPath>
  </defs>
  <ellipse cx="90" cy="168" rx="77" ry="12" fill="url(#shadow)"/>
  <path d="M23 20 C25 3 144 3 150 20 L136 154 C132 174 43 174 38 154Z" fill="url(#wall)" stroke="#5d999e" stroke-width="1.6"/>
  <ellipse cx="86.5" cy="20" rx="62.5" ry="12.2" fill="#bee3de" stroke="#eafff9" stroke-width="3"/>
  <path d="M26 20 C40 7 127 7 146 20" fill="none" stroke="#78afb1" stroke-width="1.8"/>
  <g clip-path="url(#inside)">
    <g id="liquid">
      <rect x="20" y="0" width="134" height="166" fill="url(#water)"/>
      <rect x="20" y="0" width="134" height="166" fill="url(#reflection)"/>
      <ellipse id="meniscus" cx="86" cy="0" rx="64" ry="8" fill="#8ae8e6" stroke="#d3fbf3" stroke-width="1.4"/>
    </g>
    <path d="M39 147 Q84 164 133 147 Q122 166 46 160Z" fill="#e2ffef" opacity=".28"/>
    <path d="M34 25 L50 151 M41 34 L48 85" stroke="#fff" opacity=".65" stroke-width="4" stroke-linecap="round"/>
    <path d="M138 32 L126 151" stroke="#fff" opacity=".4" stroke-width="2.4"/>
  </g>
  <g stroke="#184f5e" opacity=".76" stroke-width="1.5" stroke-linecap="round">
    <path d="M105 63h13 M112 78h6 M105 93h13 M112 108h6 M105 123h13"/>
  </g>
  <g fill="#194d57" font-family="system-ui,sans-serif" font-weight="600" font-size="12" text-anchor="end">
    <text x="101" y="67">¾</text><text x="101" y="97">½</text><text x="101" y="127">¼</text>
  </g>
  <path d="M43 155 C53 167 121 168 132 155" fill="none" stroke="#f4fffa" stroke-width="3"/>
</svg>`,l=`<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3 10-.6 3.6L6 13l7-7-3-3zM9 4l3 3"/></svg>`,u=`<svg viewBox="0 0 18 18" aria-hidden="true"><rect x="2.5" y="4" width="13" height="11.5" rx="2"/><path d="M5.5 2v4m7-4v4m-10 2.5h13"/></svg>`,d=e=>`
<div class="waterfront">
  <div class="mast"><h1><svg viewBox="0 0 18 22" aria-hidden="true"><path fill="currentColor" d="M9 1C7 5 2 10 2 14.1a7 7 0 0 0 14 0C16 10 11 5 9 1Z"/><path d="M5.4 14.5q.3 2.3 2.7 3" fill="none" stroke="#c9eeea" stroke-width="1.5" stroke-linecap="round"/></svg>${e(`喝水记录`,`Hydrate`)}</h1><time id="stamp"></time></div>
  <div class="reading">
    <div class="readout">
      <h2>${e(`今日饮水`,`Water today`)}</h2>
      <p class="measure" aria-live="polite"><strong id="total"></strong> <span>ml</span></p>
      <button id="goal" aria-label="${e(`修改每日目标`,`Edit daily goal`)}"><span>${e(`目标`,`Goal`)} <b id="goal-ml"></b> ml</span>${l}</button>
    </div>
    ${c}
  </div>
</div>
<section class="desk">
  <div class="section-head"><h2>${e(`记一杯`,`Log a drink`)} <small>ml</small></h2>
    <button id="undo"><svg viewBox="0 0 18 18" aria-hidden="true"><path d="m6.8 3.3-4 4 4 4M3.3 7.3h7.2a4.3 4.3 0 0 1 0 8.6"/></svg>${e(`撤销上一杯`,`Undo last`)}</button>
  </div>
  <div id="cups"><button id="custom">${e(`自定义`,`Custom`)}</button></div>
</section>
<section class="history">
  <div class="section-head"><h2>${e(`近七天`,`Last 7 days`)} <small>ml</small></h2>
    <button id="browse">${u}${e(`每日记录`,`Daily log`)}</button>
  </div>
  <div id="week"></div>
</section>
<dialog id="editor" aria-labelledby="edit-title">
  <form id="edit-form">
    <div class="sheet-head"><h2 id="edit-title"></h2><button class="close" type="button" aria-label="${e(`关闭`,`Close`)}">×</button></div>
    <label for="amount">${e(`毫升`,`Millilitres`)}</label>
    <input id="amount" type="number" inputmode="numeric" min="1" step="1" required>
    <p id="edit-error" role="status"></p><button class="action" id="apply"></button>
  </form>
</dialog>
<dialog id="journal" aria-labelledby="log-title">
  <div class="sheet-head"><h2 id="log-title">${e(`每日记录`,`Daily log`)}</h2><button class="close" aria-label="${e(`关闭`,`Close`)}">×</button></div>
  <label for="log-date">${e(`查看日期`,`Choose a date`)}</label><input id="log-date" type="date">
  <p id="log-summary"></p><ol id="entries"></ol>
</dialog>`,f=`
:root{--ink:#143f47;--quiet:#456970;--line:#c8d8d5;--sea:#077285;--page:#f8f9f2}
body{background:var(--page);color:var(--ink);line-height:1.35}
main{max-width:500px;padding:0 0 env(safe-area-inset-bottom)}
main>header,#notice:empty{display:none}
main>*+*{margin:0}
main>dialog{margin:auto}
#notice:not(:empty){margin:6px 12px}
.waterfront{background:radial-gradient(ellipse at 83% 88%,#abd7d6 0,transparent 47%),linear-gradient(108deg,#e5f3e7,#d2eee5 54%,#c0e3df);padding:calc(16px + env(safe-area-inset-top)) 20px 10px;position:relative}
.mast,.reading,.section-head,.sheet-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.mast{border-bottom:1px solid #a5c9c2;padding-bottom:10px}
h1{font-size:21px;line-height:1.2;display:flex;align-items:center;gap:9px}
h1 svg{width:16px;height:20px;color:var(--sea);flex:none}
#stamp{font-size:12px;color:var(--quiet);font-weight:600}
.reading{gap:0;min-height:160px}
.readout{flex:1;min-width:0;z-index:1}
.readout h2{font-weight:550;color:var(--quiet);font-size:14px}
.measure{display:flex;align-items:baseline;flex-wrap:wrap;column-gap:4px;margin:4px 0 8px;line-height:1}
#total{font-size:clamp(41px,14vw,64px);letter-spacing:-.065em;line-height:1.05;font-weight:740;overflow-wrap:anywhere;max-width:100%}
#total.long{font-size:clamp(24px,8vw,42px)}
.measure span{font-size:17px;font-weight:600}
button{color:var(--ink);background:none;line-height:1.2}
#goal,#undo,#browse{display:inline-flex;align-items:center;justify-content:center;gap:6px;font-size:12px;min-height:36px}
#goal{border:1px solid #91b8b3;border-radius:8px;padding:5px 9px;font-weight:500;text-align:left}
#goal svg,#undo svg,#browse svg{width:14px;height:14px;flex:none;fill:none;stroke:currentColor;stroke-linecap:round;stroke-linejoin:round;stroke-width:1.6}
.glass{display:block;flex:none;width:44%;height:clamp(146px,33vh,205px)}
section{display:block;background:none;border-radius:0;box-shadow:none;padding:8px 20px 14px}
.section-head h2,.sheet-head h2{font-size:18px;font-weight:700;letter-spacing:-.025em}
h2 small{font-size:11px;color:var(--quiet);font-weight:500;letter-spacing:0;margin-left:3px}
#undo,#browse{min-height:40px;padding:5px 0 5px 6px;color:var(--sea)}
#undo:disabled{color:var(--quiet)}
#cups{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin-top:4px}
#cups button{background:var(--ink);color:#f1fff5;border-radius:10px;padding:5px 2px;font-size:17px;font-weight:650;min-height:46px;letter-spacing:-.035em}
#cups #custom{background:transparent;border:1px solid #9bb6b5;color:var(--ink);font-size:14px}
.history{margin:0 20px;padding:7px 0 13px;border-top:1px solid var(--line)}
#week{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));margin-top:5px;background:repeating-linear-gradient(to top,transparent 0,transparent 24px,#dbe6df 24px,#dbe6df 25px) 0 0/100% calc(100% - 23px) no-repeat}
#week button{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;padding:0;border-radius:5px;min-height:100px;line-height:1.15}
.volume{font-size:11px;font-weight:600;color:var(--quiet);margin-bottom:3px}
.column{width:48%;max-width:24px;background:#69b5b8;border-radius:5px 5px 0 0}
.weekday{width:100%;padding-top:5px;height:23px;border-top:1px solid #9db6b2;font-size:11px;color:var(--quiet)}
#week [aria-current="date"] .column{background:var(--sea)}
#week [aria-current="date"] .weekday,#week [aria-current="date"] .volume{color:#075b6a;font-weight:750}
dialog{width:calc(100% - 30px);max-width:360px;max-height:85vh;overflow:auto;border:1px solid #abc4bc;border-radius:16px;padding:16px;color:var(--ink);background:var(--page)}
dialog::backdrop{background:rgba(10,49,55,.46)}
.sheet-head{margin-bottom:12px}
.close{padding:0;width:38px;min-height:38px;border-radius:50%;background:#e6eee6;font-size:22px;font-weight:400}
#edit-form{gap:6px}
dialog input{background:#fff;border:1px solid #92b3b0;border-radius:8px;color:var(--ink)}
.action{background:var(--ink);color:white;border-radius:8px;margin-top:8px}
#edit-error{color:#87352f;font-size:14px}
#edit-error:empty{display:none}
#log-summary{margin:14px 0 5px;font-weight:650}
#entries{list-style:none;margin:0;padding:0;max-height:37vh;overflow:auto}
#entries li{display:flex;justify-content:space-between;gap:6px;padding:8px 0;border-top:1px solid var(--line);font-size:14px}
@media(min-height:650px) and (min-width:320px){
  .waterfront{padding-top:calc(25px + env(safe-area-inset-top));padding-bottom:17px}
  section{padding-top:14px;padding-bottom:22px}
  .history{padding-top:14px}
}
@media (min-width: 320px) and (min-height: 720px) and (max-aspect-ratio: 9/16) {
  .mast { padding-bottom: 16px }
  .reading { min-height: min(31vh, 296px) }
  .glass { width: 46%; height: min(29vh, 265px) }
  #goal, #undo, #browse { min-height: 44px; font-size: 14px }
  section { padding-block: 2.4vh 3.5vh }
  #cups { margin-top: 10px }
  #cups button { min-height: clamp(48px, 7vh, 66px) }
  .history { padding-top: 2.5vh }
  #week { margin-top: 15px; --plot: clamp(78px, calc(36vh - 154px), 160px) }
  #week button { min-height: calc(var(--plot) + 46px) }
  .volume, .weekday { font-size: 12px }
}
@media(max-width:319px){
  .waterfront{padding:10px 8px 5px}
  .mast{gap:4px}.mast h1{font-size:16px;gap:4px}#stamp{font-size:10px}
  .reading{min-height:124px}.glass{width:37%;height:122px}
  #total{font-size:32px}#total.long{font-size:22px}.measure span{font-size:12px}
  #goal{padding:4px;gap:2px;font-size:10px}
  section{padding:5px 8px 10px}.history{margin:0 8px}
  .section-head{gap:2px}.section-head h2{font-size:15px}#undo,#browse{font-size:11px;gap:3px}
  #cups{gap:3px}#cups button{font-size:14px}#cups #custom{font-size:12px}
  .volume,.weekday{font-size:9px}
}`,p=String.raw`
// Remix these settings to change the shortcuts or the starting goal.
const cups = [150, 250, 500]
const defaultGoal = 2000
const maxInput = 999999
const locale = document.documentElement.lang
const dateLabel = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', weekday: 'short' })
const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' })
const compact = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 })
const asDate = (date) => new Date(date + 'T12:00:00')
const sum = (list) => list.reduce((n, ml) => n + ml, 0)
let editingGoal = false
let midnightTimer

// Keep the original date → millilitre arrays; preferences live alongside the dates.
function readLog() {
  const { goal = defaultGoal, customMl, ...days } = load({})
  return { goal, customMl, days }
}
function persist({ goal, customMl, days }) {
  if (!save({ ...daily(days), goal, customMl })) {
    if ($('editor').open) {
      $('edit-error').textContent = $('notice').textContent
      notice('')
    }
    return false
  }
  draw()
  return true
}
function change(ml, rememberCup = false) {
  const log = readLog()
  const days = log.days
  const today = day()
  const list = days[today] || []
  if (ml) days[today] = [...list, ml]
  else if (list.length) days[today] = list.slice(0, -1)
  else return false
  if (rememberCup) log.customMl = ml
  return persist(log)
}

function drawGlass(total, goal) {
  const fill = Math.min(1, total / goal)
  $('liquid').setAttribute('visibility', fill ? 'visible' : 'hidden')
  $('liquid').setAttribute('transform', 'translate(0 ' + (153 - 120 * fill) + ')')
  $('meniscus').setAttribute('rx', String(45 + 15 * fill))
}
function drawWeek(days, now) {
  const dates = Array.from({ length: 7 }, (_, i) => day(i - 6, now))
  const totals = dates.map((date) => sum(days[date] || []))
  const peak = Math.max(1, ...totals)
  dates.forEach((date, i) => {
    const button = $('week').children[i]
    const ml = totals[i]
    button.dataset.date = date
    button.setAttribute('aria-label', dateLabel.format(asDate(date)) + ' · ' + ml + ' ml')
    button.querySelector('.volume').textContent = ml < 10000 ? ml : compact.format(ml)
    button.querySelector('.column').style.height = ml ? 'max(2px, calc(var(--plot, 60px) * ' + ml / peak + '))' : '0'
    button.querySelector('.weekday').textContent = i === 6 ? t('今天', 'Today') : weekday.format(asDate(date))
  })
}
function drawJournal(days) {
  const list = days[$('log-date').value] || []
  $('log-summary').textContent = list.length
    ? sum(list) + ' ml · ' + t('共 ' + list.length + ' 杯', list.length + (list.length === 1 ? ' drink' : ' drinks'))
    : t('当天没有饮水记录', 'No drinks logged for this day')
  $('entries').replaceChildren()
  for (let i = list.length - 1; i >= 0; i--) {
    const row = document.createElement('li')
    row.innerHTML = '<span>' + t('第 ' + (i + 1) + ' 杯', 'Drink ' + (i + 1)) + '</span><b>' + esc(list[i]) + ' ml</b>'
    $('entries').append(row)
  }
}
function draw() {
  const { goal, days } = readLog()
  const now = Date.now()
  const today = day(0, now)
  const list = days[today] || []
  const total = sum(list)
  $('stamp').textContent = dateLabel.format(now)
  $('stamp').dateTime = today
  $('total').textContent = total
  $('total').classList.toggle('long', String(total).length > 4)
  $('goal-ml').textContent = goal
  $('goal').setAttribute('aria-label', t('修改每日目标，当前 ', 'Edit daily goal, currently ') + goal + ' ml')
  $('undo').disabled = !list.length
  $('log-date').max = today
  drawGlass(total, goal)
  drawWeek(days, now)
  if ($('journal').open) drawJournal(days)
}
function openEditor(goal) {
  editingGoal = goal
  $('edit-title').textContent = goal ? t('每日目标', 'Daily goal') : t('自定杯量', 'Custom drink')
  $('apply').textContent = goal ? t('保存目标', 'Save goal') : t('记一杯', 'Log drink')
  const log = readLog()
  $('amount').value = goal ? log.goal : (log.customMl ?? '')
  $('edit-error').textContent = ''
  $('editor').showModal()
  $('amount').focus()
  $('amount').select()
}
function openJournal(date) {
  $('log-date').value = date
  drawJournal(readLog().days)
  $('journal').showModal()
}
for (const ml of cups) {
  const btn = document.createElement('button')
  btn.textContent = '+' + ml
  btn.setAttribute('aria-label', t('记录 ', 'Log ') + ml + ' ml')
  btn.onclick = () => change(ml)
  $('cups').insertBefore(btn, $('custom'))
}
for (let i = 0; i < 7; i++) {
  const btn = document.createElement('button')
  btn.innerHTML = '<span class="volume"></span><i class="column"></i><span class="weekday"></span>'
  if (i === 6) btn.setAttribute('aria-current', 'date')
  btn.onclick = () => openJournal(btn.dataset.date)
  $('week').append(btn)
}
$('amount').max = maxInput
on('undo', () => change(0))
on('goal', () => openEditor(true))
on('custom', () => openEditor(false))
on('browse', () => openJournal(day()))
$('log-date').onchange = () => drawJournal(readLog().days)
for (const btn of document.querySelectorAll('.close')) btn.onclick = () => btn.closest('dialog').close()
submit('edit-form', () => {
  const ml = $('amount').valueAsNumber
  if (!$('amount').reportValidity()) return
  if (editingGoal ? persist({ ...readLog(), goal: ml }) : change(ml, true)) $('editor').close()
})

// One local-midnight wake-up while visible, including on daylight-saving changes.
function refreshDay() {
  clearTimeout(midnightTimer)
  if (document.hidden) return
  draw()
  const next = new Date()
  next.setHours(24, 0, 0, 0)
  midnightTimer = setTimeout(refreshDay, Math.max(1, next.getTime() - Date.now()))
}
window.addEventListener('pagehide', () => clearTimeout(midnightTimer))
window.addEventListener('pageshow', refreshDay)
document.addEventListener('visibilitychange', refreshDay)
window.addEventListener('storage', (e) => { if (e.key === key || e.key === null) draw() })
refreshDay()
`,m=e=>({html:d(e),css:f,js:p,test:`const n=Number(document.querySelector('#total').textContent); pocketTest.click('#cups button'); pocketTest.expectText('#total',String(n+150)); pocketTest.click('#undo')`})})))()}var g,_,v,y;function b(){return(b=e((()=>{g=e=>`
<div class="masthead">
  <h1><i class="book-icon" aria-hidden="true"></i>${e(`习惯打卡`,`Habit Journal`)}</h1>
  <button id="add"><span aria-hidden="true">+</span> ${e(`新习惯`,`New habit`)}</button>
</div>
<div class="habit-line">
  <div id="picker">
    <label class="select-wrap">
      <select id="habits" aria-label="${e(`切换习惯`,`Switch habit`)}"></select>
    </label>
    <button id="rename">${e(`改名`,`Rename`)}</button>
  </div>
  <form id="editor" hidden>
    <input id="name" required maxlength="40" autocomplete="off" aria-label="${e(`习惯名称`,`Habit name`)}" placeholder="${e(`习惯名称`,`Habit name`)}">
    <button id="save-name" type="submit">${e(`保存`,`Save`)}</button>
    <button id="cancel" type="button">${e(`取消`,`Cancel`)}</button>
  </form>
</div>
<fieldset id="entries" aria-label="${e(`打卡记录`,`Check-in history`)}">
<section class="ticket" aria-label="${e(`今日打卡`,`Today’s check-in`)}">
  <div class="date-block">
    <div id="weekday"></div>
    <time id="date"></time>
  </div>
  <div class="postmark" aria-label="${e(`连续打卡天数`,`Day streak`)}">
    <strong id="streak"></strong>
    <span>${e(`连续天数`,`Day streak`)}</span>
  </div>
  <button id="mark"><span class="mark-label"></span><span class="undo"></span></button>
</section>
<section class="calendar" aria-labelledby="calendar-title">
  <div class="calendar-head">
    <h2 id="calendar-title">${e(`打卡日历`,`Stamp calendar`)}</h2>
    <span id="range"></span>
  </div>
  <div id="weekdays" aria-hidden="true"></div>
  <div id="grid"></div>
  <div class="calendar-foot">
    <span id="count"></span><span>${e(`点日期补签或撤销`,`Tap a date to add or undo a stamp`)}</span>
  </div>
</section>
</fieldset>`,_=`
:root {
  --ink: #233e73;
  --paper: #faf5e8;
  --seal: #ffc293;
  --rule: #c9c6b7;
  --muted: #596578;
}
body { background: var(--paper); color: var(--ink); }
main {
  padding: calc(13px + env(safe-area-inset-top)) 16px calc(12px + env(safe-area-inset-bottom));
}
main > header, #notice:empty { display: none; }
main > * + * { margin-top: 0; }
#notice:not(:empty) {
  padding: 4px 8px; border-left: 2px solid #8b432a; border-radius: 0;
  background: #f6dfce; color: #783921; font-size: 13px; line-height: 1.3;
}
button { font-size: 14px; color: var(--ink); }
.masthead, .masthead h1, #picker, #editor, .calendar-head, .calendar-foot {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
}
.masthead { border-bottom: 3px double var(--ink); padding-bottom: 5px; }
.masthead h1 {
  justify-content: flex-start; gap: 9px;
  font: bold 23px/1.2 Georgia, "Songti SC", "SimSun", serif;
}
.book-icon {
  display: inline-block; width: 17px; height: 20px; flex: none;
  border: 2px solid var(--ink); border-radius: 1px 3px 3px 1px;
  background: linear-gradient(90deg, var(--ink) 3px, transparent 3px);
  transform: rotate(-7deg); position: relative;
}
.book-icon:after {
  content: ""; position: absolute; left: 6px; top: 4px; width: 5px; height: 2px;
  background: var(--ink); box-shadow: 0 4px var(--ink);
}
#add, #rename, #cancel {
  background: transparent; border-radius: 3px; padding: 0 3px; min-height: 34px;
}
#add { flex: none; white-space: nowrap; }
#add span { font-size: 18px; vertical-align: -1px; }
.habit-line { padding: 5px 0; }
#picker, #editor { min-height: 42px; }
.select-wrap { display: flex; position: relative; min-width: 0; max-width: 100%; }
.select-wrap:after {
  content: ""; position: absolute; right: 6px; top: 45%; width: 6px; height: 6px;
  border: solid var(--ink); border-width: 0 1.5px 1.5px 0; transform: rotate(45deg);
  pointer-events: none;
}
#habits {
  width: auto; max-width: 100%; min-height: 40px; margin: 0; padding: 0 22px 0 0;
  background: transparent; color: var(--ink); border: 0; border-radius: 2px; appearance: none;
  text-overflow: ellipsis; font-size: 20px; font-weight: 750; cursor: pointer;
}
#rename, #cancel { flex: none; color: var(--muted); font-size: 13px; }
#editor { gap: 5px; }
#name, #save-name { min-height: 36px; border-radius: 3px; padding: 4px 8px; }
#name { font-size: 16px; background: #fffdf5; border-color: var(--rule); }
#save-name { background: var(--ink); color: var(--paper); flex: none; }
#entries { min-width: 0; border: 0; padding: 0; margin: 0; }
section { box-shadow: none; border-radius: 0; padding: 0; gap: 0; background: transparent; }
.ticket {
  position: relative; overflow: hidden; color: var(--paper); background-color: var(--ink);
  display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center;
  gap: 8px; padding: 13px 16px 12px; border-radius: 3px;
  background-image: radial-gradient(#ffffff15 .7px, transparent .9px);
  background-size: 5px 5px;
}
.ticket:before, .ticket:after {
  content: ""; position: absolute; top: 63%; width: 10px; height: 10px; border-radius: 50%;
  background: var(--paper); left: -5px;
}
.ticket:after { left: auto; right: -5px; }
#weekday { font-size: 12px; font-weight: 700; letter-spacing: .07em; text-transform: uppercase; }
#date {
  display: block; font: 60px/.98 Georgia, "Times New Roman", serif;
  font-variant-numeric: lining-nums tabular-nums; letter-spacing: -.055em;
}
.date-block:after {
  content: ""; position: absolute; top: 38px; right: -5px; width: 38%; height: 15px;
  background: repeating-linear-gradient(0deg, #ffc29355 0 1px, transparent 1px 7px);
  transform: rotate(-9deg); border-radius: 40% 0 0 40%; pointer-events: none;
}
.postmark {
  position: relative; background: var(--ink);
  width: 81px; height: 81px; border: 3px double currentColor; border-radius: 50%;
  outline: 1px dashed currentColor; outline-offset: -7px; transform: rotate(5deg);
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  color: var(--seal); margin-right: 1px;
}
.postmark strong { font: bold 36px/.98 Georgia, serif; }
.postmark strong[data-long] { font-size: 22px; }
.postmark span { font-size: 9px; font-weight: 750; text-transform: uppercase; }
#mark {
  display: flex; align-items: center; justify-content: space-between; grid-column: 1 / -1;
  min-height: 38px; padding: 6px 12px; border: 1px solid var(--paper); border-radius: 2px;
  color: var(--ink); background: var(--paper); text-align: left;
}
#mark[aria-pressed=true] { background: var(--paper); color: var(--ink); }
.mark-label { display: inline-flex; align-items: center; gap: 9px; }
.mark-label:before {
  content: ""; width: 12px; height: 12px; border: 1.5px solid currentColor; border-radius: 50%;
}
#mark[aria-pressed=true] .mark-label:before {
  width: 12px; height: 6px; border-width: 0 0 2px 2px; border-radius: 0;
  transform: translateY(-2px) rotate(-45deg);
}
.undo { font-size: 12px; font-weight: 500; }
.calendar { margin-top: 15px; }
.calendar-head { flex-wrap: wrap; gap: 2px 8px; }
.calendar h2 { font: bold 21px/1.25 Georgia, "Songti SC", "SimSun", serif; }
#range, #count { font-size: 12px; font-weight: 650; }
#range { color: var(--muted); }
#weekdays, #grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); }
#weekdays { margin-top: 6px; background: #eae7d9; border-block: 1px solid var(--rule); }
#weekdays span {
  text-align: center; font-size: 10px; line-height: 20px; font-weight: 700;
  text-transform: uppercase; letter-spacing: .03em;
}
#grid { border-left: 1px solid var(--rule); }
#grid button {
  display: grid; place-items: center; position: relative; min-height: 37px; padding: 0;
  border: solid var(--rule); border-width: 0 1px 1px 0; border-radius: 0;
  background: transparent; color: var(--ink); font: 17px/1 Georgia, serif;
}
#grid button span {
  display: grid; place-items: center; width: 28px; height: 28px;
  border-radius: 47% 51% 47% 52%; border: 1px solid transparent;
}
#grid button[aria-pressed=true] span {
  background: var(--ink); color: var(--paper); border-color: var(--ink);
  box-shadow: inset 0 0 0 1.4px var(--paper); transform: rotate(-7deg);
}
#grid button:nth-child(3n)[aria-pressed=true] span { transform: rotate(5deg); }
#grid button[aria-current=date] { background: #f8dcc0; }
#grid button[aria-current=date]:after {
  content: ""; position: absolute; bottom: 1px; width: 12px; height: 2px; background: var(--ink);
}
.calendar-foot {
  align-items: baseline; flex-wrap: wrap; gap: 2px 8px; padding-top: 7px;
  color: var(--muted); font-size: 11px;
}
#count { color: var(--ink); }
@media (min-width: 320px) and (min-height: 560px) {
  main { padding-top: calc(clamp(14px, 3vh, 25px) + env(safe-area-inset-top)); }
  #mark { min-height: 44px; }
  #grid button { min-height: clamp(44px, calc(15vh - 40px), 68px); }
  #grid button span { width: 33px; height: 33px; }
}
@media (min-width: 320px) and (max-height: 599px) {
  #notice:not(:empty) ~ #entries #grid button { min-height: 36px; }
}
@media (min-width: 320px) and (min-height: 720px) and (max-aspect-ratio: 9/16) {
  .masthead { padding-bottom: 12px; }
  .habit-line { padding-block: clamp(8px, calc(6vh - 33px), 21px); }
  .ticket { padding-block: clamp(15px, calc(9vh - 45px), 35px); gap: 16px; }
  #mark { min-height: 50px; }
  .calendar { margin-top: 3.6vh; }
  #weekdays { margin-top: 13px; }
  #grid button { min-height: clamp(63px, calc(10vh - 7px), 86px); }
  #grid button span { width: min(10vw, 40px); height: min(10vw, 40px); font-size: 16px; }
}
@media (max-width: 319px) {
  main { padding-inline: 8px; }
  .masthead h1 { font-size: 18px; gap: 5px; }
  .book-icon { display: none; }
  #add { font-size: 12px; }
  #habits { font-size: 17px; }
  .ticket { padding-inline: 10px; }
  #weekday { font-size: 10px; }
  #date { font-size: 42px; }
  .postmark { width: 57px; height: 57px; }
  .postmark strong { font-size: 25px; }
  .postmark strong[data-long] { font-size: 16px; }
  .postmark span { font-size: 7px; }
  .calendar h2 { font-size: 18px; }
  #grid button { min-height: 29px; font-size: 13px; }
  #grid button span { width: 21px; height: 21px; }
}
`,v=String.raw`
// Adjust the window in whole weeks. All dates stay in local storage.
const visibleWeeks = 4
const locale = document.documentElement.lang
const weekday = new Intl.DateTimeFormat(locale, { weekday: 'long' })
const monthDay = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' })
const weekLabels = t('日 一 二 三 四 五 六', 'Su Mo Tu We Th Fr Sa').split(' ')

function readBook() {
  const data = load({ name: t('每天散步', 'Daily walk'), days: {} })
  // A legacy entry already has the same fields as one page of the journal.
  return Array.isArray(data.habits) ? data : { active: 0, habits: [data] }
}
let book = readBook()
let editing = null

// Read the latest pages before each edit, even when another window was open.
function update(change) {
  const next = readBook()
  if (next.habits[book.active]) next.active = book.active
  change(next)
  if (!save(next)) return false
  book = next
  draw()
  return true
}
function toggle(date) {
  update(next => {
    const days = next.habits[next.active].days
    if (days[date]) delete days[date]
    else days[date] = true
  })
}

function nameChanged() {
  $('save-name').disabled = !$('name').value.trim()
}
$('name').oninput = nameChanged
function edit(mode) {
  editing = mode
  $('entries').disabled = true
  $('add').disabled = true
  $('picker').hidden = true
  $('editor').hidden = false
  $('name').value = mode === 'rename' ? book.habits[book.active].name : ''
  nameChanged()
  $('name').focus()
  $('name').select()
}
function closeEditor() {
  const trigger = editing === 'add' ? 'add' : 'rename'
  editing = null
  $('entries').disabled = false
  $('add').disabled = false
  $('editor').hidden = true
  $('picker').hidden = false
  $(trigger).focus()
}
on('add', () => edit('add'))
on('rename', () => edit('rename'))
on('cancel', closeEditor)
$('name').onkeydown = (event) => {
  if (event.key === 'Escape') closeEditor()
}
submit('editor', () => {
  const name = $('name').value.trim()
  if (!name) return
  const saved = update(next => {
    if (editing === 'add') {
      next.active = next.habits.length
      next.habits.push({ name, days: {} })
    } else {
      next.habits[next.active].name = name
    }
  })
  if (saved) closeEditor()
})
$('habits').onchange = () => {
  const active = Number($('habits').value)
  if (!update(next => { next.active = active })) $('habits').value = book.active
}
on('mark', () => toggle(day()))

function draw() {
  const habit = book.habits[book.active]
  const now = new Date()
  const today = day(0, now)
  const completed = !!habit.days[today]
  const firstOffset = 1 - 7 * visibleWeeks
  const start = new Date(now)
  start.setDate(now.getDate() + firstOffset)

  $('habits').replaceChildren(...book.habits.map((entry, i) =>
    new Option(entry.name || t('未命名习惯', 'Unnamed habit'), String(i), false, i === book.active)
  ))
  $('weekday').textContent = t('今天', 'Today') + ' · ' + weekday.format(now)
  $('date').dateTime = today
  $('date').textContent = today.slice(5).replace('-', '.')
  $('mark').setAttribute('aria-pressed', completed)
  $('mark').querySelector('.mark-label').textContent = completed
    ? t('今天已打卡', 'Checked in today') : t('今天打卡', 'Check in today')
  $('mark').querySelector('.undo').textContent = completed ? t('撤销', 'Undo') : ''

  let streak = 0
  const end = completed ? 0 : -1
  while (habit.days[day(end - streak, now)]) streak++
  $('streak').textContent = streak
  $('streak').toggleAttribute('data-long', streak >= 1000)
  $('range').textContent = monthDay.format(start) + ' – ' + monthDay.format(now)
  $('weekdays').replaceChildren(...Array.from({ length: 7 }, (_, i) => {
    const label = document.createElement('span')
    label.textContent = weekLabels[(start.getDay() + i) % 7]
    return label
  }))

  const focusedDate = document.activeElement?.parentElement === $('grid')
    ? document.activeElement.getAttribute('aria-label') : null
  $('grid').replaceChildren()
  let count = 0
  for (let offset = firstOffset; offset <= 0; offset++) {
    const date = day(offset, now)
    const stamped = !!habit.days[date]
    if (stamped) count++
    const button = document.createElement('button')
    const number = document.createElement('span')
    number.textContent = Number(date.slice(-2))
    button.append(number)
    button.setAttribute('aria-label', date)
    button.setAttribute('aria-pressed', stamped)
    if (date === today) button.setAttribute('aria-current', 'date')
    button.onclick = () => toggle(date)
    $('grid').append(button)
    if (date === focusedDate) button.focus({ preventScroll: true })
  }
  $('count').textContent = count + ' / ' + (1 - firstOffset) + t(' 天', ' days')
}
window.addEventListener('storage', event => {
  if (event.key !== key && event.key !== null) return
  const latest = readBook()
  if (latest.habits[book.active]) latest.active = book.active
  book = latest
  draw()
})

// Only the visible journal needs a timer, once at the next local midnight.
let midnight
function refreshDate() {
  clearTimeout(midnight)
  draw()
  if (document.hidden) return
  const next = new Date()
  next.setHours(24, 0, 0, 0)
  midnight = setTimeout(refreshDate, next.getTime() - Date.now())
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) clearTimeout(midnight)
  else refreshDate()
})
window.addEventListener('pagehide', () => clearTimeout(midnight))
window.addEventListener('pageshow', event => { if (event.persisted) refreshDate() })
refreshDate()
`,y=e=>({html:g(e),css:_,js:v,test:`const label=document.querySelector('#mark').textContent;pocketTest.click('#mark');pocketTest.click('#mark');pocketTest.expectText('#mark',label)`})})))()}var x;function S(){return(S=e((()=>{s(),h(),b(),x={focus:o,sip:m,three:e=>({html:`<section class="hero"><div class="between"><b id="n" class="big"></b><input id="date" aria-label="${e(`日期`,`Day`)}" type="date"></div><div id="progress"></div></section>
      <section id="items"></section><p class="center muted">${e(`改一下日期，就能回看或安排明天。`,`Change the date to look back or plan ahead.`)}</p>`,css:`#date{max-width:54%}@media(max-width:319px){#date{max-width:100%}}#items label{display:grid;grid-template-columns:40px 1fr;align-items:center;gap:8px}
      #items input[type=checkbox]{accent-color:var(--accent);width:26px;justify-self:center}
      #items input:checked+input{text-decoration:line-through;color:#636b74}`,js:String.raw`
const priorities = load({})
const size = 3
$('date').value = day()
function render() {
  const date = $('date').value || day()
  const items = (priorities[date] ||= Array.from({ length: size }, () => ({
    text: '',
    done: false,
  })))
  function progress() {
    const n = items.filter((item) => item.done).length
    $('n').textContent = n + ' / ' + items.length
    $('progress').innerHTML = bar((n / items.length) * 100)
  }
  $('items').innerHTML = ''
  items.forEach((item, i) => {
    const row = document.createElement('label')
    row.innerHTML =
      '<input type="checkbox" aria-label="' +
      t('完成', 'Done') +
      ' ' +
      (i + 1) +
      '"><input maxlength="100" placeholder="' +
      t('要事 ', 'Priority ') +
      (i + 1) +
      '">'
    const [check, text] = row.children
    text.value = item.text
    check.checked = item.done
    check.disabled = !item.text
    text.oninput = () => {
      check.disabled = !text.value.trim()
    }
    text.onchange = () => {
      item.text = text.value.trim()
      check.disabled = !item.text
      if (!item.text) check.checked = item.done = false
      save(priorities)
      progress()
    }
    check.onchange = () => {
      item.done = check.checked
      save(priorities)
      progress()
    }
    $('items').append(row)
  })
  progress()
}
$('date').onchange = render
render()
`,test:`pocketTest.fill('#items label input:nth-child(2)','A'); pocketTest.click('#items input[type=checkbox]'); pocketTest.expectText('#n',' / ')`}),habit:y,mood:e=>({html:`<section><div class="between"><h2>${e(`这一天过得怎样？`,`How was your day?`)}</h2></div>
    <input type="date" id="date" required aria-label="${e(`日期`,`Date`)}"><div class="row" id="faces"></div>
    <b class="center" id="feeling"></b><textarea rows="3" id="note" maxlength="300" placeholder="${e(`记下一个瞬间…`,`Keep a moment…`)}"></textarea>
    <button id="save" class="primary">${e(`记下这一天`,`Save entry`)}</button></section><div id="past" class="stack"></div>`,css:`#faces button{padding:3px;border-radius:50%;aspect-ratio:1}@media(max-width:319px){#faces button{min-height:0}}#faces svg{display:block;width:100%}#past button{background:white;text-align:left;white-space:pre-wrap}`,js:String.raw`
const moods = t(
  ['低落', '疲惫', '平静', '愉快', '兴奋'],
  ['Low', 'Tired', 'Calm', 'Happy', 'Excited'],
)
const diary = load({})
let chosen = 2
function select(i) {
  chosen = i
  $('feeling').textContent = moods[i]
  Array.from($('faces').children).forEach((b, j) => b.setAttribute('aria-pressed', i === j))
}
moods.forEach((m, i) => {
  const b = document.createElement('button')
  b.setAttribute('aria-label', m)
  b.innerHTML =
    '<svg viewBox="0 0 44 44" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M15 15v3M29 15v3M13 27Q22 ' +
    (15 + i * 6) +
    ' 31 27"/></svg>'
  b.onclick = () => select(i)
  $('faces').append(b)
})
function edit(d) {
  $('date').value = d
  $('note').value = diary[d]?.note || ''
  select(diary[d]?.mood ?? 2)
}
function historyList() {
  $('past').innerHTML = ''
  for (const d of Object.keys(diary).sort().reverse()) {
    const b = document.createElement('button')
    b.textContent = d + ' · ' + moods[diary[d].mood] + '  ' + diary[d].note
    b.onclick = () => {
      edit(d)
      $('date').scrollIntoView({ block: 'center' })
    }
    $('past').append(b)
  }
}
$('date').onchange = () => edit($('date').value || day())
on('save', () => {
  if (!$('date').value) return $('date').reportValidity()
  diary[$('date').value] = { mood: chosen, note: $('note').value.trim() }
  if (save(diary)) historyList()
})
edit(day())
historyList()
`,test:`pocketTest.click('#faces button');pocketTest.expectText('#feeling','`+e(`低落`,`Low`)+`')`})}})))()}var C,w,T,E;function D(){return(D=e((()=>{C=e=>`
<div id="home">
  <div class="mast">
    <h1>${e(`吃什么`,`Menu spin`)}</h1>
    <button class="text-button" id="edit">${e(`编辑清单`,`Edit menu`)}</button>
  </div>
  <div class="menu-bar">
    <label class="menu-picker"><select id="menus" aria-label="${e(`美食清单`,`Food menus`)}"></select></label>
    <span id="dish-count"></span>
  </div>
  <div class="tablecloth">
    <i class="utensil fork" aria-hidden="true"></i>
    <div class="plate">
      <div class="wheel"><canvas id="menu" width="720" height="720" aria-hidden="true"></canvas></div>
      <i class="hub" aria-hidden="true"><i></i></i>
      <i class="pointer" id="pointer" aria-hidden="true"></i>
    </div>
    <i class="utensil knife" aria-hidden="true"></i>
  </div>
  <div class="order" role="status">
    <span class="order-label" id="order-label"></span>
    <strong id="choice" tabindex="0"></strong>
  </div>
  <div class="actions">
    <label class="skip"><input type="checkbox" id="avoid"><span class="switch" aria-hidden="true"></span>
      <span>${e(`避开上次结果`,`Skip last pick`)}</span></label>
    <button id="spin"><span aria-hidden="true">↻</span> ${e(`转一转`,`Spin wheel`)}</button>
  </div>
</div>
<div id="editor" role="group" aria-labelledby="editor-title" hidden>
  <div class="mast"><h2 id="editor-title"></h2></div>
  <label for="menu-name">${e(`清单名称`,`Menu name`)}</label>
  <input id="menu-name" maxlength="48" required>
  <label for="list">${e(`菜名`,`Dishes`)} <small id="dish-limit"></small></label>
  <textarea id="list" rows="6" maxlength="320"></textarea>
  <div class="editor-actions">
    <button type="button" id="remove" class="text-button">${e(`删除清单`,`Delete menu`)}</button>
    <button class="text-button" type="button" id="cancel">${e(`取消`,`Cancel`)}</button>
    <button id="save-menu" type="button">${e(`保存清单`,`Save menu`)}</button>
  </div>
</div>`,w=`
:root {
  --linen: #fff7e5;
  --ink: #342620;
  --wine: #862e3e;
  --rule: #cbbca2;
  --serif: Georgia, "Songti SC", "Noto Serif CJK SC", serif;
}
body { background: var(--linen); color: var(--ink); }
main { max-width: 480px; padding: calc(14px + env(safe-area-inset-top)) 18px calc(14px + env(safe-area-inset-bottom)); }
main > header, #notice:empty { display: none; }
main > * + * { margin-top: 0; }
#notice:not(:empty) { margin-bottom: 8px; }
.mast, .menu-bar, .actions, .editor-actions { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.mast { min-height: 48px; border-bottom: 3px double var(--wine); padding-bottom: 6px; color: var(--wine); }
.mast h1, .mast h2, #choice { font-family: var(--serif); line-height: 1.15; }
.mast h1 { font-size: 34px; font-weight: 700; letter-spacing: -.055em; }
:lang(en) .mast h1 { font-style: italic; }
.mast h2 { font-size: 27px; }
button, select, input, textarea { border-radius: 5px; }
.text-button { min-height: 40px; padding: 4px; background: transparent; font-size: 14px; color: var(--wine); text-decoration: underline; text-underline-offset: 4px; }
.menu-bar { min-height: 44px; }
.menu-picker { position: relative; min-width: 0; max-width: 78%; }
.menu-picker::after {
  content: ''; pointer-events: none; position: absolute; top: calc(50% - 4px); right: 6px;
  width: 6px; height: 6px; border: solid var(--wine); border-width: 0 2px 2px 0; transform: rotate(45deg);
}
#menus {
  width: auto; max-width: 100%; margin: 0; padding: 4px 24px 4px 0; min-height: 42px;
  appearance: none; border: 0; background: transparent; color: var(--ink); font-size: 15px; font-weight: 650; text-overflow: ellipsis;
}
#dish-count, .order-label { color: var(--wine); font-size: 12px; font-weight: 700; }
:lang(en) #dish-count, :lang(en) .order-label { text-transform: uppercase; letter-spacing: .09em; }
.tablecloth {
  --diameter: min(300px, 75vw, max(152px, calc(100vh - 286px)));
  position: relative; display: flex; align-items: center; justify-content: center;
  margin: 0 -18px; padding: 18px 0 14px; isolation: isolate;
  background-color: #f8ecd6;
  background-image: repeating-linear-gradient(0deg, transparent 0 10px, #b25e542b 10px 20px),
    repeating-linear-gradient(90deg, transparent 0 10px, #b25e542b 10px 20px);
  box-shadow: inset 0 1px #ad756846, inset 0 -1px #ad756846;
}
.plate {
  width: var(--diameter); aspect-ratio: 1; position: relative; padding: 8px; border: 1px solid #8d7156;
  border-radius: 50%; background: #fffae7; box-shadow: inset 0 0 0 3px #fffae7, inset 0 0 0 4px #aa704b,
    0 3px 0 #b49a7d, 0 7px 9px #48221836;
}
.wheel { width: 100%; height: 100%; position: relative; overflow: hidden; border-radius: 50%; background: #f6db99; }
#menu { display: block; width: 100%; height: 100%; }
/* An enamel axle cap stays upright above the disk. */
.hub {
  position: absolute; top: 50%; left: 50%; width: 17%; height: 17%; transform: translate(-50%, -50%);
  border-radius: 50%; background: var(--wine); border: 3px solid #ffdfa1;
  box-shadow: 0 0 0 2px #a4774b, 0 3px 0 2px #714a34;
}
.hub i { position: absolute; top: 32%; left: 20%; width: 60%; height: 35%; border-bottom: 2px solid #ffebc1; }
.hub i::before {
  content: ''; position: absolute; inset: 0 8% 1px; border: 2px solid #ffebc1; border-bottom: 0; border-radius: 90% 90% 0 0;
}
.hub i::after { content: ''; position: absolute; top: -3px; left: 45%; width: 10%; height: 3px; background: #ffebc1; border-radius: 50%; }
.pointer {
  position: absolute; left: 50%; top: -9px; width: 22px; height: 36px; transform: translateX(-50%);
  transform-origin: 50% 8px; filter: drop-shadow(0 2px 1px #4a261c66);
}
.pointer::before {
  content: ''; position: absolute; inset: 0; background: #692130;
  clip-path: polygon(22% 0, 78% 0, 100% 18%, 91% 46%, 50% 100%, 9% 46%, 0 18%);
}
.pointer::after {
  content: ''; position: absolute; width: 7px; height: 7px; left: 7.5px; top: 6px;
  border-radius: 50%; background: #ffda91; box-shadow: inset 0 -1px #ba833f;
}
.utensil { position: absolute; width: 12px; height: 55%; color: #886750; top: 23%; }
.utensil::before, .utensil::after { position: absolute; content: ''; background-color: currentColor; }
.fork { left: calc(25% - var(--diameter) / 4 - 6px); transform: rotate(-5deg); }
.knife { right: calc(25% - var(--diameter) / 4 - 6px); transform: rotate(5deg); }
.utensil::after { width: 4px; height: 74%; bottom: 0; left: 4px; border-radius: 50% 50% 3px 3px; }
.fork::before {
  width: 12px; height: 30%; border-radius: 12% 12% 45% 45%;
  background: linear-gradient(to top, currentColor 22%, transparent 23%), repeating-linear-gradient(90deg, currentColor 0 2px, transparent 2px 5px);
}
.knife::before { height: 52%; width: 10px; border-radius: 85% 12% 12% 30%; }
.order { text-align: center; padding: 12px 0 11px; }
.order-label { display: flex; gap: 9px; align-items: center; justify-content: center; font-size: 11px; }
.order-label::before, .order-label::after { content: ''; width: 23px; border-top: 1px solid var(--rule); }
#choice {
  display: block; margin-top: 3px; font-size: clamp(23px, 7.5vw, 34px); overflow-wrap: anywhere;
  max-height: 2.35em; overflow-y: auto;
}
.actions { border-top: 1px solid var(--rule); padding-top: 10px; }
.skip { position: relative; display: flex; align-items: center; gap: 7px; min-height: 44px; font-size: 14px; color: var(--ink); cursor: pointer; }
.skip input { position: absolute; width: 30px; height: 20px; min-height: 0; opacity: 0; margin: 0; }
.switch { pointer-events: none; flex: none; width: 29px; height: 17px; padding: 3px; background: #867969; border-radius: 12px; }
.switch::after { display: block; content: ''; width: 11px; height: 11px; background: #fff9e6; border-radius: 50%; }
.skip input:checked + .switch { background: var(--wine); }
.skip input:checked + .switch::after { transform: translateX(12px); }
.skip input:focus-visible + .switch { outline: 2px solid var(--ink); outline-offset: 3px; }
#spin, #save-menu { min-height: 44px; padding: 7px 18px; background: var(--wine); color: var(--linen); }
#spin { border-radius: 24px; min-width: 44%; }
#spin span { font-size: 20px; vertical-align: -1px; margin-right: 2px; }
#editor { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
#editor label { color: var(--ink); font-weight: 650; margin-top: 6px; }
#editor small { font-size: 12px; color: #695747; font-weight: 400; }
#editor input, #editor textarea { background: #fffdf5; color: var(--ink); border: 1px solid var(--rule); }
#editor textarea { resize: vertical; }
.editor-actions { justify-content: flex-end; flex-wrap: wrap; }
#remove { margin-right: auto; }
@media (min-width: 320px) and (min-height: 650px) {
  main { padding-top: calc(5vh + env(safe-area-inset-top)); }
  .tablecloth { --diameter: min(318px, 80vw, calc(50vh - 102px)); padding-block: 5vh; }
  .order { padding-block: 22px; }
  .actions { padding-top: 15px; }
}
@media (min-width: 320px) and (min-height: 720px) and (max-aspect-ratio: 9/16) {
  .mast { padding-bottom: 12px; }
  .menu-bar { min-height: 7.5vh; }
  .tablecloth { padding-block: clamp(32px, calc(14vh - 62px), 73px); }
  .order { padding-block: 3.6vh; }
  #choice { margin-top: 9px; }
  .actions { padding-top: 2.8vh; }
  #spin { min-height: 50px; }
}
@media (max-width: 319px) {
  main { padding: calc(8px + env(safe-area-inset-top)) 10px calc(8px + env(safe-area-inset-bottom)); }
  .mast { min-height: 40px; }
  .menu-bar, #menus { min-height: 36px; }
  .tablecloth { margin-inline: -10px; padding-block: 13px; }
  .mast h1, .mast h2 { font-size: 24px; }
  #menus { font-size: 13px; }
  .order { padding-block: 8px; }
  .actions { display: grid; grid-template-columns: 1fr 1fr; gap: 5px; padding-top: 6px; }
  .skip { font-size: 12px; line-height: 1.2; gap: 4px; }
  #spin { font-size: 14px; padding-inline: 4px; }
  #spin span { display: none; }
}
`,T=String.raw`
// Edit the starting menus, wheel palette, or spin timing here.
const settings = {
  maxDishes: 12,
  duration: 1500,
  revolutions: 3,
  avoidLast: true,
  // Each pair sets the sector's background and lettering.
  colors: [
    ['#f3d592', '#35281e'], ['#a7474f', '#fff5dc'], ['#b6c6a1', '#35281e'],
    ['#f3be9d', '#35281e'], ['#693b43', '#fff5dc'], ['#e6dcb6', '#35281e'],
  ],
}
const limit = settings.maxDishes
$('dish-limit').textContent = t('每行一道，最多 ' + limit + ' 道', 'One per line, up to ' + limit)
const startingMenus = [
  { name: t('晚餐菜单', 'Dinner menu'), dishes: t(
    ['番茄意面', '鲜肉馄饨', '三文鱼寿司', '日式牛肉饭', '田园沙拉', '手工披萨'],
    ['Tomato pasta', 'Wontons', 'Salmon sushi', 'Beef bowl', 'Garden salad', 'Pan pizza']) },
  { name: t('快手午餐', 'Quick lunches'), dishes: t(
    ['葱油拌面', '鸡蛋三明治', '番茄炒饭', '鸡丝凉面'],
    ['Sesame noodles', 'Egg sandwich', 'Tomato rice', 'Pesto toast']) },
]
const stored = load(null)
let state = stored && !Array.isArray(stored) ? stored : {
  menus: startingMenus.map((menu, i) => ({
    ...menu, dishes: i === 0 && Array.isArray(stored) ? stored : menu.dishes, last: null,
  })),
  active: 0, avoidLast: settings.avoidLast,
}
const current = () => state.menus[state.active]
const canvas = $('menu')
const ctx = canvas.getContext('2d')
const tau = 2 * Math.PI
let spinning = false
let adding = false

function persist(next) {
  if (!save(next)) return false
  state = next
  return true
}

// Sector zero is centered at twelve o’clock. The fixed pointer uses the same origin.
function landing(index) {
  return (360 - index * 360 / current().dishes.length) % 360
}
function rotate(angle) {
  return 'rotate(' + angle + 'deg)'
}
function circle(x, y, r, color) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, tau)
  ctx.fillStyle = color
  ctx.fill()
}
function fitLine(label, width) {
  if (ctx.measureText(label).width <= width) return label
  const letters = Array.from(label)
  while (letters.length && ctx.measureText(letters.join('') + '…').width > width) letters.pop()
  return letters.join('') + '…'
}
function paint() {
  const dishes = current().dishes
  const step = tau / dishes.length
  const half = step / 2
  ctx.clearRect(0, 0, 720, 720)
  dishes.forEach((dish, i) => {
    ctx.save()
    ctx.translate(360, 360)
    ctx.rotate(step * i)
    const [fill, ink] = settings.colors[i % settings.colors.length]
    ctx.fillStyle = fill
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.arc(0, 0, 360, -Math.PI / 2 - half, -Math.PI / 2 + half)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = '#744533'
    ctx.lineWidth = 2
    ctx.stroke()

    // An inset sweep and a brass peg mark each sector, like a tabletop prize wheel.
    ctx.strokeStyle = ink
    ctx.globalAlpha = .4
    ctx.beginPath()
    ctx.arc(0, 0, 329, -Math.PI / 2 - half + .03, -Math.PI / 2 + half - .03)
    ctx.stroke()
    ctx.globalAlpha = 1
    const pegX = Math.sin(half) * 330, pegY = -Math.cos(half) * 330
    circle(pegX, pegY + 3, 8, '#714336')
    circle(pegX, pegY, 6, '#ffe8b5')

    // Flip lettering on the far half after settling, so every dish can be read.
    const direction = (i * step + landing(current().last ?? 0) * Math.PI / 180) % tau
    ctx.translate(0, -227)
    if (direction > Math.PI / 2 && direction < 3 * Math.PI / 2) ctx.rotate(Math.PI)
    ctx.fillStyle = ink
    const fontSize = dishes.length > 8 ? 30 : 39
    ctx.font = 'bold ' + fontSize + 'px Georgia, "Songti SC", serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const width = Math.min(290, 400 * Math.tan(Math.min(half, Math.PI / 3)) - 10)
    let lines = [dish]
    if (ctx.measureText(dish).width > width) {
      const words = dish.split(/\s+/)
      if (words.length > 1) lines = [words[0], words.slice(1).join(' ')]
      else if (/^[\u3400-\u9fff]+$/.test(dish)) {
        const middle = Math.ceil(dish.length / 2)
        lines = [dish.slice(0, middle), dish.slice(middle)]
      }
    }
    lines.forEach((line, n) => ctx.fillText(fitLine(line, width), 0, (n - (lines.length - 1) / 2) * (fontSize + 2)))
    ctx.restore()
  })
}

function render() {
  const menu = current()
  $('menus').replaceChildren(...state.menus.map((m, i) => new Option(m.name, String(i))),
    new Option(t('＋ 新建清单', '+ New menu'), 'new'))
  $('menus').value = String(state.active)
  $('dish-count').textContent = menu.dishes.length + t(' 道菜', menu.dishes.length === 1 ? ' dish' : ' dishes')
  $('avoid').checked = state.avoidLast
  $('list').value = menu.dishes.join('\n')
  $('order-label').textContent = menu.last === null ? t('今日菜单', 'On the menu') : t('本次推荐', 'Your pick')
  $('choice').textContent = menu.last === null ? t('今天吃点什么？', 'What sounds good?') : menu.dishes[menu.last]
  canvas.style.transform = rotate(landing(menu.last ?? 0))
  paint()
}

function editor(open, isNew = false) {
  if (spinning) return
  adding = isNew
  $('home').hidden = open
  $('editor').hidden = !open
  $('spin').disabled = open
  $('menus').value = String(state.active)
  notice('')
  if (open) {
    $('editor-title').textContent = isNew ? t('新建清单', 'New menu') : t('编辑清单', 'Edit menu')
    $('menu-name').value = isNew ? '' : current().name
    $('list').value = isNew ? '' : current().dishes.join('\n')
    $('remove').hidden = isNew || state.menus.length === 1
    $('menu-name').focus()
  } else {
    render()
    $('edit').focus()
  }
}
on('edit', () => editor(true))
on('cancel', () => editor(false))
$('editor').onkeydown = e => { if (e.key === 'Escape') editor(false) }
$('menus').onchange = () => {
  if ($('menus').value === 'new') return editor(true, true)
  persist({ ...state, active: Number($('menus').value) })
  render()
}
$('avoid').onchange = () => {
  persist({ ...state, avoidLast: $('avoid').checked })
  $('avoid').checked = state.avoidLast
}
on('save-menu', () => {
  const name = $('menu-name').value.trim()
  const dishes = $('list').value.split('\n').map(line => line.trim()).filter(Boolean)
  if (!name) return notice(t('请输入清单名称', 'Enter a menu name'))
  if (state.menus.some((m, i) => m.name === name && (adding || i !== state.active)))
    return notice(t('清单名称已存在', 'A menu with this name already exists'))
  if (!dishes.length || dishes.length > limit)
    return notice(t('请输入 1 至 ' + limit + ' 道菜', 'Enter 1 to ' + limit + ' dishes'))
  let last = null
  if (!adding && current().last !== null) {
    const original = current().last
    const picked = current().dishes[original]
    const index = dishes[original] === picked ? original : dishes.indexOf(picked)
    if (index >= 0) last = index
  }
  const menus = state.menus.slice()
  const active = adding ? menus.length : state.active
  menus[active] = { name, dishes, last }
  if (persist({ ...state, menus, active })) editor(false)
})
on('remove', () => {
  if (!confirm(t('删除这份清单？', 'Delete this menu?'))) return
  const menus = state.menus.filter((_, i) => i !== state.active)
  if (persist({ ...state, menus, active: Math.min(state.active, menus.length - 1) })) editor(false)
})

on('spin', () => {
  if (spinning || !$('editor').hidden) return
  const menu = current()
  const indices = menu.dishes.map((_, i) => i)
  const other = indices.filter(i => menu.dishes[i] !== menu.dishes[menu.last])
  const pool = state.avoidLast && other.length ? other : indices
  const index = pool[Math.floor(Math.random() * pool.length)]
  const controls = [$('spin'), $('edit'), $('menus'), $('avoid')]
  const finish = () => {
    const menus = state.menus.slice()
    menus[state.active] = { ...menu, last: index }
    persist({ ...state, menus })
    spinning = false
    controls.forEach(el => { el.disabled = false })
    render()
  }
  if (indices.length === 1 || matchMedia('(prefers-reduced-motion: reduce)').matches) return finish()
  spinning = true
  controls.forEach(el => { el.disabled = true })
  $('choice').textContent = t('挑选中…', 'Picking…')
  const from = landing(menu.last ?? 0)
  const travel = (landing(index) - from + 360) % 360 + settings.revolutions * 360
  const start = performance.now()
  const sector = 360 / indices.length
  function frame(now) {
    const progress = Math.min(1, Math.max(0, (now - start) / settings.duration))
    if (progress === 1) {
      $('pointer').style.transform = ''
      finish()
      return
    }
    const angle = from + travel * (1 - (1 - progress) ** 3)
    canvas.style.transform = rotate(angle)
    // Each rim peg pushes the pointer aside just as a sector boundary passes it.
    const phase = (angle / sector + .5) % 1
    const deflection = Math.max(0, 1 - Math.min(phase, 1 - phase) * 6)
    $('pointer').style.transform = 'translateX(-50%) rotate(' + (-16 * deflection) + 'deg)'
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
})
render()
`,E=e=>({html:C(e),css:w,js:T,test:`pocketTest.click('#edit');pocketTest.fill('#list','Rice');pocketTest.click('#save-menu');pocketTest.click('#spin');pocketTest.expectText('#choice','Rice')`})})))()}var O;function k(){return(k=e((()=>{D(),O={wheel:E,trip:e=>({html:`<section class="hero"><small>${e(`已装好`,`Packed`)}</small><b class="big" id="count"></b><div id="progress"></div></section>
    <section><form id="form" class="between"><input id="name" required maxlength="60" placeholder="${e(`还要带什么？`,`Add an item`)}"><button>＋</button></form>
    <div id="items"></div><button id="reset">${e(`全部取消勾选`,`Uncheck all`)}</button></section>`,css:`#items label{display:flex;align-items:center;gap:12px;font-size:17px;flex:1}input[type=checkbox]{width:24px;min-height:24px;accent-color:var(--accent);flex:none}input:checked+span{text-decoration:line-through}form button{min-width:48px}`,js:String.raw`
const essentials = t(
  ['证件', '充电器', '换洗衣物', '耳机', '洗漱包'],
  ['ID', 'Charger', 'Clothes', 'Headphones', 'Toiletries'],
)
const items = load(essentials.map((name) => ({ name, packed: false })))
function render() {
  const n = items.filter((x) => x.packed).length
  $('count').textContent = n + ' / ' + items.length
  $('progress').innerHTML = bar((n / (items.length || 1)) * 100)
  $('items').innerHTML = ''
  items.forEach((item, i) => {
    const row = document.createElement('div')
    row.className = 'between item'
    row.innerHTML =
      '<label><input type="checkbox"><span>' +
      esc(item.name) +
      '</span></label><button aria-label="' +
      t('删除', 'Delete') +
      ' ' +
      esc(item.name) +
      '">×</button>'
    const box = row.querySelector('input')
    box.checked = item.packed
    box.onchange = () => {
      item.packed = box.checked
      save(items)
      render()
    }
    row.querySelector('button').onclick = () => {
      items.splice(i, 1)
      save(items)
      render()
    }
    $('items').append(row)
  })
}
submit('form', () => {
  const name = $('name').value.trim()
  if (name) {
    items.unshift({ name, packed: false })
    $('name').value = ''
    save(items)
    render()
  }
})
on('reset', () => {
  items.forEach((x) => (x.packed = false))
  save(items)
  render()
})
render()
`,test:`pocketTest.fill('#name','USB');pocketTest.click('#form button');pocketTest.expectText('#items','USB');pocketTest.click('#items button')`}),split:e=>({html:`<section class="hero center"><small>${e(`每人支付`,`Per person`)}</small><b id="price" class="big"></b><p id="extra"></p></section>
    <section><label>${e(`账单总额`,`Total bill`)}<input id="bill" type="number" step=".01" min="0" max="99999999" required inputmode="decimal"></label>
    <label>${e(`人数`,`People`)}<input id="people" type="number" min="1" max="100" required inputmode="numeric"></label><div id="shares"></div></section>`,css:`#shares{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}#shares b{padding:10px 0;background:var(--paper);color:var(--accent);border-radius:12px;text-align:center;overflow-wrap:anywhere}`,js:String.raw`
const state = load({ bill: 128, people: 3 })
$('bill').value = state.bill
$('people').value = state.people
function split() {
  $('price').textContent = '—'
  $('extra').textContent = ''
  $('shares').textContent = ''
  if (!$('bill').checkValidity() || !$('people').checkValidity()) {
    $('extra').textContent = t(
      '请输入有效金额和 1 至 100 人',
      'Enter a valid amount and 1 to 100 people',
    )
    return
  }
  const cents = Math.round(Number($('bill').value) * 100),
    n = Number($('people').value)
  const base = Math.floor(cents / n),
    left = cents % n
  const money = (c) => (c / 100).toFixed(2)
  $('price').textContent = money(base)
  $('extra').textContent = left
    ? t('前 ' + left + ' 人各多付 0.01', 'First ' + left + ' pay 0.01 more')
    : t('刚好平分', 'Even split')
  let html = ''
  for (let i = 0; i < n; i++)
    html +=
      '<b><small>#' + (i + 1) + '</small><br>' + money(base + (i < left ? 1 : 0)) + '</b>'
  $('shares').innerHTML = html
}
for (const id of ['bill', 'people']) {
  $(id).oninput = split
  $(id).onchange = () => {
    if ($('bill').checkValidity() && $('people').checkValidity())
      save({ bill: $('bill').value, people: $('people').value })
  }
}
split()
`,test:`pocketTest.fill('#people','3');pocketTest.fill('#bill','10');pocketTest.expectText('#shares','3.34')`}),scale:e=>({html:`<section class="hero"><div class="between"><span>${e(`用餐人数`,`Servings`)}</span><b class="big" id="number"></b></div>
      <input type="range" id="guests" min="1" max="24" aria-label="${e(`人数`,`Servings`)}"></section>
      <section><h2>${e(`需要准备`,`Ingredients needed`)}</h2><div id="result"></div>
      <details><summary>${e(`编辑原食谱`,`Edit recipe`)}</summary><form id="edit">
      <label>${e(`原食谱人数`,`Original servings`)}<input type="number" id="base" required min="1" max="100"></label>
      <label>${e(`每行填写食材和克数，如「面粉 200」`,`One item and grams per line, e.g. Flour 200`)}<textarea id="recipe" rows="6" required maxlength="800"></textarea></label>
      <button class="primary">${e(`保存`,`Save`)}</button></form></details></section>`,css:`input[type=range]{accent-color:#ffc597}summary{color:var(--accent);font-weight:600;padding:10px 0;cursor:pointer}`,js:String.raw`
const data = load({
  base: 2,
  guests: 4,
  recipe: t('面粉 120\n牛奶 180\n鸡蛋 50\n黄油 15', 'Flour 120\nMilk 180\nEgg 50\nButter 15'),
})
for (const id of ['base', 'guests', 'recipe']) $(id).value = data[id]
function parse(raw) {
  return raw
    .trim()
    .split('\n')
    .map((line) => line.trim().match(/^(.+?)\s+(\d+(?:\.\d+)?)$/))
}
function render() {
  $('number').textContent = data.guests
  $('result').innerHTML = parse(data.recipe)
    .map(
      ([, name, g]) =>
        '<div class="between item"><span>' +
        esc(name) +
        '</span><b>' +
        Math.round(((g * data.guests) / data.base) * 10) / 10 +
        ' g</b></div>',
    )
    .join('')
}
$('guests').oninput = () => {
  data.guests = Number($('guests').value)
  render()
}
$('guests').onchange = () => save(data)
submit('edit', () => {
  if (parse($('recipe').value).some((x) => !x || !(+x[2] > 0 && +x[2] <= 1000000)))
    return notice(
      t(
        '请在食材与克数之间加空格，克数应大于零',
        'Enter each name, a space and a positive weight',
      ),
    )
  data.base = Number($('base').value)
  data.recipe = $('recipe').value
  save(data)
  render()
  document.querySelector('details').open = false
})
render()
`,test:`pocketTest.click('summary');pocketTest.fill('#base','1');pocketTest.fill('#recipe','Rice 1');pocketTest.click('#edit button');pocketTest.expectText('#result','Rice')`}),days:e=>({html:`<section class="hero"><small id="next"></small><div class="big" id="days"></div>
      <svg viewBox="0 0 300 54" aria-hidden="true"><path fill="#ffffff45" d="M0 50 76 5 142 48 205 12 300 44V54H0Z"/><circle fill="#ffe7ae" cx="146" cy="15" r="12"/><path fill="#fff8" d="M0 44 61 34 94 42 174 22 300 54H0Z"/></svg></section>
      <section><form id="form"><input required id="title" maxlength="50" placeholder="${e(`值得期待的日子`,`Event name`)}"><input type="date" required id="date" aria-label="${e(`日期`,`Date`)}"><button class="primary">${e(`添加日期`,`Add date`)}</button></form><div id="list"></div></section>`,js:String.raw`
const events = load([])
$('date').value = day(7)
function render() {
  events.sort((a, b) => a.date.localeCompare(b.date))
  const event = events.find((e) => e.date >= day()) ||
    events[events.length - 1] || {
      date: new Date().getFullYear() + 1 + '-01-01',
      title: t('新年', 'New Year'),
    }
  const distance = (d) => Math.round((Date.parse(d) - Date.parse(day())) / 86400000)
  function label(d) {
    const n = distance(d)
    return n === 0
      ? t('今天', 'Today')
      : n > 0
        ? t('还有 ' + n + ' 天', n + 'd left')
        : t('已过 ' + -n + ' 天', -n + 'd ago')
  }
  $('next').textContent = event.title + ' · ' + event.date
  $('days').textContent = label(event.date)
  $('list').innerHTML = events
    .map(
      (e) =>
        '<div class="between item"><span>' +
        esc(e.title) +
        ' · ' +
        label(e.date) +
        '<br><small>' +
        e.date +
        '</small></span><button aria-label="' +
        t('删除', 'Delete') +
        '">×</button></div>',
    )
    .join('')
  $('list')
    .querySelectorAll('button')
    .forEach(
      (b, i) =>
        (b.onclick = () => {
          events.splice(i, 1)
          save(events)
          render()
        }),
    )
}
submit('form', () => {
  const title = $('title').value.trim()
  if (!title) return
  events.push({ title, date: $('date').value })
  $('title').value = ''
  save(events)
  render()
})
document.addEventListener('visibilitychange', render)
render()
`,test:`pocketTest.fill('#title','Travel');pocketTest.click('#form button');pocketTest.expectText('#list','Travel')`})}})))()}var A,j,M,N,P,F;function I(){return(I=e((()=>{A=`
<svg class="plates" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <pattern id="hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(32)">
      <path d="M1 0v4" stroke="#192947" stroke-opacity=".55" stroke-width="1"/>
    </pattern>
    <symbol id="orb" viewBox="0 0 64 64">
      <circle cx="32" cy="32" r="23" fill="#c66142"/>
      <path d="M38 10a23 23 0 0 0-11 44 23 23 0 0 1 11-44Z" fill="#273b5b"/>
      <path d="M38 10a23 23 0 0 1-11 44c17-7 21-31 11-44Z" fill="url(#hatch)"/>
      <path d="M9 42c5 4 18 1 29-5s18-12 17-16" fill="none" stroke="#f9efd5" stroke-width="2"/>
    </symbol>
    <symbol id="prism" viewBox="0 0 64 64">
      <path d="m32 4 21 22-21 34L11 26Z" fill="#467674"/>
      <path d="m32 4-7 22 7 34-21-34Z" fill="#203954"/><path d="m32 4 9 22-9 34 21-34Z" fill="#84a6a0"/>
      <path d="m11 26 14-2 16 3 12-1M32 4l-7 20 7 36 9-33Z" fill="none" stroke="#faebca" stroke-width="1.25"/>
      <path d="m32 4 21 22-12 1Z" fill="url(#hatch)"/>
    </symbol>
    <symbol id="peak" viewBox="0 0 64 64">
      <path d="M4 53 31 9l29 44Z" fill="#b25b42"/><path d="m31 9 29 44H24l11-13-7-8 8-1Z" fill="#293c55"/>
      <path d="m31 9-12 20 10-6 6 6Z" fill="#ebc786"/>
      <path d="m14 47 11-16m-6 19 8-12m19 8-8-12m13 15-7-11" fill="none" stroke="#f6deb3" stroke-width="1.25"/>
    </symbol>
    <symbol id="nova" viewBox="0 0 64 64">
      <path d="m32 3 6 19 17-9-10 17 16 5-20 5 6 17-15-12-13 15 4-20L3 36l18-8-9-15 16 10Z" fill="#bd812c"/>
      <path d="m32 3-1 29 7-10Zm23 10L31 32l14-2Zm6 22-30-3 10 8ZM47 57 31 32l1 13ZM19 60l12-28-8 8ZM3 36l28-4-10-4ZM12 13l19 19-3-9Z" fill="#253b54"/>
    </symbol>
    <symbol id="sol" viewBox="0 0 64 64">
      <g fill="#c77c2b"><path id="ray" d="m32 2 3 14h-6Zm0 60-3-14h6Z"/>
        <use href="#ray" transform="rotate(30 32 32)"/><use href="#ray" transform="rotate(60 32 32)"/>
        <use href="#ray" transform="rotate(90 32 32)"/><use href="#ray" transform="rotate(120 32 32)"/><use href="#ray" transform="rotate(150 32 32)"/>
      </g>
      <circle cx="32" cy="32" r="14" fill="#cb6339"/><path d="M38 20a14 14 0 0 1-10 25c10-3 14-14 10-25Z" fill="url(#hatch)"/>
    </symbol>
    <symbol id="heart" viewBox="0 0 64 64">
      <path d="M32 55C24 47 6 36 6 22 6 7 24 5 32 18 42 3 60 9 58 24c-2 13-17 23-26 31Z" fill="#ae494a"/>
      <path d="M32 55c10-13 25-32 19-44 18 8-1 30-19 44Z" fill="#633e4e"/>
      <path d="M12 24c0-6 4-11 10-10m-1 31 5-8 8 2 12-15" fill="none" stroke="#f5d1a1" stroke-width="1.6"/>
      <g fill="#ffebc5"><circle cx="26" cy="37" r="2"/><circle cx="34" cy="39" r="2"/><circle cx="46" cy="24" r="2"/></g>
    </symbol>
    <symbol id="luna" viewBox="0 0 64 64">
      <path d="M43 6A26 26 0 1 0 58 42C33 51 17 23 43 6Z" fill="#c58c3f"/>
      <path d="M31 9C9 20 13 50 37 56A25 25 0 0 1 31 9Z" fill="url(#hatch)"/>
      <path d="m47 14 2 7 7 2-7 2-2 7-2-7-7-2 7-2Z" fill="#334966"/>
    </symbol>
    <symbol id="rings" viewBox="0 0 64 64">
      <circle cx="32" cy="31" r="17" fill="#487b7b"/><path d="M34 14c13 9 10 27-5 34a17 17 0 0 0 5-34Z" fill="url(#hatch)"/>
      <path d="M16 31C-10 54 33 45 53 27c10-10 4-11-7-6" fill="none" stroke="#f8edcf" stroke-width="7"/>
      <path d="M16 31C-10 54 33 45 53 27c10-10 4-11-7-6" fill="none" stroke="#334359" stroke-width="3"/>
    </symbol>
    <symbol id="back-print" viewBox="0 0 64 84">
      <g fill="none" stroke="#cfa96c" stroke-width=".8">
        <path d="M5 6h13L5 19Zm54 0H46l13 13ZM5 78h13L5 65Zm54 0H46l13-13Z"/>
        <path d="M7 10h4l-4 4Zm50 0h-4l4 4ZM7 74h4l-4-4Zm50 0h-4l4-4Z" fill="#cfa96c"/>
        <ellipse cx="32" cy="42" rx="23" ry="32"/><ellipse cx="32" cy="42" rx="17" ry="29" transform="rotate(32 32 42)"/>
        <ellipse cx="32" cy="42" rx="17" ry="29" transform="rotate(-32 32 42)"/>
        <circle cx="32" cy="42" r="17" stroke-dasharray="1 2.8"/><circle cx="32" cy="42" r="13"/>
        <path d="m32 8 2 3-2 3-2-3Zm0 62 2 3-2 3-2-3Z" fill="#efcf8d"/>
      </g>
      <path d="m32 24 3 13 9-7-7 10 12 2-12 3 7 9-10-7-2 13-3-13-9 7 7-10-12-2 12-3-7-9 10 7Z" fill="#f3db9f"/>
      <path d="m32 26 1 15 9-9-9 10 13 0-14 2v13l-1-15-10 10 10-11Z" fill="#ac854d"/>
    </symbol>
  </defs>
</svg>`,j=`<svg class="sky" viewBox="0 0 172 92" fill="none" aria-hidden="true">
  <g stroke="#c8aa78" stroke-width=".8">
    <circle cx="111" cy="49" r="36" stroke-dasharray="1 3"/><circle cx="111" cy="49" r="46"/>
    <ellipse cx="109" cy="49" rx="78" ry="22" transform="rotate(-26 109 49)"/>
    <path d="m12 64 27-22 16 5 13-23" opacity=".55"/>
  </g>
  <circle cx="111" cy="49" r="24" fill="#eac58d"/>
  <path d="M119 26a24 24 0 0 1-18 45c18-6 24-30 18-45Z" fill="#a47358"/>
  <path d="M119 26a24 24 0 0 1-18 45c18-6 24-30 18-45Z" fill="url(#hatch)"/>
  <path d="M64 78c19 0 57-15 86-36" stroke="#f3d6a0" stroke-width="1.2"/>
  <path d="m50 10 1.5 5 5 1.5-5 1.5-1.5 5-1.5-5-5-1.5 5-1.5ZM155 65l1.5 4.5L161 71l-4.5 1.5L155 77l-1.5-4.5L149 71l4.5-1.5Z" fill="#f3d6a0"/>
  <g fill="#e8c68b"><circle cx="12" cy="64" r="1.5"/><circle cx="39" cy="42" r="1.8"/><circle cx="55" cy="47" r="1.3"/><circle cx="68" cy="24" r="1.7"/></g>
</svg>`,M=e=>`${A}
<section id="game">
  <div class="mast">${j}<h1>${e(`翻牌配对`,`Pairs`)}</h1><p id="hint" role="status"></p></div>
  <div class="controls">
    <div><span class="label" id="level-label">${e(`每局对数`,`Pairs per game`)}</span>
      <div id="levels" role="group" aria-labelledby="level-label"></div></div>
    <div class="stat"><span class="label">${e(`步数`,`Moves`)}</span><b id="moves"></b></div>
    <div class="stat"><span class="label">${e(`最佳`,`Best`)}</span><b id="best"></b></div>
  </div>
  <div id="board" role="group" aria-label="${e(`牌桌`,`Card table`)}"></div>
  <div class="foot">
    <div><span id="pairs"></span><div class="track" aria-hidden="true"><i id="filled"></i></div></div>
    <button id="reset"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M3 6h3c5 0 7 12 12 12h3m-4-4 4 4-4 4M3 18h3c2 0 4-3 5-5m3-5c1-1 2-2 4-2h3m-4-4 4 4-4 4"/>
    </svg><span></span></button>
  </div>
</section>`,N=`
:root { --ink: #24344d; --navy: #20344f; --paper: #f4ecd9; --rule: #c4b69a; }
body { color: var(--ink); background: var(--paper); }
main { max-width: 490px; max-height: 100vh; display: flex; flex-direction: column; padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left); }
main > header, #notice:empty { display: none; }
main > * + * { margin: 0; }
.plates { position: absolute; width: 0; height: 0; pointer-events: none; }
#game {
  --gutter: clamp(11px, 4.5vw, 22px); --gap: clamp(5px, 2vw, 10px);
  display: flex; flex-direction: column; gap: 0; min-height: 0; padding: 0; border-radius: 0; box-shadow: none;
  background: radial-gradient(ellipse at 16% 9%, #fff7e5, transparent 65%), var(--paper);
}
.mast, .controls, .foot { flex: none; }
.mast { position: relative; overflow: hidden; padding: 11px var(--gutter) 12px; color: #fff4d9; background: var(--navy); border-bottom: 3px double #b69768; }
.sky { position: absolute; right: -6px; top: 50%; width: 45%; height: 112%; transform: translateY(-50%); pointer-events: none; }
.mast h1 { position: relative; width: fit-content; font: bold 44px/.98 Georgia, 'Songti SC', 'Noto Serif CJK SC', serif; letter-spacing: -.045em; }
:lang(zh-CN) .mast h1 { font-size: 34px; line-height: 1.23; letter-spacing: .035em; }
#hint { position: relative; margin-top: 5px; color: #f1dcb9; font-size: 13px; line-height: 19px; }
.controls { display: flex; align-items: center; padding: 9px var(--gutter) 11px; gap: 16px; }
.controls > :first-child { margin-right: auto; }
.label { display: block; color: #595347; font: 650 10px/15px system-ui, sans-serif; letter-spacing: .09em; text-transform: uppercase; }
:lang(zh-CN) .label { font-size: 12px; }
#levels { display: flex; margin-top: 2px; gap: 3px; }
#levels button { min-height: 36px; min-width: 40px; padding: 2px 7px; border-radius: 3px; background: transparent; border: 1px solid #bcaf94; font: 600 13px/1.2 system-ui, sans-serif; color: var(--ink); white-space: nowrap; }
#levels [aria-pressed=true] { background: var(--ink); border-color: var(--ink); color: #fff4d9; }
.stat { align-self: stretch; text-align: right; min-width: 32px; }
.stat b { display: block; font: 30px/1.03 Georgia, 'Times New Roman', serif; margin-top: 3px; }
#board {
  flex: 0 1 auto; min-height: 0; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); grid-template-rows: repeat(var(--rows), minmax(0, 1fr));
  gap: var(--gap); margin: 0 var(--gutter); height: calc(var(--rows) * (clamp(64px, 30vw, 144px) + var(--gap)) - var(--gap));
}
#board button { position: relative; min-height: 0; padding: 0; background: none; border-radius: 6px; color: var(--ink); perspective: 560px; }
#board button:active { transform: translateY(1px); }
#board .found { opacity: 1; cursor: default; }
.leaf, .side { position: absolute; inset: 0; border-radius: inherit; }
.leaf { transform-style: preserve-3d; transition: transform .28s ease; }
.open .leaf, .found .leaf { transform: rotateY(180deg); }
.side { overflow: hidden; backface-visibility: hidden; border: 1px solid #574e3f; box-shadow: 0 2px 0 #c0af90, 0 3px 4px #2b241b29; }
.side::before { content: ''; position: absolute; inset: 3px; border: 1px solid; border-radius: 3px; pointer-events: none; }
.back { display: grid; place-items: center; background: #2e465e; color: #c9ab78; }
.back svg { width: 100%; height: 100%; }
.face { display: flex; flex-direction: column; align-items: center; justify-content: center; transform: rotateY(180deg); background: #fff5da; border-color: #b7a178; color: #c6b18b; }
.face svg { display: block; width: 72%; height: 64%; flex: 0 1 auto; }
.caption { font: 600 11px/1.2 Georgia, 'Songti SC', serif; color: #354152; }
.found .face::after { content: ''; position: absolute; top: 7px; right: 7px; width: 7px; height: 4px; border: solid #496756; border-width: 0 0 1.8px 1.8px; transform: rotate(-45deg); }
.open .face { border: 2px solid #9a5535; background: #ffedc7; }
.open .face::before { inset: 2px; }
.foot { display: flex; justify-content: space-between; align-items: center; gap: 6px; margin: 12px var(--gutter) 0; padding: 9px 0 13px; border-top: 1px solid var(--rule); }
#pairs { display: block; font: 600 13px/1.2 system-ui, sans-serif; }
.track { height: 3px; width: 100%; margin-top: 6px; background: #d6c9af; }
#filled { display: block; height: 100%; background: #9c5a37; }
#reset { display: inline-flex; align-items: center; gap: 7px; flex-shrink: 0; min-height: 36px; padding: 5px 12px; border: 1px solid #b4a283; border-radius: 4px; color: var(--ink); background: #fcf3de; font: 600 13px/1.2 system-ui, sans-serif; }
#reset svg { width: 16px; height: 16px; }
#game[data-won=true] #reset { color: #fff5df; background: var(--navy); border-color: var(--navy); }
#game :focus-visible { outline: 3px solid #aa5128; outline-offset: 2px; }
@media (min-height: 600px) and (min-width: 320px) {
  .mast { padding-block: 20px; }
  .controls { padding-block: 16px; }
  #levels button, #reset { min-height: 42px; }
  .foot { padding-block: 14px; }
}
@media (min-width: 320px) and (min-height: 720px) and (max-aspect-ratio: 9/16) {
  .mast { padding-block: 3.8vh; }
  .controls { padding-block: 3vh; }
  #levels button, #reset { min-height: 46px; }
  #board { height: min(57vh, calc(var(--rows) * 37vw)); }
  .foot { padding-block: 3vh; }
}
@media (max-width: 279px) {
  .controls { gap: 6px; padding-block: 6px; }
  .stat { min-width: 24px; }
  .stat b { font-size: 23px; }
  #levels { gap: 2px; }
  #levels button { font-size: 12px; padding-inline: 3px; min-height: 28px; min-width: 26px; }
  .mast h1 { font-size: 33px; }
  :lang(zh-CN) .mast h1 { font-size: 26px; }
  #hint { font-size: 11px; }
  .sky { width: 33%; top: 35%; }
  #board { --gap: 4px; }
  .caption { font-size: 9px; }
  .foot { margin-top: 8px; padding-block: 7px; }
  #pairs, #reset { font-size: 11px; }
  #reset { padding-inline: 6px; }
}
`,P=String.raw`
// Deck settings. To add a difficulty, add a pair count up to the number of motifs.
const difficulties = [4, 6, 8]
const defaultPairs = 6
const revealMs = 850
const motifs = [
  ['orb', t('星球', 'Orb')], ['prism', t('晶石', 'Prism')],
  ['peak', t('山峰', 'Peak')], ['nova', t('星芒', 'Nova')],
  ['sol', t('太阳', 'Sun')], ['heart', t('爱心', 'Heart')],
  ['luna', t('月牙', 'Moon')], ['rings', t('星环', 'Rings')],
]

// The original six-pair deck stored its best as a single number.
function readRecords() {
  try {
    const saved = load({})
    notice('')
    return typeof saved === 'number' ? { 6: saved } : saved ?? {}
  } catch {
    // load() reports the read error. Keep playing and leave the unreadable record intact.
    return null
  }
}
let records = readRecords()
let size = defaultPairs, deck = [], first = null, moves = 0, pairs = 0
let hideTimer = null

function updateScore() {
  $('moves').textContent = moves
  $('best').textContent = records?.[size] || '—'
  $('pairs').textContent = t('已配对 ', 'Matched ') + pairs + ' / ' + size
  $('filled').style.width = (100 * pairs / size) + '%'
  $('game').dataset.won = String(pairs === size)
  $('reset').lastElementChild.textContent = pairs === size ? t('再来一局', 'Play again') : t('重新洗牌', 'Shuffle')
}

function showCard(index, state) {
  const button = $('board').children[index]
  const name = motifs[deck[index]][1]
  button.className = state
  button.disabled = state === 'found'
  const label = state === 'found' ? name + t('，已配对', ', matched')
    : state === 'open' ? name : t('背面朝上', 'face down')
  button.setAttribute('aria-label', t('第', 'Card ') + (index + 1) + t('张，', ', ') + label)
}

function concealMismatch() {
  if (hideTimer === null) return
  clearTimeout(hideTimer)
  hideTimer = null
  for (const button of $('board').querySelectorAll('.open')) showCard(button.index, '')
  $('hint').textContent = t('翻开两张牌，找出一对。', 'Find a matching pair.')
}

function flip(index) {
  const button = $('board').children[index]
  if (hideTimer !== null || button.className) return
  showCard(index, 'open')
  if (first === null) {
    first = index
    $('hint').textContent = t('再翻一张。', 'Turn over one more.')
    return
  }
  const other = first
  first = null
  moves++
  if (deck[other] !== deck[index]) {
    $('hint').textContent = t('图案不同，记住位置。', 'No match this time.')
    hideTimer = setTimeout(concealMismatch, revealMs)
  } else {
    showCard(other, 'found')
    showCard(index, 'found')
    pairs++
    $('hint').textContent = motifs[deck[index]][1] + t('配对成功。', ' pair found.')
    if (pairs === size) {
      $('hint').textContent = t('全部配对成功！', 'All pairs found!')
      records = readRecords()
      if (records && (!records[size] || moves < records[size])) {
        const next = { ...records, [size]: moves }
        if (save(next)) records = next
      }
    }
  }
  updateScore()
}

function start(count) {
  concealMismatch()
  size = count
  first = null
  moves = pairs = 0
  const cards = Array.from({ length: size }, (_, i) => i)
  deck = cards.concat(cards)
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  const board = $('board')
  board.style.setProperty('--rows', Math.ceil(deck.length / 4))
  board.replaceChildren()
  deck.forEach((motif, index) => {
    const [id, name] = motifs[motif]
    const button = document.createElement('button')
    button.innerHTML = '<span class="leaf" aria-hidden="true"><span class="side back"><svg><use href="#back-print"/></svg></span>' +
      '<span class="side face"><svg><use href="#' + id + '"/></svg><span class="caption">' + esc(name) + '</span></span></span>'
    button.index = index
    button.onclick = () => flip(index)
    board.append(button)
    showCard(index, '')
  })
  for (const button of $('levels').children) button.setAttribute('aria-pressed', String(Number(button.value) === size))
  $('hint').textContent = t('翻开两张牌，找出一对。', 'Find a matching pair.')
  updateScore()
}

for (const count of difficulties) {
  const button = document.createElement('button')
  button.value = count
  button.textContent = count
  button.setAttribute('aria-label', count + t(' 对', ' pairs'))
  button.onclick = () => { if (count !== size) start(count) }
  $('levels').append(button)
}
on('reset', () => start(size))
document.addEventListener('visibilitychange', () => { if (document.hidden) concealMismatch() })
start(defaultPairs)
`,F=e=>({html:M(e),css:N,js:P,test:`pocketTest.click('#reset');pocketTest.click('#board button');pocketTest.click('#board button:nth-child(2)');pocketTest.expectText('#moves','1')`})})))()}var L,R,z,B,V;function H(){return(H=e((()=>{L=`<svg class="bookplate" viewBox="0 0 112 146" aria-hidden="true" fill="none">
  <defs>
    <clipPath id="arch"><path d="M5 140V59a51 51 0 0 1 102 0v81Z"/></clipPath>
    <pattern id="sky" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 1h5" stroke="currentColor" stroke-width=".65"/></pattern>
    <pattern id="hill" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(28)"><path d="M1 0v4" stroke="currentColor" stroke-width="1.1"/></pattern>
  </defs>
  <g clip-path="url(#arch)" stroke="currentColor" stroke-linejoin="round">
    <path d="M0 0h112v146H0z" fill="url(#sky)" stroke="none"/>
    <circle cx="68" cy="39" r="13" fill="currentColor"/>
    <path d="m-6 86 28-29 18 15 20-24 20 22 17-12 25 25v64H0Z" fill="var(--cloth)"/>
    <path d="m-6 86 28-29-6 16 7-4 17 3 20-24-8 18 9-5 19 9 17-12-4 10 15 3" fill="currentColor" stroke="none"/>
    <path d="M-6 75q30-1 52 12t72-4v61H0Z" fill="url(#hill)"/>
    <path d="M-5 115q30-9 51-26t69-11v68H0Z" fill="var(--cloth)"/>
    <path d="M-3 120q23-9 42-24t70-17m-99 43q24-12 39-25t60-16m-45 11q18-6 43-5m-32 9q16-4 33-3" stroke-width="1"/>
    <path d="M94 88q-30 8-22 15t-19 10q-36 3-43 28h23q2-16 31-23t16-16q-8-4 14-14Z" fill="currentColor" stroke="none"/>
    <g fill="currentColor"><path d="m19 97 6-26 5 25-4-2v9h-2v-10Zm9-4 4-19 4 19-3-2v7h-2v-7Z"/>
      <path d="m82 136 8-34 8 34-7-3v10h-2v-11Zm13-3 6-26 6 26-5-3v10h-2v-10Z"/></g>
    <path d="m-4 131 10-7m-8 13 11-9m36 10 13-8m-8 10 13-8m3-10 12-6m-8 11 12-6"/>
  </g>
  <path d="M2 143V59a54 54 0 0 1 108 0v84ZM5 140V59a51 51 0 0 1 102 0v81Z" stroke="currentColor"/>
</svg>`,R=e=>`
<div class="mast">
  <h1><i class="shelf-mark" aria-hidden="true"></i>${e(`我的书架`,`My bookshelf`)}</h1>
  <button id="add" class="text-button">${e(`＋ 添加书籍`,`+ Add book`)}</button>
</div>
<section id="jacket">
  ${L}<i class="ribbon" aria-hidden="true"></i>
  <div class="jacket-type"><small id="status"></small><h2 id="title"></h2>
    <div id="progress"><div class="figures"><b id="percent"></b><span id="left"></span></div><div id="bar"></div></div>
  </div>
</section>
<section class="desk">
  <div class="heading"><h2 id="work-title"></h2>
    <button class="text-button" id="edit">${e(`编辑书籍`,`Edit book`)}</button>
    <button class="text-button" id="cancel">${e(`取消`,`Cancel`)}</button></div>
  <form id="form" novalidate>
    <label class="name-field details">${e(`书名`,`Book title`)}<input id="name" required maxlength="80" autocomplete="off"></label>
    <label class="total-field details">${e(`总页数`,`Total pages`)}<input id="total" type="number" inputmode="numeric" min="1" required></label>
    <label class="page-field"><span class="page-label">${e(`读到第几页`,`Current page`)}</span>
      <span class="page-input"><input id="page" type="number" inputmode="numeric" min="0" required><span id="out-of"></span></span></label>
    <button id="record" class="solid" type="submit"></button><button type="button" id="advance"></button>
  </form>
  <div class="actions" id="manage">
    <button id="finish" class="text-button">${e(`标为读完`,`Mark as finished`)}</button>
    <button id="remove" class="text-button">${e(`移除此书`,`Remove book`)}</button>
  </div>
  <div id="confirm" hidden><p id="question"></p><div class="actions">
    <button id="keep">${e(`保留`,`Keep book`)}</button>
    <button id="discard">${e(`确认移除`,`Remove book`)}</button>
  </div></div>
</section>
<section id="shelf">
  <div class="heading"><h2>${e(`架上藏书`,`On the shelf`)}</h2><span id="count"></span></div>
  <div id="books" aria-label="${e(`选择书籍`,`Choose a book`)}"></div><div class="ledge" aria-hidden="true"></div>
</section>`,z=`
:root {
  --paper: #f6f1e5; --ink: #253d33; --muted: #62695c; --rule: #c6bea8;
  --cloth: #254b40; --foil: #f1da9f;
  --serif: Georgia, "Songti SC", "Noto Serif CJK SC", serif;
}
[data-tone="0"] { --cloth: #924b32; --foil: #ffdda2 }
[data-tone="1"] { --cloth: #364e60; --foil: #f2dfaa }
[data-tone="3"] { --cloth: #675265; --foil: #f7dbac }
body { background: var(--paper); color: var(--ink) }
main { height: 100vh; max-width: 500px; padding: calc(10px + env(safe-area-inset-top)) 16px calc(12px + env(safe-area-inset-bottom));
  display: flex; flex-direction: column; gap: 10px }
main > * + * { margin-top: 0 }
main > header, #notice:empty { display: none }
section { display: block; padding: 0; background: none; box-shadow: none; border-radius: 0 }
button { border-radius: 5px; background: #e6e1d2; color: var(--ink); padding: 6px 10px; font-size: 14px; min-height: 38px }
.mast, .heading, .actions, .figures { display: flex; align-items: center; justify-content: space-between; gap: 6px }
.mast { min-height: 38px }
.mast h1 { display: flex; align-items: center; gap: 10px; font: bold 25px/1.1 var(--serif); letter-spacing: -.03em }
.shelf-mark { display: inline-block; width: 21px; height: 21px; border-bottom: 2px solid; position: relative }
.shelf-mark::before, .shelf-mark::after { content: ""; position: absolute; bottom: 2px; width: 4px; border: 1.5px solid }
.shelf-mark::before { left: 1px; height: 15px; box-shadow: 3px 0 var(--paper), 4.5px 0 var(--ink) }
.shelf-mark::after { left: 13px; height: 12px; transform: rotate(-12deg) }
.text-button { min-height: 32px; color: var(--ink); background: transparent; font-size: 13px; padding: 4px 2px }
#add { border: 1px solid var(--rule); border-radius: 18px; padding: 4px 10px; white-space: nowrap }
#jacket { position: relative; isolation: isolate; flex: none; height: clamp(150px, 35.5vh, 218px); overflow: hidden;
  color: var(--foil); background-color: var(--cloth); border-radius: 3px 8px 6px 3px;
  background-image: repeating-linear-gradient(90deg, #00000008 0 1px, transparent 1px 3px),
    linear-gradient(90deg, #0003, transparent 2%, #fff1 3%, #0002 4%, transparent 5%);
  box-shadow: 0 3px 0 -1px #ded2ac, 0 5px 0 -2px #6f7058, 1px 7px 10px -6px #362c18 }
#jacket::before { content: ""; position: absolute; inset: 7px 7px 7px 14px; border: 1px solid var(--foil); opacity: .48; pointer-events: none }
.jacket-type { position: relative; height: 100%; width: 61%; padding: 17px 0 17px 25px; display: flex; flex-direction: column; align-items: stretch }
#status { color: var(--foil); font: bold 10px/1.2 system-ui, sans-serif; text-transform: uppercase; letter-spacing: .15em }
#title { margin: auto 0; font: 500 clamp(24px, 8vw, 38px)/1.04 var(--serif); letter-spacing: -.035em; color: #fff5d9;
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden }
:lang(zh-CN) #title { letter-spacing: .06em }
.figures { align-items: baseline; justify-content: flex-start; gap: 8px }
#percent { font: 23px/1 var(--serif); color: #fff5d9 }
#left { font-size: 11px; line-height: 1.15 }
#bar { margin-top: 6px }
#bar .bar { height: 3px; background: #ffffff40; border-radius: 0 }
#bar i { background: var(--foil); border-radius: 0 }
.bookplate { position: absolute; right: 4.8%; top: 9%; width: 32%; height: 83%; color: var(--foil) }
.ribbon { position: absolute; top: 0; right: 11%; width: 12px; height: 23px; background: #d98b59; clip-path: polygon(0 0,100% 0,100% 100%,50% 76%,0 100%) }
.desk { flex: none }
.heading { min-height: 32px }
.heading h2 { font: 600 19px/1.2 var(--serif) }
#form { grid-template-columns: minmax(0,1fr) auto auto; align-items: end; gap: 7px }
#form label { font-size: 12px; font-weight: 570; color: var(--muted) }
input, .page-input { width: 100%; background: #fffcf3; border: 1px solid var(--rule); border-radius: 4px; color: var(--ink) }
#form input { min-height: 38px; height: 38px; margin: 3px 0 0; padding: 4px 9px; font-size: 16px }
.page-input { display: flex; align-items: center; margin-top: 3px }
#form .page-input input { flex: 1; width: 1px; margin: 0; border: none; min-height: 36px; height: 36px; background: transparent }
#out-of { padding-right: 8px; white-space: nowrap; font-size: 12px; font-weight: 400 }
#out-of:empty { display: none }
input::-webkit-inner-spin-button { -webkit-appearance: none }
.solid { background: var(--ink); color: #fff7dd }
#advance { border: 1px solid var(--rule); background: transparent }
main[data-mode="read"] .details { display: none }
main[data-mode="read"] .page-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%) }
main[data-mode="read"] .page-input { margin: 0 }
main:not([data-mode="read"]) #form { grid-template-columns: repeat(2,minmax(0,1fr)) }
main:not([data-mode="read"]) .name-field, main:not([data-mode="read"]) #record { grid-column: 1 / -1 }
main:not([data-mode="read"]) #jacket { height: clamp(108px, 25vh, 168px) }
.actions { margin-top: 6px }
#remove, #discard { color: #913e2c }
#remove { margin-left: auto }
#question { margin: 8px 0; overflow-wrap: anywhere }
#notice:not(:empty) { border-radius: 4px; padding: 5px 8px; margin-top: 5px; font-size: 13px }
#shelf { min-height: 0; display: flex; flex-direction: column; gap: 0 }
#count { color: var(--muted); font: italic 14px var(--serif) }
#books { display: grid; align-content: start; gap: 1px; padding: 6px 3px 0; overflow: auto; min-height: 0 }
.spine { display: flex; align-items: center; gap: 8px; position: relative; padding: 4px 16px 4px 22px; min-height: 40px;
  color: var(--foil); background: linear-gradient(180deg,#fff2,transparent 20%,#0000 72%,#0002), var(--cloth);
  border-radius: 5px 3px 3px 5px; text-align: left; box-shadow: inset 4px 0 3px -2px #0006 }
.spine:nth-child(3n+1) { margin: 0 6px 0 3px }
.spine:nth-child(3n+2) { margin-right: 3px }
.spine::before, .spine::after { content: ""; position: absolute; top: 3px; bottom: 3px; width: 3px;
  border-inline: 1px solid var(--foil); opacity: .65 }
.spine::before { left: 8px }.spine::after { right: 6px }
.spine[aria-pressed="true"] { color: var(--foil); background-color: var(--cloth) }
.spine[aria-pressed="true"]::before { width: 6px; height: 16px; border: 0; top: 0; background: #f2bc80; opacity: 1; clip-path: polygon(0 0,100% 0,100% 100%,50% 80%,0 100%) }
.spine-name { flex: 1; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font: 600 16px var(--serif) }
.spine small { flex: none; color: inherit; font: 12px/1.2 var(--serif) }
.ledge { height: 6px; flex: none; border-top: 2px solid #c2a282; border-bottom: 2px solid #7e614a; background: #aa8667; box-shadow: 0 3px 4px #4f41251a }
@media (min-width: 320px) and (min-height: 720px) and (max-aspect-ratio: 9/16) {
  main { padding-top: calc(3vh + env(safe-area-inset-top)); gap: clamp(14px, 2.7vh, 26px) }
  .mast, .heading { min-height: 44px }
  #jacket { height: min(34vh, 310px) }
  main:not([data-mode="read"]) #jacket { height: min(32vh, 280px) }
  .jacket-type { padding-block: 28px }
  #form { row-gap: 16px }
  #form input, #form button { height: 48px }
  #form .page-input input { height: 46px }
  #form label { font-size: 14px }
  .text-button { min-height: 42px }
  .spine { min-height: clamp(46px, 7vh, 65px); font-size: 16px }
  #books { gap: 3px }
}
@media (max-width: 319px) {
  main { padding-inline: 7px; gap: 6px }
  .mast h1 { font-size: 19px; gap: 4px }.shelf-mark { display: none }
  #add { font-size: 12px; padding-inline: 6px }
  #jacket { height: 128px }.jacket-type { width: 63%; padding: 13px 0 13px 19px }
  #title { font-size: 22px }#status { font-size: 8px }#percent { font-size: 17px }
  .figures { gap: 4px; flex-wrap: wrap }#left { font-size: 10px }
  .bookplate { right: 4% }#form { gap: 4px }#form button { font-size: 13px; padding-inline: 6px }
  main[data-mode="read"] #form { grid-template-columns: repeat(2, minmax(0,1fr)) }
  main[data-mode="read"] .page-field { grid-column: 1 / -1 }
  #form .page-input input { padding-inline: 4px }#out-of { padding-right: 3px; font-size: 10px }
  .spine { gap: 4px }.spine-name { font-size: 14px }.heading h2 { font-size: 16px }
}
@media (max-height: 450px) {
  main { height: auto; min-height: 100vh }
  #books { max-height: 160px }
}
`,B=String.raw`
const settings = { defaultTotal: 300, maxTotal: 99999, quickPages: 10 }
const main = document.querySelector('main')
// The first row is the current book. Each row keeps the original [title, total, page] format.
let books = load([])
let mode = ''
$('total').max = settings.maxTotal
document.querySelector('.desk').append($('notice'))

function tone(name) {
  let hash = 0
  for (const c of name) hash = (31 * hash + c.charCodeAt(0)) >>> 0
  return String(hash % 4)
}

function drawShelf() {
  const list = $('books')
  list.replaceChildren()
  const locale = document.documentElement.lang
  for (const book of [...books].sort((a, b) => a[0].localeCompare(b[0], locale))) {
    const [name, total, page] = book
    const button = document.createElement('button')
    button.className = 'spine'
    button.dataset.tone = tone(name)
    button.setAttribute('aria-pressed', String(book === books[0]))
    const label = document.createElement('span')
    label.className = 'spine-name'
    label.textContent = name
    const pages = document.createElement('small')
    pages.textContent = page === total ? t('已读完', 'Finished') : page + ' / ' + total
    button.append(label, pages)
    button.onclick = () => {
      if (book !== books[0] && store([book, ...books.filter(other => other !== book)])) {
        list.querySelector('[aria-pressed="true"]').focus({ preventScroll: true })
      }
    }
    list.append(button)
  }
  $('count').textContent = t(books.length + ' 本', books.length === 1 ? '1 book' : books.length + ' books')
}

function show(nextMode) {
  mode = nextMode
  main.dataset.mode = mode
  const reading = mode === 'read'
  const adding = mode === 'add'
  const [name, total, page] = adding ? ['', settings.defaultTotal, 0] : books[0]
  const remaining = total - page
  $('name').value = name
  $('total').value = total
  $('page').value = page
  $('jacket').dataset.tone = name ? tone(name) : '2'
  $('status').textContent = adding ? t('我的藏书', 'Personal library') :
    remaining === 0 ? t('已读完', 'Finished') : t('正在读', 'Now reading')
  $('title').textContent = name || (books.length ? t('添加新书', 'A new book') : t('第一本藏书', 'Your first book'))
  $('title').title = name
  $('progress').hidden = adding
  const percent = Math.floor(page * 100 / total)
  $('percent').textContent = percent + '%'
  $('bar').innerHTML = bar(percent)
  $('left').textContent = t('还剩 ' + remaining + ' 页', remaining + (remaining === 1 ? ' page left' : ' pages left'))
  $('work-title').textContent = reading ? t('当前书签', 'Bookmark') :
    adding ? t('添加书籍', 'Add a book') : t('编辑书籍', 'Edit book')
  $('edit').hidden = !reading
  $('add').hidden = !reading
  $('cancel').hidden = reading || !books.length
  $('record').textContent = reading ? t('保存书签', 'Save') : adding ? t('加入书架', 'Add to shelf') : t('保存修改', 'Save changes')
  $('out-of').textContent = reading ? '/ ' + total : ''
  const step = Math.min(settings.quickPages, remaining)
  $('advance').disabled = false
  $('advance').hidden = !reading || step === 0
  $('advance').textContent = t('+' + step + ' 页', '+' + step + (step === 1 ? ' page' : ' pages'))
  $('manage').hidden = mode !== 'edit'
  $('finish').hidden = remaining === 0
  $('confirm').hidden = true
  $('form').hidden = false
  $('shelf').hidden = !reading
  notice('')
  if (reading) drawShelf()
}

function store(next) {
  if (!save(next)) return false
  books = next
  show(books.length ? 'read' : 'add')
  return true
}

function report(id, message) {
  $(id).focus()
  notice(message)
}

submit('form', () => {
  const name = $('name').value.trim()
  const total = $('total').valueAsNumber
  const page = $('page').valueAsNumber
  if (!name) return report('name', t('请填写书名。', 'Enter a book title.'))
  if (!Number.isInteger(total) || total < 1 || total > settings.maxTotal)
    return report('total', t('总页数须为 1 至 ' + settings.maxTotal + ' 的整数。', 'Enter a whole number from 1 to ' + settings.maxTotal + ' for total pages.'))
  if (!Number.isInteger(page) || page < 0 || page > total)
    return report('page', t('书签页数须为 0 至 ' + total + ' 的整数。', 'Enter a whole page number from 0 to ' + total + '.'))
  const previous = mode === 'add' ? null : books[0]
  const others = books.filter(book => book !== previous)
  if (name !== previous?.[0] && others.some(book => book[0].trim().toLowerCase() === name.toLowerCase()))
    return report('name', t('书架上已有同名书籍，请换一个书名。', 'A book with this title is already on the shelf.'))
  store([[name, total, page], ...others])
})

on('add', () => { show('add'); $('name').focus() })
on('edit', () => { show('edit'); $('name').focus() })
on('cancel', () => { show('read'); $('edit').focus() })
$('page').oninput = () => {
  if (mode === 'read') $('advance').disabled = $('page').valueAsNumber !== books[0][2]
}
on('advance', () => {
  const [name, total, page] = books[0]
  store([[name, total, Math.min(page + settings.quickPages, total)], ...books.slice(1)])
})
on('finish', () => {
  $('page').value = $('total').value
  $('form').requestSubmit()
})
on('remove', () => {
  $('work-title').textContent = t('移除书籍', 'Remove book')
  $('cancel').hidden = true
  $('form').hidden = true
  $('manage').hidden = true
  $('confirm').hidden = false
  $('question').textContent = t('从书架移除《' + books[0][0] + '》及其书签？', 'Remove “' + books[0][0] + '” and its bookmark?')
  notice('')
  $('keep').focus()
})
on('keep', () => {
  $('work-title').textContent = t('编辑书籍', 'Edit book')
  $('cancel').hidden = false
  $('confirm').hidden = true
  $('form').hidden = false
  $('manage').hidden = false
  $('remove').focus()
})
on('discard', () => {
  if (store(books.slice(1))) $(books.length ? 'edit' : 'name').focus()
})
show(books.length ? 'read' : 'add')
`,V=e=>({html:R(e),css:z,js:B,test:`pocketTest.fill('#name','Test book');pocketTest.fill('#total','100');pocketTest.fill('#page','40');pocketTest.click('#form button');pocketTest.expectText('#percent','40%')`})})))()}var te;function U(){return(U=e((()=>{I(),H(),te={memory:F,cards:e=>({html:`<section><div class="between"><b id="progress"></b><span id="label"></span></div>
      <button id="flip"></button><div class="row"><button id="again">${e(`再练一次`,`Again`)}</button><button id="got" class="primary">${e(`记住了`,`Got it`)}</button></div>
      <button id="remove">${e(`删除当前卡片`,`Remove card`)}</button></section>
      <section><form id="form"><input maxlength="100" id="front" required placeholder="${e(`问题`,`Question`)}"><input maxlength="120" id="back" required placeholder="${e(`答案`,`Answer`)}"><button>${e(`添加卡片`,`Add card`)}</button></form></section>`,css:`#flip{padding:20px;min-height:180px;font-size:26px;box-shadow:0 5px 0 #d5dbf0;border:2px solid #bbc2ef;margin-bottom:12px}
      #flip:after{content:'${e(`点击翻面`,`Tap to flip`)}';display:block;font-size:13px;margin-top:15px;font-weight:400}`,js:String.raw`
const deck = load(
  t(
    [
      ['海洋', 'ocean'],
      ['灯塔', 'lighthouse'],
      ['潮汐', 'tide'],
    ],
    [
      ['Bonjour', 'Hello'],
      ['Merci', 'Thank you'],
      ['La mer', 'The sea'],
    ],
  ),
)
let side = 0
function draw() {
  const active = deck[0]
  $('progress').textContent =
    deck.filter((c) => c[2]).length + ' / ' + deck.length + t(' 已掌握', ' learned')
  $('label').textContent = side ? t('答案', 'Answer') : t('问题', 'Question')
  $('flip').textContent = active ? active[side] : t('先添加一张卡片', 'Add a card below')
  for (const id of ['flip', 'again', 'got', 'remove']) $(id).disabled = !active
}
function mark(known) {
  const card = deck.shift()
  card[2] = known
  if (known) deck.push(card)
  else deck.splice(1, 0, card)
  const next = deck.findIndex((c) => !c[2])
  if (next > 0) deck.unshift(...deck.splice(next, 1))
  side = 0
  save(deck)
  draw()
}
on('flip', () => {
  side = 1 - side
  draw()
})
on('again', () => mark(false))
on('got', () => mark(true))
on('remove', () => {
  deck.shift()
  side = 0
  save(deck)
  draw()
})
submit('form', () => {
  const front = $('front').value.trim(),
    back = $('back').value.trim()
  if (!front || !back) return
  deck.unshift([front, back, false])
  side = 0
  $('form').reset()
  save(deck)
  draw()
})
draw()
`,test:`pocketTest.fill('#front','Q');pocketTest.fill('#back','A');pocketTest.click('#form button');pocketTest.click('#flip');pocketTest.expectText('#flip','A');pocketTest.click('#remove')`}),math:e=>({html:`<section><div class="between"><b id="round"></b><small id="best"></small></div><div id="progress"></div>
    <div id="question" class="big hero center"></div><div id="keys"></div><div id="review" role="status"></div>
    <button id="restart">${e(`再来一轮`,`Start over`)}</button></section>`,css:`#question{border-radius:20px;padding:36px 0;letter-spacing:0}#keys{display:grid;grid-template-columns:1fr 1fr;gap:12px}
      #keys button{min-height:82px;font-size:28px}#review{font-weight:600;white-space:pre-line}`,js:String.raw`
const rounds = 10
let best = load(0),
  n,
  missed
function next() {
  $('round').textContent = n + ' / ' + rounds
  $('progress').innerHTML = bar((n / rounds) * 100)
  $('best').textContent = t('最高分 ', 'Best ') + best
  $('keys').innerHTML = ''
  if (n === rounds) {
    const score = n - missed.length
    if (score > best) {
      best = score
      save(best)
      $('best').textContent = t('最高分 ', 'Best ') + best
    }
    $('question').textContent = score + ' / ' + n
    $('review').textContent = missed.length
      ? t('再练一练', 'Review') + '\n' + missed.join('\n')
      : t('全对', 'Perfect')
    return
  }
  const factor = () => 2 + Math.floor(Math.random() * 8)
  const a = factor(),
    b = factor(),
    answer = a * b
  const question = a + ' × ' + b
  $('question').textContent = question
  const choices = new Set([answer])
  const alternatives = [-3, -2, -1, 1, 2, 3, 4, 5, 6]
  for (let i = 0; i < 3; i++) {
    const j = Math.floor(Math.random() * alternatives.length)
    choices.add(answer + alternatives.splice(j, 1)[0])
  }
  for (const value of [...choices].sort((x, y) => x - y)) {
    const button = document.createElement('button')
    button.textContent = value
    button.onclick = () => {
      if (value !== answer) missed.push(question + ' = ' + answer)
      $('review').textContent =
        (value === answer ? t('答对了 · ', 'Correct · ') : t('再想想 · ', 'Review · ')) +
        question +
        ' = ' +
        answer
      n++
      next()
    }
    $('keys').append(button)
  }
}
function start() {
  n = 0
  missed = []
  $('review').textContent = ''
  next()
}
on('restart', start)
start()
`,test:`pocketTest.click('#restart');pocketTest.click('#keys button');pocketTest.expectText('#round','1 / 10')`}),reading:V}})))()}function W(e,t,n,r){return`<div class="lane">
    <label class="team"><input id="${t}" maxlength="20" autocomplete="off" aria-label="${r}"><i aria-hidden="true"></i></label>
    <button id="${n}" class="score-pad" data-hint="${e(`点按 +1`,`Tap +1`)}"></button>
  </div>`}function ne(e){return`
<div class="mast">
  <span class="court" aria-hidden="true"></span><h1>${e(`场边记分牌`,`Scoreboard`)}</h1>
  <span id="status"></span>
</div>
<section class="console" aria-label="${e(`当前比分`,`Current score`)}">
  <div class="rail">
    <h2><span>${e(`局次`,`Round`)}</span> <b id="round"></b></h2>
    <button id="swap"><i aria-hidden="true">⇄</i> ${e(`换边`,`Swap sides`)}</button>
  </div>
  <div class="field">
    ${W(e,`a`,`left`,e(`左侧队名`,`Left team name`))}
    ${W(e,`b`,`right`,e(`右侧队名`,`Right team name`))}
  </div>
  <div class="strip"><span>${e(`最近得分`,`Last points`)}</span><div id="rally" role="img"></div></div>
</section>
<div class="actions">
  <button id="undo"><i class="return-arrow" aria-hidden="true"></i> <span></span></button>
  <button id="new"><i class="flag" aria-hidden="true"></i> ${e(`结束本局`,`Finish round`)}</button>
</div>
<section class="results">
  <div class="results-head"><h2>${e(`各局比分`,`Round results`)}</h2>
    <button id="show-history" aria-haspopup="dialog">${e(`查看全部`,`View all`)} <i aria-hidden="true">›</i></button>
  </div>
  <div id="recent"></div>
</section>
<dialog id="log" aria-labelledby="log-title">
  <div class="results-head"><h2 id="log-title">${e(`最近十局`,`Last ten rounds`)}</h2>
    <button id="close-log" autofocus>${e(`关闭`,`Close`)}</button>
  </div>
  <div id="history"></div>
</dialog>`}var G,K,q;function J(){return(J=e((()=>{G=`
:root {
  --ink: #172623;
  --sheet: #f4f3eb;
  --edge: #c3c6bb;
  --screen: #152221;
  --blue: #87d8f2;
  --red: #ff9476;
}
body { background: var(--sheet); color: var(--ink); }
main { max-width: 490px; padding: max(12px,env(safe-area-inset-top)) 14px max(12px,env(safe-area-inset-bottom)); }
main > header, #notice:empty { display: none; }
main > * + * { margin-top: 0; }
section { padding: 0; border-radius: 0; box-shadow: none; background: none; gap: 0; }
button { font-size: 14px; font-weight: 660; line-height: 1.12; }
button, input { -webkit-tap-highlight-color: transparent; }
button:focus-visible, input:focus-visible { outline: 2px solid #dd872b; outline-offset: -3px; }
.mast, .rail, .strip, .results-head, .actions { display: flex; align-items: center; }
.mast { gap: 10px; min-height: 41px; margin-bottom: 12px; }
.mast h1 { font-size: clamp(22px,7.5vw,33px); font-weight: 840; letter-spacing: -.055em; line-height: 1.12; }
.court { position: relative; flex: none; width: 34px; height: 24px; border: 2px solid var(--ink); border-radius: 4px; overflow: hidden;
  background: linear-gradient(90deg,transparent 47%,var(--ink) 47%,var(--ink) 53%,transparent 53%), #c8ed89; }
.court::before, .court::after { content: ''; position: absolute; height: 12px; width: 12px; border: 2px solid var(--ink); border-radius: 50%; top: 2px; }
.court::before { left: -10px; } .court::after { right: -10px; }
#status { margin-left: auto; display: flex; align-items: center; gap: 5px; white-space: nowrap; font: 660 11px/1 system-ui,sans-serif; }
#status::before { content: ''; width: 7px; height: 7px; background: #90978c; border-radius: 50%; }
#status.playing::before { background: #468242; }
.console { display: block; background: var(--screen); color: #f5f5ea; border: 1px solid #0a1514; border-radius: 13px; overflow: hidden; }
.rail, .strip { justify-content: space-between; padding-inline: 14px; background: #283431; }
.rail { min-height: 42px; border-bottom: 1px solid #41504c; }
.rail h2 { display: flex; align-items: center; gap: 8px; }
.rail h2 span, .strip > span { color: #c4cdc4; font-size: 11px; font-weight: 670; text-transform: uppercase; letter-spacing: .07em; }
#round { color: #d6f69b; font: bold 21px/1 ui-monospace,monospace; }
#swap, #show-history, #close-log { min-height: 40px; padding: 2px 4px; color: inherit; background: transparent; border-radius: 4px; }
#swap { font-size: 13px; }
button i { font-family: system-ui,sans-serif; font-style: normal; line-height: 1; }
#swap i { font-size: 19px; vertical-align: -1px; }
.field { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); }
.lane { --lamp: var(--blue); min-width: 0; text-align: center; color: var(--lamp);
  background-image: radial-gradient(#54665b40 .65px,transparent .9px); background-size: 4px 4px; }
.lane + .lane { border-left: 1px solid #3c4945; }
.lane[data-team="1"] { --lamp: var(--red); }
.team { position: relative; display: flex; align-items: center; margin: 0 12px; color: var(--lamp); border-bottom: 1px solid #65776c60; }
.team::before { content: ''; width: 7px; height: 13px; flex: none; background: currentColor; transform: skew(-12deg); }
.team input { min-height: 43px; margin: 0; padding: 4px 5px; color: #f4f5eb; background: transparent; border: 0; border-radius: 2px;
  font-size: clamp(15px,4.5vw,19px); font-weight: 710; text-overflow: ellipsis; }
.team i { flex: none; width: 10px; height: 4px; border-right: 2px solid var(--screen); background: #a6b7b0; transform: rotate(-45deg); pointer-events: none; }
.team i::before { content: ''; position: absolute; left: -4px; border: 2px solid transparent; border-right-color: #a6b7b0; }
.score-pad { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; width: 100%;
  height: clamp(107px,calc(50vh - 132px),265px); color: var(--lamp); background: transparent; border-radius: 0; padding: 8px; }
.score-pad:active { transform: none; background: #ffffff13; }
.score-pad::after { content: attr(data-hint); color: #b6c3bb; text-transform: uppercase; font: 650 11px/1 system-ui,sans-serif; letter-spacing: .08em; }
.digits { display: flex; justify-content: center; gap: 5%; width: 100%; height: clamp(68px,15.5vh,115px); }
.digit { position: relative; flex: 0 1 42%; max-width: 59px; height: 100%; transform: skew(-4deg); }
.segment { position: absolute; inset: 0; background: currentColor; opacity: .075; }
.segment.on { opacity: 1; }
.segment:nth-child(1) { clip-path: polygon(8% 1%,94% 1%,80% 12%,22% 12%); }
.segment:nth-child(2) { clip-path: polygon(97% 3%,97% 44%,88% 49%,77% 44%,77% 15%); }
.segment:nth-child(3) { clip-path: polygon(89% 51%,97% 56%,97% 97%,77% 85%,77% 56%); }
.segment:nth-child(4) { clip-path: polygon(21% 88%,80% 88%,94% 99%,7% 99%); }
.segment:nth-child(5) { clip-path: polygon(3% 56%,12% 51%,23% 56%,23% 85%,3% 97%); }
.segment:nth-child(6) { clip-path: polygon(3% 3%,23% 15%,23% 44%,12% 49%,3% 44%); }
.segment:nth-child(7) { clip-path: polygon(15% 50%,25% 45%,75% 45%,85% 50%,75% 55%,25% 55%); }
.digit-text { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); overflow: hidden; }
.strip { min-height: 33px; gap: 8px; border-top: 1px solid #41504c; }
.strip > span { font-size: 10px; }
#rally { display: flex; gap: 3px; }
#rally i { width: 11px; height: 7px; background: #56635c; transform: skew(-15deg); }
#rally [data-team="0"] { background: var(--blue); }
#rally [data-team="1"] { background: var(--red); }
.actions { gap: 8px; margin: 10px 0 12px; }
.actions button { min-height: 44px; flex: 1; padding: 7px 4px; border: 1px solid #aeb6a9; border-radius: 7px; color: var(--ink); background: transparent; }
.actions #new { background: #e3e9d9; border-color: #b3c0a5; }
.return-arrow { display: inline-block; position: relative; width: 12px; height: 9px; margin: 0 2px; border: 1.5px solid currentColor; border-left: 0; border-radius: 0 8px 8px 0; }
.return-arrow::before { content: ''; position: absolute; top: -4px; left: 0; width: 5px; height: 5px; border: solid currentColor; border-width: 0 0 1.5px 1.5px; transform: rotate(45deg); }
.flag { display: inline-block; width: 12px; height: 13px; border-left: 1.5px solid currentColor; vertical-align: -2px; }
.flag::after { content: ''; display: block; width: 10px; height: 7px; background: currentColor; clip-path: polygon(0 0,100% 0,75% 50%,100% 100%,0 100%); }
.results { display: block; border-top: 2px solid var(--ink); }
.results-head { justify-content: space-between; gap: 6px; }
.results-head h2 { font-size: 17px; letter-spacing: -.03em; }
#show-history { font-size: 12px; }
#show-history i { font-size: 19px; vertical-align: -1px; }
.result { display: grid; grid-template-columns: 2.5ch minmax(0,1fr) auto minmax(0,1fr); align-items: center; gap: 7px;
  min-height: 35px; padding: 5px 2px; border-top: 1px solid var(--edge); font-size: 13px; }
.ordinal { color: #59665c; font: 600 12px/1 ui-monospace,monospace; }
.result strong { font: 740 15px/1.2 ui-monospace,monospace; white-space: nowrap; }
.result .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.result .name:last-child { text-align: right; }
.legacy { grid-column: 2 / -1; overflow-wrap: anywhere; }
#recent .legacy { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.empty { padding: 9px 0; font-size: 13px; color: #546256; border-top: 1px solid var(--edge); }
#log { width: calc(100% - 24px); max-width: 450px; max-height: 80vh; padding: 0 12px 12px; border: 1px solid var(--ink); border-radius: 10px; background: var(--sheet); color: var(--ink); }
#log::backdrop { background: #0e1b19b8; }
#log .results-head { position: sticky; top: 0; background: var(--sheet); min-height: 50px; }
#log .name { white-space: normal; overflow-wrap: anywhere; }
@media (forced-colors: active) {
  .digits { display: none; }
  .digit-text { position: static; width: auto; height: auto; clip-path: none; overflow: visible; font: bold clamp(42px,17vw,86px)/1 ui-monospace,monospace; }
}
@media (min-width: 320px) and (min-height: 720px) and (max-aspect-ratio: 9/16) {
  main { padding-top: max(3.2vh, env(safe-area-inset-top)); }
  .mast { margin-bottom: 2.6vh; }
  .rail { min-height: 51px; }
  .team input { min-height: 52px; }
  .strip { min-height: 43px; }
  .actions { margin-block: 2.5vh; }
  .actions button { min-height: 6.6vh; }
  .result { min-height: 5.6vh; font-size: 14px; }
}
@media (max-width: 279px) {
  main { padding: 6px; }
  .mast { gap: 5px; margin-bottom: 5px; min-height: 32px; }
  .mast h1 { font-size: 19px; }
  .court { width: 24px; height: 22px; }
  #status { font-size: 10px; }
  .rail, .strip { padding-inline: 7px; }
  .team { margin-inline: 5px; }
  .team input { font-size: 13px; }
  .score-pad { height: 93px; gap: 7px; }
  .digits { height: 55px; }
  #rally { gap: 2px; }
  #rally i { width: 7px; }
  .actions { gap: 4px; margin: 6px 0; }
  .actions button { font-size: 12px; }
  .result { gap: 4px; font-size: 11px; }
}
`,K=String.raw`
// Display settings. Team indices stay the same when players change ends.
const historyLimit = 10
const recentRounds = 2
const recentPoints = 8
const defaultNames = [t('蓝队', 'Blue'), t('红队', 'Red')]
let game = load({ a: defaultNames[0], b: defaultNames[1], points: [], history: [] })
const completed = () => game.completed ?? game.history.length
const teamAt = (side) => game.swapped ? 1 - side : side
const nameKey = (team) => team === 0 ? 'a' : 'b'
const nameOf = (team) => game[nameKey(team)] || defaultNames[team]
const pad = (n) => String(n).padStart(2, '0')

function update(next) {
  if (save(next)) game = next
  draw()
}

function scores() {
  const total = [0, 0]
  for (const team of game.points) total[team]++
  return total
}

// Seven segments, clockwise from the top, with the middle segment last.
const segments = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg']
function displayScore(button, score, name) {
  const digits = [...pad(score)].map(n => {
    const bars = [...'abcdefg'].map(s => '<i class="segment' + (segments[n].includes(s) ? ' on' : '') + '"></i>')
    return '<span class="digit">' + bars.join('') + '</span>'
  })
  button.innerHTML = '<span class="digit-text">' + score + '</span><span class="digits" aria-hidden="true">' + digits.join('') + '</span>'
  button.setAttribute('aria-label', name + ' · ' + score + ' · ' + t('加一分', 'Add one point'))
}

function resultRow(result, index) {
  const number = '<span class="ordinal">' + pad(completed() - index) + '</span>'
  // Older scoreboards stored the entire result as text, including both names.
  if (typeof result === 'string') return '<div class="result">' + number + '<span class="legacy">' + esc(result) + '</span></div>'
  const name = (side) => '<span class="name">' + esc(result.names[side]) + '</span>'
  return '<div class="result">' + number + name(0) + '<strong>' + esc(result.scores.join(' – ')) + '</strong>' + name(1) + '</div>'
}

function draw() {
  const total = scores()
  const playing = game.points.length > 0
  $('round').textContent = pad(completed() + 1)
  $('status').textContent = playing ? t('比赛中', 'In play') : t('待开局', 'Ready')
  $('status').classList.toggle('playing', playing)
  for (const [side, id] of ['left', 'right'].entries()) {
    const team = teamAt(side)
    const button = $(id)
    button.parentElement.dataset.team = team
    $(nameKey(side)).value = nameOf(team)
    displayScore(button, total[team], nameOf(team))
  }
  const tail = game.points.slice(-recentPoints)
  $('rally').innerHTML = Array.from({ length: recentPoints }, (_, i) =>
    i < tail.length ? '<i data-team="' + esc(tail[i]) + '"></i>' : '<i></i>'
  ).join('')
  $('rally').setAttribute('aria-label', tail.map(nameOf).join(', ') || t('暂无得分', 'No points yet'))
  $('undo').disabled = !playing && !game.previousRound
  $('undo').querySelector('span').textContent = !playing && game.previousRound ? t('恢复上局', 'Reopen round') : t('撤销', 'Undo')
  $('new').disabled = !playing
  const rows = game.history.map(resultRow)
  $('show-history').disabled = !rows.length
  $('recent').innerHTML = rows.slice(0, recentRounds).join('') || '<p class="empty">' + t('本局结束后，比分会记在这里。', 'Finished rounds appear here.') + '</p>'
  $('history').innerHTML = rows.join('')
}

for (const [side, id] of ['left', 'right'].entries()) {
  on(id, () => update({ ...game, points: [...game.points, teamAt(side)] }))
  const input = $(nameKey(side))
  input.onchange = () => {
    const team = teamAt(side)
    update({ ...game, [nameKey(team)]: input.value.trim() || nameOf(team) })
  }
  input.onkeydown = (event) => {
    if (event.isComposing) return
    if (event.key === 'Escape') input.value = nameOf(teamAt(side))
    if (event.key === 'Enter' || event.key === 'Escape') input.blur()
  }
}
on('swap', () => update({ ...game, swapped: !game.swapped }))
on('new', () => {
  const result = { names: [nameOf(0), nameOf(1)], scores: scores() }
  const history = [result, ...game.history]
  update({ ...game, completed: completed() + 1, history: history.slice(0, historyLimit), points: [],
    previousRound: { points: game.points, dropped: history.slice(historyLimit) } })
})
on('undo', () => {
  if (game.points.length) return update({ ...game, points: game.points.slice(0, -1) })
  const previous = game.previousRound
  if (previous) update({ ...game, points: previous.points, history: game.history.slice(1).concat(previous.dropped),
    completed: completed() - 1, previousRound: null })
})
on('show-history', () => $('log').showModal())
on('close-log', () => $('log').close())
draw()
`,q=e=>({html:ne(e),css:G,js:K,test:`const n=Number(document.querySelector('#left').textContent);pocketTest.click('#left');pocketTest.expectText('#left',String(n+1));pocketTest.click('#undo')`})})))()}var Y;function X(){return(X=e((()=>{J(),Y={goal:e=>({html:`<section class="hero"><b id="wish"></b><div class="big" id="sum"></div><div id="progress"></div><p id="left"></p></section>
    <section><form id="add"><label>${e(`存入金额`,`Deposit`)}<input id="cash" type="number" min=".01" max="9999999" step=".01" required placeholder="0.00"></label><button class="primary">${e(`存一笔`,`Log deposit`)}</button></form>
    <form id="edit"><label>${e(`心愿`,`Wish`)}<input id="name" maxlength="40" required></label><label>${e(`目标金额`,`Goal`)}<input type="number" min=".01" max="99999999" step=".01" required id="target"></label><button>${e(`更新目标`,`Update goal`)}</button></form>
    <button id="undo">${e(`撤销上一笔`,`Undo last deposit`)}</button><div id="history"></div></section>`,css:`.bar{background:#ffffff45}.bar i{background:#ffe192}#wish{font-size:22px}`,js:String.raw`
const goal = load({ name: t('旅行基金', 'Travel fund'), target: 100000, entries: [] })
function show() {
  const total = goal.entries.reduce((a, row) => a + row[1], 0)
  $('wish').textContent = $('name').value = goal.name
  $('target').value = goal.target / 100
  $('sum').textContent = (total / 100).toFixed(2)
  $('progress').innerHTML = bar((total / goal.target) * 100)
  $('left').textContent =
    total >= goal.target
      ? t('目标达成', 'Goal reached')
      : t('还差 ', 'To go ') + ((goal.target - total) / 100).toFixed(2)
  $('undo').disabled = !goal.entries.length
  $('history').innerHTML = goal.entries
    .map(
      ([date, n]) =>
        '<p class="between item">' + date + '<b>+' + (n / 100).toFixed(2) + '</b></p>',
    )
    .join('')
}
submit('edit', () => {
  goal.target = Math.round($('target').value * 100)
  goal.name = $('name').value
  save(goal)
  show()
})
submit('add', () => {
  goal.entries.unshift([day(), Math.round($('cash').value * 100)])
  $('cash').value = ''
  save(goal)
  show()
})
on('undo', () => {
  goal.entries.shift()
  save(goal)
  show()
})
show()
`,test:`pocketTest.fill('#cash','12.34');pocketTest.click('#add button');pocketTest.expectText('#history','12.34');pocketTest.click('#undo')`}),shift:e=>({html:`<section class="hero"><input type="month" id="month" aria-label="${e(`月份`,`Month`)}"><div id="total" class="big"></div></section>
    <section><form id="form"><label>${e(`上班日期`,`Shift date`)}<input type="date" required id="date"></label><div class="row">
    <label>${e(`上班`,`In`)}<input type="time" required id="start" value="09:00"></label><label>${e(`下班`,`Out`)}<input type="time" required id="end" value="18:00"></label></div>
    <label>${e(`休息（分钟）`,`Break in minutes`)}<input type="number" required min="0" max="1439" id="rest" value="60"></label>
    <p id="preview"></p><button class="primary">${e(`记录班次`,`Log shift`)}</button></form><div id="rows"></div></section>`,js:String.raw`
const shifts = load([])
$('date').value = day()
$('month').value = day().slice(0, 7)
function minutes(v) {
  const [h, m] = v.split(':')
  return h * 60 + Number(m)
}
function duration(n) {
  return Math.floor(n / 60) + ' h ' + (n % 60) + ' min'
}
function calculate() {
  const diff = minutes($('end').value) - minutes($('start').value)
  const n = ((diff + 1440) % 1440) - Number($('rest').value)
  $('preview').textContent =
    n > 0
      ? (diff < 0 ? t('次日下班 · ', 'Overnight · ') : '') + duration(n)
      : t('请检查起止时间和休息时长', 'Check shift times and break length')
  return n
}
function show() {
  let total = 0
  $('rows').innerHTML = ''
  shifts.forEach((s, i) => {
    if (!s.date.startsWith($('month').value)) return
    total += s.minutes
    const row = document.createElement('div')
    row.className = 'item between'
    row.innerHTML =
      '<span>' +
      esc(s.date) +
      ' · ' +
      duration(s.minutes) +
      '<br><small>' +
      esc(s.start) +
      ' – ' +
      esc(s.end) +
      ' · ' +
      esc(s.breakTime) +
      ' min</small></span><button aria-label="' +
      t('删除', 'Remove') +
      '">×</button>'
    row.querySelector('button').onclick = () => {
      shifts.splice(i, 1)
      save(shifts)
      show()
    }
    $('rows').append(row)
  })
  $('total').textContent = duration(total)
}
$('form').oninput = calculate
$('month').onchange = show
submit('form', () => {
  const minutes = calculate()
  if (!(minutes > 0)) return
  const date = $('date').value
  shifts.unshift({
    date,
    minutes,
    start: $('start').value,
    end: $('end').value,
    breakTime: $('rest').value,
  })
  $('month').value = date.slice(0, 7)
  save(shifts)
  show()
})
show()
calculate()
`,test:`pocketTest.fill('#start','22:00');pocketTest.fill('#end','06:00');pocketTest.fill('#rest','30');pocketTest.expectText('#preview','7 h 30 min')`}),score:q,breathe:e=>({html:`<section class="center"><div class="orb"><div id="bloom"></div><b id="phase"></b></div>
      <div class="big" id="time"></div><small>${e(`吸气 4 秒 · 呼气 6 秒`,`Inhale 4s · Exhale 6s`)}</small>
      <div class="row"><button id="start" class="primary"></button><button id="reset">${e(`重置`,`Reset`)}</button></div></section>`,css:`.orb{width:min(68vw,300px);aspect-ratio:1;position:relative;display:grid;place-items:center;margin:12px auto;background:#eef9f8;border-radius:50%}
      #bloom{position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle,#166461 36%,#5db6ae 37%,#5db6ae 48%,#9edcd4 49%,#9edcd4 62%,#dbf4ee 63%)}
      #phase{color:white;z-index:1;font-size:16px}`,js:String.raw`
const duration = 60
let elapsed = 0,
  start = 0,
  frame
function paint() {
  const n = Math.min(duration, elapsed + (start ? (Date.now() - start) / 1000 : 0))
  const phase = n % 10
  const expanded = phase < 4 ? phase / 4 : (10 - phase) / 6
  $('bloom').style.transform =
    'scale(' +
    (matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0.66 + 0.34 * expanded) +
    ')'
  $('phase').textContent =
    n >= duration ? t('完成', 'Done') : phase < 4 ? t('吸气', 'Inhale') : t('呼气', 'Exhale')
  $('time').textContent = Math.ceil(duration - n) + ' s'
  if (n >= duration) {
    start = 0
    elapsed = duration
  }
  $('start').textContent = start ? t('暂停', 'Pause') : t('开始', 'Start')
  if (start) frame = requestAnimationFrame(paint)
}
on('start', () => {
  cancelAnimationFrame(frame)
  if (start) {
    elapsed += (Date.now() - start) / 1000
    start = 0
  } else {
    if (elapsed >= duration) elapsed = 0
    start = Date.now()
  }
  paint()
})
on('reset', () => {
  cancelAnimationFrame(frame)
  start = elapsed = 0
  paint()
})
paint()
`,test:`pocketTest.click('#start');pocketTest.click('#reset');pocketTest.expectText('#time','60 s')`})}})))()}function Z(e){return`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${Q[e]}"/></svg>`}var Q,re,ie,ae,oe;function $(){return($=e((()=>{Q={nib:`M4 19l2-6L16 3l5 5-10 10-7 2z M6 13l5 5 M14 5l5 5`,export:`M12 15V3m-4 4 4-4 4 4 M5 13v6h14v-6`,undo:`M9 5 4 10l5 5 M5 10h9a6 6 0 0 1 6 6v2`,redo:`m15 5 5 5-5 5 M19 10h-9a6 6 0 0 0-6 6v2`,erase:`m4 13 9-9a2 2 0 0 1 3 0l4 4a2 2 0 0 1 0 3l-8 8H9l-5-5z M8 9l8 7 M12 19h8`,clear:`M5 6h14 M9 6V3h6v3 M7 6l1 14h8l1-14 M10 10v6m4-6v6`},re=e=>`
<section class="studio">
  <div class="mast">
    <h1><span class="stamp">${Z(`nib`)}</span>${e(`随手画`,`Sketch`)}</h1>
    <button id="export">${Z(`export`)}${e(`导出`,`Export`)}</button>
  </div>
  <div id="feedback" hidden><button id="retry">${e(`重试`,`Retry`)}</button></div>
  <div class="desk"><canvas width="800" height="800" id="paper" aria-label="${e(`画布`,`Canvas`)}"></canvas></div>
  <div class="tools">
    <div id="colors" role="group" aria-label="${e(`画笔颜色`,`Brush colors`)}"></div>
    <div class="brush-line">
      <label for="size">${e(`粗细`,`Size`)}</label>
      <input type="range" id="size" min="3" max="45" value="12" aria-label="${e(`笔刷粗细`,`Brush size`)}">
      <output for="size" id="width-value"></output>
      <button id="eraser" aria-pressed="false">${Z(`erase`)}${e(`橡皮擦`,`Eraser`)}</button>
    </div>
    <div class="history">
      <button id="undo">${Z(`undo`)}${e(`撤销`,`Undo`)}</button>
      <button id="redo">${Z(`redo`)}${e(`重做`,`Redo`)}</button>
      <button id="clear">${Z(`clear`)}${e(`清空`,`Clear`)}</button>
    </div>
  </div>
</section>
<section id="print" hidden aria-labelledby="print-title">
  <div class="mast"><h2 id="print-title">${e(`作品原图`,`Your drawing`)}</h2>
    <button id="back">${e(`返回画板`,`Back to sketch`)}</button></div>
  <div class="desk"><img id="original" alt="${e(`作品原图`,`Full-size drawing`)}"></div>
  <div class="print-foot">
    <small id="save-hint" role="status"></small>
    <button id="download">${e(`保存图片`,`Save image`)}</button>
  </div>
</section>`,ie=`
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
`,ae=String.raw`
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
`,oe=e=>({html:re(e),css:ie,js:ae,test:`pocketTest.click('#colors button');pocketTest.expectText('#undo','`+e(`撤销`,`Undo`)+`')`})})))()}var se;function ce(){return(ce=e((()=>{$(),se={draw:oe,palette:e=>({html:`<section><div id="palette"></div><div class="between"><input type="color" id="color" aria-label="${e(`主色`,`Base color`)}">
      <select id="rule" aria-label="${e(`配色规则`,`Harmony`)}"><option value="30">${e(`邻近色`,`Analogous`)}</option><option value="72">${e(`五等分`,`Pentad`)}</option><option value="0">${e(`单色`,`Monochrome`)}</option></select></div>
    <button class="primary" id="save">${e(`收藏配色`,`Save palette`)}</button></section><section><b>${e(`我的配色`,`My palettes`)}</b><div class="stack" id="saved"></div></section>`,css:`#palette div{display:flex;align-items:center;height:58px;padding:10px}#palette{overflow:hidden;border-radius:16px}#palette b{background:white;color:#212533;padding:5px 9px;border-radius:8px;font:600 15px monospace}
      #color{width:72px;padding:4px}select{flex:1}.swatch{flex:1;display:flex;padding:0;overflow:hidden}.swatch i{flex:1;height:46px}`,js:String.raw`
const saved = load([])
function colors(hex, step) {
  const [r, g, b] = hex
    .slice(1)
    .match(/../g)
    .map((c) => parseInt(c, 16) / 255)
  const high = Math.max(r, g, b),
    low = Math.min(r, g, b),
    range = high - low
  const light = (high + low) / 2,
    sat = range ? range / (1 - Math.abs(2 * light - 1)) : 0
  const hue = range
    ? 60 *
      (high === r ? (g - b) / range : high === g ? (b - r) / range + 2 : (r - g) / range + 4)
    : 0
  return [-2, -1, 0, 1, 2].map((i) => {
    if (i === 0) return hex
    const h = hue + step * i,
      l = Math.min(0.97, Math.max(0.03, light + i * (step && sat ? 0.055 : 0.16)))
    function channel(n) {
      const k = (n + (h + 360) / 30) % 12
      const value = l - sat * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))
      return Math.round(value * 255)
        .toString(16)
        .padStart(2, '0')
    }
    return '#' + [0, 8, 4].map(channel).join('')
  })
}
function draw() {
  const palette = colors($('color').value, Number($('rule').value))
  $('palette').innerHTML = palette
    .map((c) => '<div style="background:' + c + '"><b>' + c + '</b></div>')
    .join('')
  $('saved').innerHTML = ''
  for (const [i, [hex, rule]] of saved.entries()) {
    const row = document.createElement('div')
    row.className = 'between'
    const button = document.createElement('button')
    button.className = 'swatch'
    button.setAttribute('aria-label', hex)
    for (const c of colors(hex, Number(rule))) {
      const s = document.createElement('i')
      s.style.background = c
      button.append(s)
    }
    button.onclick = () => {
      $('color').value = hex
      $('rule').value = rule
      draw()
    }
    const remove = document.createElement('button')
    remove.textContent = '×'
    remove.setAttribute('aria-label', t('删除', 'Delete'))
    remove.onclick = () => {
      saved.splice(i, 1)
      save(saved)
      draw()
    }
    row.append(button, remove)
    $('saved').append(row)
  }
}
$('color').value = saved[0]?.[0] || '#386bc4'
$('rule').value = saved[0]?.[1] || '30'
$('color').oninput = draw
$('rule').onchange = draw
on('save', () => {
  const hex = $('color').value,
    rule = $('rule').value
  const idx = saved.findIndex((x) => x[0] === hex && x[1] === rule)
  if (idx >= 0) saved.splice(idx, 1)
  saved.unshift([hex, rule])
  save(saved)
  draw()
})
draw()
`,test:`pocketTest.click('#save');pocketTest.expectText('#palette',document.querySelector('#color').value)`})}})))()}var le;function ue(){return(ue=e((()=>{S(),k(),U(),X(),ce(),le={...x,...O,...te,...Y,...se}})))()}function de(e,n){let a=t.findIndex(t=>t.replayId===e);if(a<0)throw Error(n===`en`?`Template unavailable`:`模板暂不可用`);let[o,s,c,l,u,,,d,f,p,m]=r[a],h=(e,t)=>n===`en`?t:e,g=h(l,u),_={id:s,background:c,color:`#ffffff`},v=h(t[a].promptZh,t[a].promptEn),y=h(t[a].summaryZh,t[a].summaryEn),b=[h(d,p),h(f,m)],x=le[o](h),S=`#`+c.slice(1).match(/../g).map(e=>Math.round(255*.92+parseInt(e,16)*.08).toString(16)).join(``),C={"index.html":`<!doctype html>
<html lang="${n}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${g}</title><link rel="stylesheet" href="./styles.css"></head>
<body><main>
<header><h1>${g}</h1><svg aria-hidden="true" viewBox="0 0 40 14" fill="currentColor"><circle cx="7" cy="7" r="7"/><circle cx="20" cy="7" r="7" opacity=".55"/><circle cx="33" cy="7" r="7" opacity=".22"/></svg></header>
<div id="notice" role="status"></div>
${x.html}
</main><script src="./main.js"><\/script></body></html>`,"styles.css":`:root{--accent:${c};--paper:${S}}\n${i}\n${x.css??``}`,"main.js":`// ${h(`页面结构见 index.html，配色见 styles.css 顶部。`,`Markup: index.html. Theme: top of styles.css.`)}
 // ${h(`保留存储键和已保存的字段，新增字段要兼容旧记录。`,`Keep the storage key and read older records when adding fields.`)}
'use strict';\n(() => {\nconst key='${e}.v1'\n${ee}\n// ${g} · ${h(`功能与参数`,`Behavior and settings`)}\n${x.js}\n})()`,"tests/ui.js":`pocketTest.run(function () {
`+x.test+`
})`};return{id:`promo-`+e,entry:`empty-brief`,brief:{prompt:v,form:`app`,surface:`light`},noTools:{intent:{id:`brief`},ideas:[{title:g,goal:v}],brief:{recap:v,followUps:[],minutes:1}},plan:{completions:[{tools:[{name:`update_create_plan`,arguments:{name:g,icon:_,description:y,plan:b}}]}]},layout:{completions:[{tools:[...Object.keys(C).slice(0,3).map(e=>({name:`read_file`,arguments:{path:e}})),...Object.entries(C).map(([e,t])=>({name:`write_file`,path:e,contents:t})),{name:`set_meta`,arguments:{colorScheme:`light`,themeColor:S,...o===`draw`?{requestedCapabilities:[{connectionId:`sepzok-files`,capabilities:[`files_save`],optional:!0,description:h(`保存画好的图片`,`Save your drawing as a PNG`)}]}:{}}},{name:`update_create_plan`,arguments:{name:g,icon:_,items:b.map((e,t)=>({id:`i`+(t+1),label:e,status:`done`}))}},{name:`check_preview`},{name:`run_tests`,arguments:{suite:`ui`}},{name:`finish`}]}]},layoutIterate:{completions:[]},fill:{completions:[]},fillIterate:{completions:[]}}}function fe(){return(fe=e((()=>{n(),a(),ue()})))()}fe();export{de as authoredReplay};