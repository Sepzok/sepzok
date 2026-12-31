import type { Page, T } from '../base.ts'

const html = (t: T) => `
<div class="masthead">
  <h1><i class="book-icon" aria-hidden="true"></i>${t('习惯打卡', 'Habit Journal')}</h1>
  <button id="add"><span aria-hidden="true">+</span> ${t('新习惯', 'New habit')}</button>
</div>
<div class="habit-line">
  <div id="picker">
    <label class="select-wrap">
      <select id="habits" aria-label="${t('切换习惯', 'Switch habit')}"></select>
    </label>
    <button id="rename">${t('改名', 'Rename')}</button>
  </div>
  <form id="editor" hidden>
    <input id="name" required maxlength="40" autocomplete="off" aria-label="${t('习惯名称', 'Habit name')}" placeholder="${t('习惯名称', 'Habit name')}">
    <button id="save-name" type="submit">${t('保存', 'Save')}</button>
    <button id="cancel" type="button">${t('取消', 'Cancel')}</button>
  </form>
</div>
<fieldset id="entries" aria-label="${t('打卡记录', 'Check-in history')}">
<section class="ticket" aria-label="${t('今日打卡', 'Today’s check-in')}">
  <div class="date-block">
    <div id="weekday"></div>
    <time id="date"></time>
  </div>
  <div class="postmark" aria-label="${t('连续打卡天数', 'Day streak')}">
    <strong id="streak"></strong>
    <span>${t('连续天数', 'Day streak')}</span>
  </div>
  <button id="mark"><span class="mark-label"></span><span class="undo"></span></button>
</section>
<section class="calendar" aria-labelledby="calendar-title">
  <div class="calendar-head">
    <h2 id="calendar-title">${t('打卡日历', 'Stamp calendar')}</h2>
    <span id="range"></span>
  </div>
  <div id="weekdays" aria-hidden="true"></div>
  <div id="grid"></div>
  <div class="calendar-foot">
    <span id="count"></span><span>${t('点日期补签或撤销', 'Tap a date to add or undo a stamp')}</span>
  </div>
</section>
</fieldset>`

const css = `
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
`

const js = String.raw`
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
`

export const habit = (t: T): Page => ({
  html: html(t),
  css,
  js,
  test: "const label=document.querySelector('#mark').textContent;pocketTest.click('#mark');pocketTest.click('#mark');pocketTest.expectText('#mark',label)",
})
