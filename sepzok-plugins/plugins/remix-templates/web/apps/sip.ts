import type { Page, T } from '../base.ts'

// The liquid moves inside the fixed outline. The marks show quarters of the daily goal.
const glass = `<svg class="glass" viewBox="0 0 174 184" aria-hidden="true">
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
</svg>`

const pencil = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3 10-.6 3.6L6 13l7-7-3-3zM9 4l3 3"/></svg>`
const calendar = `<svg viewBox="0 0 18 18" aria-hidden="true"><rect x="2.5" y="4" width="13" height="11.5" rx="2"/><path d="M5.5 2v4m7-4v4m-10 2.5h13"/></svg>`

const html = (t: T) => `
<div class="waterfront">
  <div class="mast"><h1><svg viewBox="0 0 18 22" aria-hidden="true"><path fill="currentColor" d="M9 1C7 5 2 10 2 14.1a7 7 0 0 0 14 0C16 10 11 5 9 1Z"/><path d="M5.4 14.5q.3 2.3 2.7 3" fill="none" stroke="#c9eeea" stroke-width="1.5" stroke-linecap="round"/></svg>${t('喝水记录', 'Hydrate')}</h1><time id="stamp"></time></div>
  <div class="reading">
    <div class="readout">
      <h2>${t('今日饮水', 'Water today')}</h2>
      <p class="measure" aria-live="polite"><strong id="total"></strong> <span>ml</span></p>
      <button id="goal" aria-label="${t('修改每日目标', 'Edit daily goal')}"><span>${t('目标', 'Goal')} <b id="goal-ml"></b> ml</span>${pencil}</button>
    </div>
    ${glass}
  </div>
</div>
<section class="desk">
  <div class="section-head"><h2>${t('记一杯', 'Log a drink')} <small>ml</small></h2>
    <button id="undo"><svg viewBox="0 0 18 18" aria-hidden="true"><path d="m6.8 3.3-4 4 4 4M3.3 7.3h7.2a4.3 4.3 0 0 1 0 8.6"/></svg>${t('撤销上一杯', 'Undo last')}</button>
  </div>
  <div id="cups"><button id="custom">${t('自定义', 'Custom')}</button></div>
</section>
<section class="history">
  <div class="section-head"><h2>${t('近七天', 'Last 7 days')} <small>ml</small></h2>
    <button id="browse">${calendar}${t('每日记录', 'Daily log')}</button>
  </div>
  <div id="week"></div>
</section>
<dialog id="editor" aria-labelledby="edit-title">
  <form id="edit-form">
    <div class="sheet-head"><h2 id="edit-title"></h2><button class="close" type="button" aria-label="${t('关闭', 'Close')}">×</button></div>
    <label for="amount">${t('毫升', 'Millilitres')}</label>
    <input id="amount" type="number" inputmode="numeric" min="1" step="1" required>
    <p id="edit-error" role="status"></p><button class="action" id="apply"></button>
  </form>
</dialog>
<dialog id="journal" aria-labelledby="log-title">
  <div class="sheet-head"><h2 id="log-title">${t('每日记录', 'Daily log')}</h2><button class="close" aria-label="${t('关闭', 'Close')}">×</button></div>
  <label for="log-date">${t('查看日期', 'Choose a date')}</label><input id="log-date" type="date">
  <p id="log-summary"></p><ol id="entries"></ol>
</dialog>`

const css = `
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
}`

const js = String.raw`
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
`

export const sip = (t: T): Page => ({
  html: html(t),
  css,
  js,
  test: "const n=Number(document.querySelector('#total').textContent); pocketTest.click('#cups button'); pocketTest.expectText('#total',String(n+150)); pocketTest.click('#undo')",
})
