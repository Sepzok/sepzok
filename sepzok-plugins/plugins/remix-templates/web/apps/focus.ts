import type { Page, T } from '../base.ts'

export const focus = (t: T): Page => ({
  html: `<section class="instrument" aria-label="${t('倒计时', 'Countdown')}">
    <div class="glass">
      <svg class="gauge" viewBox="10 -2 280 128" aria-hidden="true">
        <path class="rail" d="M46.15 75.04 A112 112 0 0 1 253.85 75.04"/>
        <path id="arc" pathLength="100" d="M46.15 75.04 A112 112 0 0 1 253.85 75.04"/>
        <g id="scale"></g>
        <text class="unit" x="21" y="116">${t('分钟', 'MIN')}</text>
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
      <div id="lengths" role="group" aria-label="${t('预设时长', 'Preset durations')}"></div>
      <button id="custom" aria-expanded="false" aria-controls="custom-form">${t('自定义', 'Custom')}</button>
    </div>
    <form id="custom-form" hidden>
      <label for="minutes">${t('分钟', 'Minutes')}</label>
      <input id="minutes" type="number" inputmode="numeric" step="1" required>
      <button type="submit">${t('确定', 'Set')}</button>
      <button type="button" id="cancel">${t('取消', 'Cancel')}</button>
    </form>
    <div class="actions">
      <button id="start" class="primary"><span class="symbol" aria-hidden="true"></span><span id="action"></span></button>
      <button id="reset">${t('重置', 'Reset')}</button>
    </div>
  </div>
  <section class="journal" aria-labelledby="week-heading">
    <div class="journal-heading">
      <h2 id="week-heading">${t('近七天', 'Last 7 days')}</h2>
      <span>${t('今日完成 ', '')}<b id="count">0</b><span id="count-unit"></span></span>
    </div>
    <ol id="week"></ol>
  </section>`,
  css: `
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
`,
  js: String.raw`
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
`,
  test: "pocketTest.click('#reset'); pocketTest.click('#lengths button'); pocketTest.expectText('#time','15:00')",
})
