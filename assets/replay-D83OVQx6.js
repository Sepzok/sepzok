import{n as e,t}from"./collection-DL07AiKN.js";var n=`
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
`,r=String.raw`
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
`,i=e=>`
<div class="title">
  <h1>${e(`今日三件事`,`Top three`)}</h1>
  <button id="today">${e(`今天`,`Today`)}</button>
</div>
<div class="pad">
  <div class="rings" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>
  <div class="calendar">
    <button id="prev" aria-label="${e(`前一天`,`Previous day`)}">‹</button>
    <label><span id="weekday"></span><strong id="stamp"></strong>
      <input type="date" id="date" required aria-label="${e(`选择日期`,`Choose date`)}">
    </label>
    <button id="next" aria-label="${e(`后一天`,`Next day`)}">›</button>
  </div>
  <div id="week"></div>
  <div id="items"></div>
  <footer aria-live="polite">
    <div class="between"><span id="status"></span><b id="n"></b></div>
    <div id="progress"><i></i><i></i><i></i></div>
  </footer>
</div>`,a=`
body {
  --ink: #113f3b;
  --green: #087869;
  --line: #cddbd1;
  --sheet: #fffcf0;
  --gutter: clamp(12px, 5vw, 26px);
  color: var(--ink);
  background: repeating-linear-gradient(115deg,#ffffff03 0 1px,transparent 1px 4px),linear-gradient(145deg,#118577,#084840);
  min-height: 100vh;
}
header { display: none }
#notice:empty { display:none }
#notice:not(:empty) { position:fixed; bottom:8px; left:4%; right:4%; z-index:1; margin:0; text-align:center; font-size:14px }
main { padding: max(10px,env(safe-area-inset-top)) 4vw max(14px,env(safe-area-inset-bottom)) }
.title { margin:0; display:flex; align-items:center; justify-content:space-between; height:10vh; max-height:90px; color:var(--sheet) }
h1 { font: bold clamp(24px,7.6vw,36px) Georgia,serif }
button { padding:0; background:transparent; color:inherit; min-height:42px }
#today { border:1px solid #ffffff80; border-radius:24px; padding:0 16px; font-size:15px }
.pad {
  margin-top: 2vh;
  height: min(82vh,810px);
  display:grid;
  grid-template-rows: 22% 14% 1fr 17%;
  background:var(--sheet);
  padding:0 var(--gutter);
  border-radius:10px;
  box-shadow:0 3px #d2d7c6,0 6px #faf6e1,0 15px 25px #002b2666;
  position:relative;
}
.rings { position:absolute; top:-10px; left:8%; right:8%; display:flex; justify-content:space-between }
.rings i { width:7px; height:24px; border-radius:6px; background:linear-gradient(90deg,#97703b,#ffe5a8 45%,#c28940); box-shadow:1px 2px 2px #493b27aa }
.calendar { display:flex; align-items:center; justify-content:space-between; padding-top:12px }
.calendar button { font:32px Georgia; color:var(--green); width:42px }
.calendar label { position:relative; text-align:center; color:var(--ink); font-weight:600 }
.calendar label:focus-within { outline:2px solid var(--green) }
#weekday { color:var(--green); font-size:14px }
#stamp { display:block; font: bold clamp(30px,10vw,46px)/1.25 Georgia,serif; white-space:nowrap }
#date { position:absolute; inset:0; opacity:0; height:100%; padding:0; cursor:pointer }
#date::-webkit-calendar-picker-indicator { position:absolute; inset:0; width:100%; height:100%; margin:0; padding:0; cursor:pointer }
#week { display:grid; grid-template-columns:repeat(7,1fr); align-items:center; border-block:1px solid var(--line) }
#week button { font-size:17px; border-radius:20px; padding:5px 0 }
#week small { display:block; color:inherit; font-size:12px; font-weight:500 }
#week [aria-current] { background:var(--green); color:white }
#items { display:grid; grid-template-rows:repeat(3,1fr); min-height:0 }
.entry { display:grid; grid-template-columns:1fr 44px; align-items:center; border-bottom:1px solid var(--line); gap:6px }
.entry label { min-width:0; color:var(--green); font:bold 15px Georgia,serif; letter-spacing:.08em }
textarea {
  font: 550 clamp(17px,5vw,22px)/1.4 system-ui,sans-serif;
  letter-spacing:normal; resize:none; border:none; border-radius:0;
  background:transparent; padding:0; min-height:1.4em; height:1.4em; max-height:2.8em;
  margin-top:5px; color:var(--ink);
}
textarea::placeholder { color:#81938b; font-weight:400 }
.entry:focus-within { border-color:var(--green) }
textarea:focus { outline:none; box-shadow:0 2px var(--green) }
.entry.done textarea { text-decoration:line-through; color:#748880 }
.entry input {
  appearance:none; margin:0; padding:0; min-height:44px; background:none;
  display:grid; place-items:center; border:none; cursor:pointer;
}
.entry input:before { content:''; width:26px; height:26px; border-radius:50%; border:2px solid #86aca0 }
.entry input:checked:before { background:var(--green); border-color:var(--green) }
.entry input:checked:after { content:''; position:absolute; width:6px; height:13px; border:solid white; border-width:0 2px 2px 0; transform:translateY(-2px) rotate(45deg) }
footer { display:grid; align-content:center; gap:10px; color:var(--green); font-weight:600 }
#n { font: bold 24px Georgia,serif }
#progress { display:flex; gap:6px }
#progress i { flex:1; height:8px; border-radius:6px; background:#dce6dc }
#progress .filled { background:var(--green) }
@media(max-width:319px),(max-height:540px) {
  .title { height:42px }
  h1 { font-size:19px }
  #today { min-height:32px; font-size:13px; padding:0 9px }
  #week { display:none }
  .pad { margin-top:10px; height:calc(100vh - 86px); min-height:250px; grid-template-rows:23% 1fr 16% }
  .rings i { height:15px; width:5px }
  #stamp { font-size:20px }
  #weekday { font-size:11px }
  .calendar { padding:3px 0 0 }
  .calendar button { width:32px }
  .entry { grid-template-columns:1fr 34px; gap:2px }
  .entry label { font-size:11px }
  textarea { font-size:16px; margin:0; line-height:1.22; min-height:2.44em; max-height:2.44em }
  #n { font-size:17px }
  footer { gap:4px; font-size:13px }
}
`,o=String.raw`
const limit = 100
const prompts = t(['第一件事', '第二件事', '第三件事'], ['First priority', 'Second priority', 'Third priority'])
const lists = load({})
let selected = day()
let today = selected
let dirty = false
let pending, midnight

function flush() {
  clearTimeout(pending)
  if (dirty && save(lists)) dirty = false
}

function progress(items) {
  const count = items.filter(item => item.done).length
  $('n').textContent = count + ' / 3'
  $('status').textContent = count === 3 ? t('全部完成', 'All done') : t('已完成', 'Completed')
  Array.from($('progress').children).forEach((part, i) => part.classList.toggle('filled', i < count))
}

function fit(text) {
  text.style.height = 'auto'
  text.style.height = text.scrollHeight + 'px'
}

function show(date) {
  flush()
  selected = date
  $('date').value = date
  const d = new Date(date + 'T12:00:00')
  const locale = t('zh-CN', 'en-US')
  $('weekday').textContent = d.getFullYear() + ' · ' + d.toLocaleDateString(locale, {weekday:'long'})
  $('stamp').textContent = d.toLocaleDateString(locale, {month:'short', day:'numeric'})
  $('week').replaceChildren()
  const monday = (d.getDay() + 6) % 7
  for (let i = 0; i < 7; i++) {
    const value = day(i - monday, d.getTime())
    const weekday = new Date(value + 'T12:00:00')
    const button = document.createElement('button')
    const name = document.createElement('small')
    name.textContent = weekday.toLocaleDateString(locale, {weekday:'narrow'})
    button.append(name, String(weekday.getDate()))
    button.setAttribute('aria-label', weekday.toLocaleDateString(locale, {dateStyle:'full'}))
    if (value === date) button.setAttribute('aria-current', 'date')
    button.onclick = () => show(value)
    $('week').append(button)
  }

  const items = lists[date] || prompts.map(() => ({text:'', done:false}))
  $('items').replaceChildren()
  items.forEach((item, i) => {
    const row = document.createElement('div')
    row.className = 'entry'
    row.innerHTML = '<label>0' + (i + 1) + '<textarea rows="1"></textarea></label><input type="checkbox">'
    const text = row.querySelector('textarea')
    const check = row.querySelector('input')
    text.placeholder = prompts[i]
    text.setAttribute('aria-label', prompts[i])
    text.maxLength = limit
    text.enterKeyHint = i < 2 ? 'next' : 'done'
    text.value = item.text
    check.setAttribute('aria-label', t('完成第', 'Complete priority ') + (i + 1) + t('件事', ''))
    function update() {
      check.disabled = !item.text.trim()
      check.checked = item.done
      row.classList.toggle('done', item.done)
      progress(items)
    }
    function edit() {
      item.text = text.value
      item.done = check.checked && !!item.text.trim()
      lists[date] = items
      dirty = true
      update()
      clearTimeout(pending)
      pending = setTimeout(flush, 250)
    }
    text.oninput = () => { fit(text); edit() }
    text.onblur = flush
    check.onchange = () => { edit(); flush() }
    function advance(event) {
      if (event.isComposing || !event.cancelable) return
      event.preventDefault()
      if (i < 2) row.nextElementSibling.querySelector('textarea').focus()
      else text.blur()
    }
    text.onkeydown = event => {
      if (event.key === 'Enter' && event.keyCode !== 229) advance(event)
    }
    text.onbeforeinput = event => {
      if (event.inputType === 'insertLineBreak' || event.inputType === 'insertParagraph') advance(event)
    }
    $('items').append(row)
    fit(text)
    update()
  })
}

function move(offset) {
  show(day(offset, new Date(selected + 'T12:00:00').getTime()))
}
$('prev').onclick = () => move(-1)
$('next').onclick = () => move(1)
$('today').onclick = () => show(day())
$('date').onchange = () => show($('date').value || selected)
window.addEventListener('resize', () => document.querySelectorAll('textarea').forEach(fit))

// Follow today unless the user is editing or looking at another date.
function refresh() {
  clearTimeout(midnight)
  if (document.hidden) return
  const now = day()
  if (today !== now && selected === today && document.activeElement.tagName !== 'TEXTAREA') show(now)
  today = now
  const next = new Date()
  next.setHours(24, 0, 0, 0)
  midnight = setTimeout(refresh, next.getTime() - Date.now())
}
function pause() {
  clearTimeout(midnight)
  flush()
}
document.addEventListener('visibilitychange', () => document.hidden ? pause() : refresh())
window.addEventListener('pagehide', pause)
window.addEventListener('pageshow', refresh)
show(selected)
refresh()
`,s=e=>({html:i(e),css:a,js:o,test:`pocketTest.fill('#items textarea','A'); pocketTest.click('#items input'); pocketTest.expectText('#n','1 / 3')`}),c=e=>({html:`<section class="instrument" aria-label="${e(`倒计时`,`Countdown`)}">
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
`,test:`pocketTest.click('#reset'); pocketTest.click('#lengths button'); pocketTest.expectText('#time','15:00')`}),l=`<svg class="glass" viewBox="0 0 174 184" aria-hidden="true">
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
</svg>`,u=`<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3 10-.6 3.6L6 13l7-7-3-3zM9 4l3 3"/></svg>`,d=`<svg viewBox="0 0 18 18" aria-hidden="true"><rect x="2.5" y="4" width="13" height="11.5" rx="2"/><path d="M5.5 2v4m7-4v4m-10 2.5h13"/></svg>`,f=e=>`
<div class="waterfront">
  <div class="mast"><h1><svg viewBox="0 0 18 22" aria-hidden="true"><path fill="currentColor" d="M9 1C7 5 2 10 2 14.1a7 7 0 0 0 14 0C16 10 11 5 9 1Z"/><path d="M5.4 14.5q.3 2.3 2.7 3" fill="none" stroke="#c9eeea" stroke-width="1.5" stroke-linecap="round"/></svg>${e(`喝水记录`,`Hydrate`)}</h1><time id="stamp"></time></div>
  <div class="reading">
    <div class="readout">
      <h2>${e(`今日饮水`,`Water today`)}</h2>
      <p class="measure" aria-live="polite"><strong id="total"></strong> <span>ml</span></p>
      <button id="goal" aria-label="${e(`修改每日目标`,`Edit daily goal`)}"><span>${e(`目标`,`Goal`)} <b id="goal-ml"></b> ml</span>${u}</button>
    </div>
    ${l}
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
    <button id="browse">${d}${e(`每日记录`,`Daily log`)}</button>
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
</dialog>`,p=`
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
}`,m=String.raw`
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
`,h=e=>({html:f(e),css:p,js:m,test:`const n=Number(document.querySelector('#total').textContent); pocketTest.click('#cups button'); pocketTest.expectText('#total',String(n+150)); pocketTest.click('#undo')`}),g=e=>`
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
`,y={focus:c,sip:h,three:s,habit:e=>({html:g(e),css:_,js:v,test:`const label=document.querySelector('#mark').textContent;pocketTest.click('#mark');pocketTest.click('#mark');pocketTest.expectText('#mark',label)`}),mood:e=>({html:`<section><div class="between"><h2>${e(`这一天过得怎样？`,`How was your day?`)}</h2></div>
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
`,test:`pocketTest.click('#faces button');pocketTest.expectText('#feeling','`+e(`低落`,`Low`)+`')`})},b=`
<svg aria-hidden="true" viewBox="0 0 164 142">
  <path fill="#ffffff38" d="M0 62q2-12 15-12a18 18 0 0 1 35 2q10 0 12 10zm110-26q0-10 10-10a14 14 0 0 1 27 0q12 0 14 10z"/>
  <ellipse cx="86" cy="131" rx="62" ry="5" fill="#123888" opacity=".38"/>
  <g transform="rotate(7 85 80)" stroke="#142f5a" stroke-width="3" stroke-linejoin="round">
    <path d="M52 117v9m63-9v9" stroke-width="10" stroke-linecap="round"/>
    <path d="M66 49V11h33v38" fill="none" stroke-width="5"/>
    <rect x="62" y="7" width="41" height="8" rx="4" fill="#304c74"/>
    <rect x="31" y="41" width="108" height="79" rx="13" fill="#e68426"/>
    <rect x="24" y="41" width="103" height="79" rx="13" fill="#ffbe32"/>
    <path d="M31 62v-7q0-8 9-8h73" stroke="#ffe495" stroke-linecap="round" fill="none"/>
    <path d="M46 41v79m58-79v79" stroke-width="9"/>
    <path d="M46 41v79m58-79v79" stroke="#375574" stroke-width="4"/>
    <g transform="rotate(-23 76 80)">
      <rect x="56" y="61" width="40" height="36" rx="5" fill="#1573db" stroke="white" stroke-width="4"/>
      <path fill="white" stroke="none" d="M74 69q2-6 4 0l1 7 10 6v3l-10-3-1 7 3 2v2l-5-1-5 1v-2l3-2-1-7-10 3v-3l10-6z"/>
    </g>
    <path d="M101 19q18 0 21 31" fill="none"/>
    <path d="M118 43h10l12 28-16 6-11-27z" fill="#fa6046" stroke="white" stroke-width="2"/>
    <circle cx="121" cy="50" r="2" stroke="none" fill="white"/>
  </g>
</svg>`,x=e=>`
<div class="sky">
  <div aria-live="polite">
    <strong id="status"></strong>
    <div id="count"></div>
    <div id="progress"><i></i></div>
    ${e(`已装好`,`Packed`)}
  </div>
  ${b}
</div>
<nav>
  <button id="all">${e(`全部`,`All`)}</button>
  <button id="left">${e(`未装`,`To pack`)}</button>
</nav>
<div id="items"></div>
<div class="actions">
  <button id="reset">${e(`全部取消勾选`,`Uncheck all`)}</button>
  <button id="undo" hidden></button>
</div>
<form id="form">
  <input id="name" required maxlength="60" aria-label="${e(`物品名称`,`Item name`)}" placeholder="${e(`还要带什么？`,`Add an item`)}">
  <button aria-label="${e(`添加`,`Add`)}">＋</button>
</form>`,S=`
:root { --blue:#1559c5; --ink:#102e59; --line:#dae5f2 }
body { background:#f6faff; color:var(--ink) }
main {
  height:100vh; height:100dvh; padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom);
  display:flex; flex-direction:column; background:white;
}
main > * { margin:0; flex:none }
header, .sky { background:var(--blue); color:white; padding:20px 6% 0 }
header svg { display:none }
.sky { display:flex; justify-content:space-between; align-items:center; padding:8px 6% 20px; font-size:14px }
.sky svg { width:48%; max-height:165px }
.sky > div { width:48% }
#status { font-size:17px }
#count { font:bold clamp(30px,11vw,48px)/1.3 system-ui; white-space:nowrap }
#progress { background:#ffffff42; border-radius:8px; margin:7px 0; overflow:hidden }
#progress i { display:block; height:7px; background:#ffcd4c; border-radius:8px }
button { background:none; color:var(--blue); font-size:15px; padding:0 10px; min-height:44px }
nav, .actions { display:flex; align-items:center; padding:0 4% }
nav { border-bottom:1px solid var(--line); gap:12px }
nav button { min-height:50px; color:#536582; border-radius:0 }
nav button[aria-pressed=true] { background:none; color:var(--blue); box-shadow:inset 0 -3px }
#items { flex:1; overflow:auto; padding:0 4%; overscroll-behavior:contain }
.entry { display:flex; align-items:center; border-bottom:1px solid var(--line) }
.entry label { display:flex; align-items:center; gap:14px; padding:10px 6px; min-height:56px; flex:1; min-width:0; color:var(--ink); font-size:17px; font-weight:550 }
.entry input { flex:none; width:24px; min-height:24px; margin:0; appearance:none; border:2px solid #9aaec9; border-radius:8px; padding:0; height:24px; background:white }
.entry input:checked { background:var(--blue); border-color:var(--blue) }
.entry input:checked::after {
  content:""; display:block; width:6px; height:12px; margin:1px 0 0 6px;
  border:solid white; border-width:0 3px 3px 0; transform:rotate(45deg);
}
.entry input:checked + span { text-decoration:line-through; color:#657793 }
.entry button { flex:none; width:44px; color:#667b99; font:22px system-ui }
#items p { text-align:center; margin:18px auto }
.actions { justify-content:space-between }
.actions button { font-size:14px; padding:0 5px }
#reset { color:#526781 }
form { grid-template-columns:1fr 52px; gap:10px; padding:0 5% 16px }
#name { background:#f2f7fd; border-color:var(--line); font-size:16px }
form button { background:var(--blue); color:white; font-size:25px }
@media(max-height:700px), (max-width:319px) {
  header { padding-top:6px }
  h1 { font-size:20px }
  .sky { padding-block:2px 8px }
  .sky svg { max-height:94px }
  #count { font-size:26px }
  #progress { margin:3px 0 }
  .entry label, nav button { min-height:46px }
  form { padding-bottom:6px }
}
@media(max-width:319px) {
  .sky > div { width:60% }
  .sky svg { width:40% }
  .actions button { font-size:12px; padding:0 2px }
  .entry label { gap:7px; font-size:15px }
}
`,C=String.raw`
const essentials = t(
  ['证件', '充电器', '换洗衣物', '耳机', '洗漱包'],
  ['ID', 'Charger', 'Clothes', 'Headphones', 'Toiletries'],
)
let items = load(essentials.map(name => ({ name, packed: false })))
let remainingOnly = false
let previous = null

function change(next, undoLabel = '') {
  if (save(next)) {
    previous = undoLabel ? items : null
    $('undo').textContent = undoLabel
    items = next
  }
  render()
}

function render() {
  const packed = items.filter(item => item.packed).length
  const left = items.length - packed
  $('count').style.fontSize = items.length >= 100 ? '20px' : ''
  $('count').textContent = packed + ' / ' + items.length
  $('status').textContent = !items.length ? t('准备出发', 'Get ready')
    : left ? t('还差 ' + left + ' 件', left + ' left') : t('全部装好', 'All packed')
  $('progress').firstElementChild.style.width = 100 * packed / (items.length || 1) + '%'
  $('reset').disabled = !packed
  $('undo').hidden = !previous
  $('all').setAttribute('aria-pressed', String(!remainingOnly))
  $('left').setAttribute('aria-pressed', String(remainingOnly))
  const list = $('items')
  const offset = list.scrollTop
  list.replaceChildren()
  items.forEach((item, i) => {
    if (remainingOnly && item.packed) return
    const row = document.createElement('div')
    row.className = 'entry'
    row.innerHTML = '<label><input type="checkbox"><span></span></label><button>×</button>'
    row.querySelector('span').textContent = item.name
    const box = row.querySelector('input')
    box.checked = item.packed
    box.onchange = () => {
      const next = items.slice()
      next[i] = { ...item, packed: box.checked }
      change(next, remainingOnly ? t('撤销勾选', 'Undo check') : '')
    }
    const remove = row.querySelector('button')
    remove.setAttribute('aria-label', t('删除 ', 'Delete ') + item.name)
    remove.onclick = () => change(items.filter((_, index) => index !== i), t('撤销删除', 'Undo delete'))
    list.append(row)
  })
  if (!list.childElementCount) {
    const message = document.createElement('p')
    message.textContent = items.length ? t('都装好了，可以出发了', 'All packed. Ready to go.')
      : t('添加第一件物品', 'Add your first item')
    list.append(message)
  }
  list.scrollTop = offset
}

function filter(onlyLeft) {
  remainingOnly = onlyLeft
  render()
  $('items').scrollTop = 0
}
on('all', () => filter(false))
on('left', () => filter(true))
on('undo', () => change(previous))
on('reset', () => change(items.map(item => ({ ...item, packed: false })), t('撤销重置', 'Undo reset')))
submit('form', () => {
  const name = $('name').value.trim()
  if (!name) return
  const next = [{ name, packed: false }, ...items]
  change(next)
  if (items === next) {
    $('name').value = ''
    $('items').scrollTop = 0
  }
})
render()
`,w=e=>({html:x(e),css:S,js:C,test:`pocketTest.fill('#name','USB');pocketTest.click('#form button');pocketTest.expectText('#items','USB');pocketTest.click('#items button')`}),T=e=>`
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
</div>`,E=`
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
`,ee=String.raw`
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
`,te={wheel:e=>({html:T(e),css:E,js:ee,test:`pocketTest.click('#edit');pocketTest.fill('#list','Rice');pocketTest.click('#save-menu');pocketTest.click('#spin');pocketTest.expectText('#choice','Rice')`}),trip:w,split:e=>({html:`<section class="hero center"><small>${e(`每人支付`,`Per person`)}</small><b id="price" class="big"></b><p id="extra"></p></section>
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
`,test:`pocketTest.fill('#title','Travel');pocketTest.click('#form button');pocketTest.expectText('#list','Travel')`})},D=`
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
</svg>`,O=`<svg class="sky" viewBox="0 0 172 92" fill="none" aria-hidden="true">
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
</svg>`,k=e=>`${D}
<section id="game">
  <div class="mast">${O}<h1>${e(`翻牌配对`,`Pairs`)}</h1><p id="hint" role="status"></p></div>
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
</section>`,A=`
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
`,j=String.raw`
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
`,M=e=>({html:k(e),css:A,js:j,test:`pocketTest.click('#reset');pocketTest.click('#board button');pocketTest.click('#board button:nth-child(2)');pocketTest.expectText('#moves','1')`}),N=`<svg class="bookplate" viewBox="0 0 112 146" aria-hidden="true" fill="none">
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
</svg>`,P=e=>`
<div class="mast">
  <h1><i class="shelf-mark" aria-hidden="true"></i>${e(`我的书架`,`My bookshelf`)}</h1>
  <button id="add" class="text-button">${e(`＋ 添加书籍`,`+ Add book`)}</button>
</div>
<section id="jacket">
  ${N}<i class="ribbon" aria-hidden="true"></i>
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
</section>`,F=`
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
`,I=String.raw`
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
`,L={memory:M,cards:e=>({html:`<section><div class="between"><b id="progress"></b><span id="label"></span></div>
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
`,test:`pocketTest.click('#restart');pocketTest.click('#keys button');pocketTest.expectText('#round','1 / 10')`}),reading:e=>({html:P(e),css:F,js:I,test:`pocketTest.fill('#name','Test book');pocketTest.fill('#total','100');pocketTest.fill('#page','40');pocketTest.click('#form button');pocketTest.expectText('#percent','40%')`})};function R(e,t,n,r){return`<div class="lane">
    <label class="team"><input id="${t}" maxlength="20" autocomplete="off" aria-label="${r}"><i aria-hidden="true"></i></label>
    <button id="${n}" class="score-pad" data-hint="${e(`点按 +1`,`Tap +1`)}"></button>
  </div>`}function z(e){return`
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
    ${R(e,`a`,`left`,e(`左侧队名`,`Left team name`))}
    ${R(e,`b`,`right`,e(`右侧队名`,`Right team name`))}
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
</dialog>`}var B=`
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
`,V=String.raw`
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
`,H={goal:e=>({html:`<section class="hero"><b id="wish"></b><div class="big" id="sum"></div><div id="progress"></div><p id="left"></p></section>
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
`,test:`pocketTest.fill('#start','22:00');pocketTest.fill('#end','06:00');pocketTest.fill('#rest','30');pocketTest.expectText('#preview','7 h 30 min')`}),score:e=>({html:z(e),css:B,js:V,test:`const n=Number(document.querySelector('#left').textContent);pocketTest.click('#left');pocketTest.expectText('#left',String(n+1));pocketTest.click('#undo')`}),breathe:e=>({html:`<section class="center"><div class="orb"><div id="bloom"></div><b id="phase"></b></div>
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
`,test:`pocketTest.click('#start');pocketTest.click('#reset');pocketTest.expectText('#time','60 s')`})},U=e=>String.raw`
<main class="inPreview">
<header>
<h1><svg viewBox="0 0 34 34" aria-hidden="true"><g transform="rotate(-12 17 17)"><rect x="4" y="4" width="12" height="27" rx="6" fill="#ff6338"/><rect x="4" y="4" width="12" height="27" rx="6" fill="#ffb854" transform="rotate(44 10 25)"/><rect x="4" y="4" width="12" height="27" rx="6" fill="#6356f7" transform="rotate(88 10 25)"/><circle cx="10" cy="25" r="2.15" fill="white"/></g></svg>${e(`灵感配色`,`Palette`)}</h1>
<div class="flex"><button id="undo" class="icon" aria-label="${e(`撤销`,`Undo`)}" data-ico="undo"></button><button id="redo" class="icon" aria-label="${e(`重做`,`Redo`)}" data-ico="redo"></button><button id="library" data-ico="folder" aria-label="${e(`收藏夹`,`Library`)}">${e(`收藏夹`,`Library`)}</button></div>
</header>
<div id="strip"></div><div id="codes"></div>
<nav aria-label="${e(`配色工具`,`Palette tools`)}">
<button data-panel="tune" data-ico="tune" aria-pressed="false">${e(`调色`,`Edit`)}</button>
<button data-panel="photoPanel" data-ico="photo">${e(`取色`,`Pick`)}</button>
<button data-panel="contrast" data-ico="contrast">${e(`对比度`,`Contrast`)}</button>
<button data-panel="blend" data-ico="blend">${e(`渐变`,`Blend`)}</button>
<button data-panel="preview" data-ico="layout" aria-pressed="true">${e(`预览`,`Preview`)}</button>
</nav>
<section id="tune" hidden>
<div class="valueRow"><span id="dot"></span><input id="hex" aria-label="${e(`当前色值`,`Current color`)}" maxlength="7" spellcheck="false"><button class="icon" id="copy" data-ico="copy" aria-label="${e(`复制当前色值`,`Copy current color`)}"></button><button id="import" data-ico="enter" class="soft">${e(`导入色值`,`Import`)}</button><button id="manage" data-ico="more" aria-label="${e(`增减颜色和排序`,`Add, remove or reorder colors`)}" title="${e(`增减颜色和排序`,`Add, remove or reorder colors`)}"></button></div>
<div id="sv" tabindex="0" aria-label="${e(`左右调整饱和度，上下调整明度`,`Horizontal saturation, vertical brightness`)}"><div id="knob"></div></div>
<div id="rail" tabindex="0" role="slider" aria-label="${e(`色相`,`Hue`)}" aria-valuemin="0" aria-valuemax="360"><div id="hue"><div id="hueKnob"></div></div></div>
<div id="components">
<label><select id="mode" aria-label="${e(`颜色格式`,`Color space`)}"><option>RGB</option><option>HSL</option><option>HSV</option></select><svg viewBox="0 0 20 20"><path d="m5 8 5 5 5-5"/></svg></label>
<label class="field"><span>R</span><input id="v0" inputmode="decimal" autocomplete="off"></label>
<label class="field"><span>G</span><input id="v1" inputmode="decimal" autocomplete="off"></label>
<label class="field"><span>B</span><input id="v2" inputmode="decimal" autocomplete="off"></label>
</div>
</section>
<section id="photoPanel" hidden>
<button id="droparea" data-ico="photo"><b>${e(`从图片取色`,`Pick colors from a photo`)}</b><small>${e(`选择、拖入或粘贴图片，仅在本机处理`,`Choose, drop or paste a photo. It stays on your device.`)}</small></button>
<input id="file" type="file" accept="image/*">
<div id="photoWrap" hidden><img id="photo" alt="${e(`取色图片`,`Source image`)}" draggable="false"><div id="aim"></div><canvas id="zoom" width="160" height="160" hidden></canvas></div>
<div class="between" id="sampling" hidden><button id="pixel" aria-label="${e(`复制取样颜色`,`Copy sample`)}"><i></i><span></span></button><button id="replace" data-ico="photo">${e(`换图`,`Change`)}</button></div>
<div class="choices" id="dominants" hidden></div>
<div class="tools" id="photoActions" hidden><button class="outline" id="pick">${e(`替换选中色`,`Use sample`)}</button><button class="dark" id="adopt">${e(`整组取色`,`Use palette`)}</button></div>
</section>
<section id="contrast" hidden>
<div id="pair"><button id="fg"><i></i>${e(`文字`,`Text`)}<b></b></button><button id="flip" data-ico="swap" aria-label="${e(`交换前景色与背景色`,`Swap colors`)}"></button><button id="bg"><i></i>${e(`背景`,`Base`)}<b></b></button></div>
<div id="sample"><strong>${e(`Aa 字样预览`,`Aa Preview`)}</strong><input id="previewText" aria-label="${e(`输入试读文字`,`Sample text`)}" maxlength="28" placeholder="${e(`点这里试试你的文字`,`Try your own text`)}"></div>
<div class="between"><span id="ratio"></span><span id="rating"></span></div>
<div class="between"><div id="hintGrade"><span class="hint">${e(`正文 AA ≥ 4.5:1　AAA ≥ 7:1`,`AA ≥ 4.5:1 · AAA ≥ 7:1`)}</span><span class="hint">${e(`大字 AA ≥ 3:1`,`Large AA ≥ 3:1`)}</span></div><button class="soft" id="fix">${e(`调整文字色`,`Adjust text`)}</button></div>
</section>
<section id="blend" hidden>
<div id="blendView"></div>
<div id="splitHead"><small>${e(`点色块选择渐变色`,`Tap colors to add stops`)}</small><button id="reverse" data-ico="swap">${e(`反转方向`,`Reverse`)}</button></div>
<div class="between"><label for="angle">${e(`角度`,`Angle`)}</label><input id="angle" type="range" min="0" max="360" value="120"><span id="deg"></span></div>
<div class="tools"><button class="outline" id="gradientPNG" data-ico="download">${e(`保存图片`,`Save PNG`)}</button><button class="dark" id="gradientCSS" data-ico="copy">${e(`复制 CSS`,`Copy CSS`)}</button></div>
</section>
<section id="preview">
<div class="between">
<button id="overviewBtn" aria-label="${e(`查看全部场景`,`All layouts`)}" data-ico="grid"><span id="sceneName"></span><svg viewBox="0 0 24 24"><path d="m5 9 7 7 7-7"/></svg></button>
<div class="flex sceneSteps"><button id="prevScene" data-ico="left" aria-label="${e(`上一场景`,`Previous layout`)}"></button><span id="sceneN"></span><button id="nextScene" data-ico="right" aria-label="${e(`下一场景`,`Next layout`)}"></button><button id="openFull" aria-label="${e(`放大`,`Zoom`)}" data-ico="expand"></button></div>
</div>
<button id="big"><canvas id="example"></canvas></button>
<div class="flex" id="sceneActions"><button data-ico="tune" id="assign">${e(`分配颜色`,`Roles`)}</button><button id="editWords" data-ico="pen">${e(`改文案`,`Edit text`)}</button><button id="saveScene" data-ico="download">${e(`存图片`,`Save PNG`)}</button></div>
</section>
<footer>
<div class="split"><button id="shuffle" data-ico="shuffle"><b>${e(`换一组`,`Shuffle`)}</b></button><button id="rule" aria-label="${e(`配色规则`,`Harmony`)}" data-ico="down"></button></div>
<button id="save" data-ico="heart"><span>${e(`收藏`,`Save`)}</span></button><button id="export" data-ico="export">${e(`导出`,`Export`)}</button>
</footer>
</main>
<dialog id="detail" aria-labelledby="detailName">
<div class="between"><button data-ico="close" class="icon" id="bigClose" aria-label="${e(`关闭大图`,`Close preview`)}"></button><h3 id="detailName"></h3><button class="icon" id="bigSave" data-ico="download" aria-label="${e(`保存图片`,`Save PNG`)}"></button></div>
<div id="detailView"><canvas id="detailCanvas"></canvas></div>
<div class="between"><button data-ico="left" id="bigPrev">${e(`上一张`,`Previous`)}</button><button id="magnify">${e(`放大`,`Zoom`)}</button><button id="bigNext">${e(`下一张`,`Next`)}<svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg></button></div>
</dialog>
<div id="veil" hidden><aside role="dialog" aria-modal="true" aria-labelledby="heading"><div class="sheetHead"><h2 id="heading"></h2><button id="close" class="icon" data-ico="close" aria-label="${e(`关闭`,`Close`)}"></button></div><div id="body"></div></aside></div>
<div id="toast" role="status"></div>
`,W=String.raw`@media (min-width: 650px) {
  body {
    display: grid;
    place-items: center;
    min-height: 100vh;
  }
  main {
    height: min(95vh, 915px);
    width: 455px;
    border-radius: 26px;
    box-shadow: 0 23px 80px #10133618;
  }
  #veil {
    align-items: center;
  }
  aside {
    max-width: 455px;
    border-radius: 24px;
  }
}
@media (max-height: 730px), (max-width: 350px) {
  :root {
    --gap: 10px;
    --btn: 45px;
    --edge: 12px;
  }
  main {
    padding-bottom: max(10px, env(safe-area-inset-bottom));
  }
  header {
    height: 50px;
  }
  h1 {
    font-size: 18px;
    gap: 6px;
  }
  h1 svg {
    width: 26px;
    height: 26px;
  }
  #library {
    margin-left: 6px;
    font-size: 13px;
  }
  #strip {
    height: clamp(88px, 17vh, 124px);
    border-radius: 14px;
  }
  .lock {
    height: 36px;
    padding: 0 0 5px;
  }
  #codes {
    padding-bottom: 4px;
  }
  #codes button {
    height: 30px;
  }
  nav {
    height: 43px;
    gap: 2px;
    padding: 3px;
  }
  nav button {
    font-size: 13px;
    gap: 4px;
  }
  nav button svg {
    width: 16px;
  }
  section {
    padding: 12px 0;
  }
  #hex {
    font-size: 20px;
  }
  #dot {
    width: 23px;
    height: 23px;
  }
  .field {
    padding-inline: 6px;
    font-size: 13px;
  }
  .field input {
    font-size: 14px;
  }
  #mode {
    font-size: 13px;
    padding-left: 6px;
  }
  #components label svg {
    right: 5px;
  }
  #components {
    gap: 5px;
  }
  #rail {
    height: 26px;
  }
  #hue {
    height: 15px;
  }
  #knob,
  #hueKnob {
    width: 23px;
    height: 23px;
  }
  footer {
    gap: 6px;
    padding-top: 10px;
  }
  footer > button,
  .split > button:first-child {
    font-size: 14px;
    gap: 4px;
  }
  .split > button:last-child {
    width: 36px;
  }
  .hint {
    font-size: 12px;
  }
  #pair b {
    font-size: 11px;
  }
  #pair button {
    height: 40px;
    font-size: 12px;
    gap: 4px;
  }
  #ratio {
    font-size: 20px;
  }
  #rating {
    font-size: 12px;
  }
  #sample {
    gap: 1px;
  }
  #sample small {
    font-size: 12px;
  }
  .soft,
  .dark,
  .outline {
    min-height: 39px;
    font-size: 14px;
  }
  #photoPanel .choices button {
    height: 32px;
  }
}
@media (max-width: 310px) {
  :root {
    --edge: 8px;
    --gap: 7px;
  }
  h1 {
    font-size: 15px;
  }
  h1 svg {
    width: 20px;
    height: 20px;
  }
  header .icon {
    width: 28px;
  }
  #library {
    font-size: 0;
    gap: 0;
  }
  #codes button {
    font-size: 3vw;
  }
  #codes[data-dense='true'] button {
    font-size: 2.4vw;
  }
  nav button svg,
  .split svg:first-child,
  footer > button svg,
  #import svg,
  #dot {
    display: none;
  }
  .split > button:last-child svg {
    display: block;
  }
  .split > button:last-child {
    width: 25px;
  }
  nav button,
  footer > button,
  .split > button:first-child {
    font-size: 12px;
  }
  #hex {
    font-size: 16px;
  }
  #copy {
    width: 27px;
  }
  #import {
    font-size: 12px;
    padding-inline: 5px;
  }
  #components .field {
    font-size: 0;
    padding: 3px;
  }
  #components input {
    text-align: center;
  }
  #components {
    grid-template-columns: 56px repeat(3, 1fr);
  }
  #pair {
    grid-template-columns: 1fr 28px 1fr;
  }
  #pair b {
    display: none;
  }
  .tools button,
  #contrast .soft {
    font-size: 12px;
    padding-inline: 4px;
  }
  #rating {
    font-size: 10px;
  }
  #ratio {
    font-size: 16px;
  }
  #droparea small {
    text-align: center;
    white-space: normal;
  }
}

#manage {
  width: 33px;
  height: 36px;
  background: var(--soft);
  border-radius: 10px;
}
#manage svg {
  width: 19px;
}
#editList {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
#editList > div {
  display: flex;
  align-items: center;
  gap: 6px;
}
#editList i {
  width: 40px;
  height: 40px;
  flex: none;
  border-radius: 10px;
  box-shadow: 0 0 0 1px #0001;
}
#editList span {
  font: 600 15px var(--mono);
  margin-right: auto;
}
#editList button {
  background: var(--soft);
  height: 40px;
  width: 40px;
}
#editList svg {
  width: 17px;
}
#editList .up {
  transform: rotate(180deg);
}
#addColor {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 14px;
  cursor: pointer;
}
#addColor input {
  width: 44px;
  height: 44px;
  cursor: pointer;
  padding: 0;
}
#blend .choices button[aria-pressed='true'] {
  outline: none;
}
#blend .choices button:not([aria-pressed='true']) {
  opacity: 0.4;
}
#blend .choices button {
  height: 36px;
}
#blend .choices {
  gap: 5px;
}
#pair button {
  background: #f5f5f8;
}
#pair #fg {
  border: 1px solid var(--border);
}
#splitHead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
#splitHead button {
  font-size: 14px;
  font-weight: 520;
  gap: 5px;
}
#splitHead button svg {
  width: 16px;
  height: 16px;
}
#sample strong {
  max-width: 100%;
  overflow-wrap: anywhere;
}
#hintGrade {
  display: flex;
  gap: 4px;
  flex-direction: column;
  justify-content: center;
}
#reverse {
  min-height: 34px;
}
#sample small {
  font-weight: 400;
}
#previewText {
  width: 100%;
  background: transparent;
  color: inherit;
  text-align: center;
  max-width: 100%;
  font-size: 16px;
  line-height: 1.6;
}
#previewText::placeholder {
  color: inherit;
  opacity: 1;
}
#stops button {
  flex: 1;
}
#output {
  min-height: 188px !important;
}
#bw button {
  flex: 1;
}
#bw i {
  width: 19px;
  height: 19px;
  border-radius: 50%;
  box-shadow: 0 0 0 1px #0002;
}
button:focus-visible {
  outline-offset: -2px;
}
#codes[data-dense='true'] button {
  letter-spacing: -0.04em;
}
#codes[data-count='8'] button {
  font-size: clamp(8px, 2.38vw, 12px);
}
#codes[data-count='7'] button {
  font-size: clamp(9px, 2.67vw, 12px);
}
@media (max-height: 650px) {
  #blend {
    gap: 7px;
  }
  #blendView {
    min-height: 56px;
  }
  #angle {
    height: 21px;
  }
  #blend .choices button {
    height: 30px;
  }
  #reverse {
    min-height: 26px;
  }
  #splitHead button {
    font-size: 13px;
  }
  #sample {
    padding: 5px;
  }
  #previewText {
    font-size: 13px;
  }
  #hintGrade .hint {
    font-size: 11px;
  }
  #contrast .soft {
    min-height: 34px;
  }
}
@media (max-width: 345px) {
  .valueRow {
    gap: 6px;
  }
  #import {
    padding: 0 8px;
  }
  #import svg {
    display: none;
  }
  #manage {
    width: 30px;
  }
}
@media (max-width: 310px) {
  #import {
    padding: 0 5px;
  }
  #manage {
    width: 25px;
  }
  .valueRow {
    gap: 3px;
  }
  #sample small {
    font-size: 12px;
  }
  #editList span {
    font-size: 11px;
  }
  #editList button {
    width: 26px;
  }
  #editList i {
    width: 27px;
  }
  #editList > div {
    gap: 3px;
  }
  #codes button {
    overflow: hidden;
  }
}`,G=e=>String.raw`
:root {
  font:
    15px/1.4 -apple-system,
    BlinkMacSystemFont,
    'PingFang SC',
    'Microsoft YaHei',
    sans-serif;
  color: #1a1b22;
  background: #e8eaf0;
  --ink: #1a1b22;
  --muted: #656876;
  --border: #e4e5eb;
  --soft: #f3f4f7;
  --mono: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace;
  --gap: clamp(10px, 1.85vh, 19px);
  --btn: clamp(46px, 6.5vh, 58px);
  --edge: clamp(14px, 4.4vw, 23px);
  -webkit-tap-highlight-color: transparent;
}
* {
  box-sizing: border-box;
}
body,
h1,
h2,
h3,
p {
  margin: 0;
}
button,
input,
textarea,
select {
  font: inherit;
  border: 0;
  color: inherit;
  background: none;
  min-width: 0;
  padding: 0;
}
button,
select,
summary {
  cursor: pointer;
  touch-action: manipulation;
}
button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-weight: 550;
  border-radius: 12px;
  white-space: nowrap;
  line-height: 1.2;
}
button:active:not(:disabled) {
  transform: scale(0.975);
}
button:disabled {
  opacity: 0.34;
  cursor: default;
}
button:focus-visible,
select:focus-visible,
input:focus-visible,
textarea:focus-visible,
[tabindex]:focus-visible {
  outline: 3px solid #9684ff;
  outline-offset: 2px;
}
svg {
  flex: none;
  display: block;
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
[hidden] {
  display: none !important;
}
.flex,
.between,
header,
nav,
footer,
.field,
.sheetHead {
  display: flex;
  align-items: center;
  min-width: 0;
}
.flex {
  gap: 8px;
}
.between,
.sheetHead,
header {
  justify-content: space-between;
  gap: 8px;
}
.soft,
.dark,
.outline {
  padding: 0 14px;
  min-height: 44px;
}
.soft {
  background: var(--soft);
}
.outline {
  border: 1px solid var(--border);
}
.dark {
  background: var(--ink);
  color: white;
}
.icon {
  width: 40px;
  height: 42px;
  flex: none;
}
small,
.muted {
  color: var(--muted);
  font-size: 13px;
}
main {
  margin: auto;
  padding: env(safe-area-inset-top) var(--edge) max(15px, env(safe-area-inset-bottom));
  background: #fff;
  display: flex;
  flex-direction: column;
  width: min(100%, 540px);
  height: 100vh;
  height: 100dvh;
  min-height: 510px;
}
header {
  flex: none;
  height: clamp(57px, 8.2vh, 79px);
}
h1 {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 21px;
  letter-spacing: 0.015em;
  font-weight: 680;
  white-space: nowrap;
}
h1 svg {
  width: 31px;
  height: 31px;
  stroke: none;
}
header .flex {
  gap: 1px;
}
#library {
  margin-left: 12px;
  font-size: 14px;
}
header .icon svg {
  width: 22px;
  height: 22px;
}
#strip,
#codes {
  display: grid;
  grid-template-columns: repeat(var(--n), minmax(0, 1fr));
  flex: none;
}
#strip {
  height: clamp(112px, 19.7vh, 198px);
  border-radius: 18px;
  overflow: hidden;
  position: relative;
  isolation: isolate;
}
#strip:after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  border: 1px solid #1923360d;
  pointer-events: none;
}
.swatch {
  position: relative;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.paint {
  flex: 1;
  width: 100%;
  border-radius: 0;
  display: grid;
  place-items: center;
  position: relative;
}
.paint[aria-pressed='true']:after {
  content: '';
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 3px solid currentColor;
  box-shadow:
    0 1px 5px #0004,
    0 0 0 1px #0002,
    inset 0 0 0 1px #0001;
}
.paint:focus-visible,
.lock:focus-visible {
  outline-offset: -3px;
}
.lock {
  width: 100%;
  height: 44px;
  padding-bottom: 6px;
  opacity: 0.76;
}
.lock[aria-pressed='true'] {
  opacity: 1;
}
.lock svg {
  width: 18px;
  height: 18px;
}
.lock[aria-pressed='true'] svg rect {
  fill: currentColor;
}
#codes {
  padding-bottom: clamp(4px, 1.1vh, 12px);
}
#codes button {
  height: clamp(34px, 4.6vh, 45px);
  font: 500 min(3.22vw, 14px) var(--mono);
  letter-spacing: -0.03em;
  color: #494d59;
}
#codes button[aria-current='true'] {
  color: var(--ink);
  font-weight: 700;
}
#codes[data-dense='true'] button {
  font-size: clamp(9px, calc(78vw / var(--n) / 4.2), 12px);
  letter-spacing: -0.06em;
}
nav {
  flex: none;
  gap: 3px;
  padding: 4px;
  border-radius: 14px;
  background: var(--soft);
  height: clamp(46px, 6vh, 54px);
}
nav button {
  height: 100%;
  flex: 1;
  border-radius: 10px;
  color: #616573;
  font-size: 14px;
  font-weight: 550;
  gap: 6px;
}
nav button svg {
  width: 18px;
  height: 18px;
}
nav button[aria-pressed='true'] {
  background: white;
  color: var(--ink);
  box-shadow:
    0 1px 5px #191c2b18,
    0 0 0 1px #00000006;
  font-weight: 650;
}
section {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: var(--gap);
  padding-block: clamp(14px, 2.35vh, 24px);
  justify-content: space-between;
}
.valueRow {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
}
#dot {
  width: 27px;
  height: 27px;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1px #0001;
  flex: none;
}
#hex {
  font: 650 23px var(--mono);
  width: 7.25ch;
  letter-spacing: -0.035em;
}
#hex[aria-invalid='true'] {
  color: #aa251a;
}
#copy {
  width: 36px;
  height: 37px;
  margin-left: -5px;
}
#copy svg {
  width: 19px;
  height: 19px;
}
#import {
  margin-left: auto;
  font-size: 14px;
  padding-inline: 10px;
  min-height: 36px;
  gap: 5px;
  border-radius: 10px;
}
#import svg {
  width: 17px;
  height: 17px;
}
#sv {
  flex: 1;
  min-height: 74px;
  border-radius: 15px;
  background: linear-gradient(transparent, #000), linear-gradient(90deg, white, transparent), var(--hue);
  touch-action: none;
  position: relative;
  cursor: crosshair;
  box-shadow: inset 0 0 0 1px #1014270f;
}
#knob,
#hueKnob {
  pointer-events: none;
  position: absolute;
  width: 27px;
  height: 27px;
  border: 3px solid white;
  border-radius: 50%;
  box-shadow:
    0 1px 5px #0005,
    0 0 0 1px #0002,
    inset 0 0 0 1px #0002;
  transform: translate(-50%, -50%);
}
#rail {
  height: 34px;
  position: relative;
  cursor: pointer;
  display: flex;
  align-items: center;
  touch-action: none;
  flex: none;
}
#hue {
  height: 18px;
  width: 100%;
  border-radius: 20px;
  position: relative;
  background: linear-gradient(90deg, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00);
}
#hueKnob {
  top: 50%;
}
#components {
  display: grid;
  grid-template-columns: 0.97fr repeat(3, 1fr);
  gap: 7px;
}
#mode,
.field,
.box {
  background: var(--soft);
  border-radius: 11px;
  min-height: clamp(42px, 5.5vh, 50px);
  font-size: 14px;
}
#mode {
  appearance: none;
  -webkit-appearance: none;
  width: 100%;
  padding: 0 8px;
  font-weight: 650;
  cursor: pointer;
}
#components label:first-child {
  position: relative;
}
#components label svg {
  width: 15px;
  height: 15px;
  right: 9px;
  top: 50%;
  transform: translateY(-50%);
  position: absolute;
  pointer-events: none;
}
.field {
  background: #fff;
  border: 1px solid var(--border);
  padding: 0 10px;
  gap: 3px;
  color: #727580;
  font: 500 14px var(--mono);
}
.field input {
  color: var(--ink);
  flex: 1;
  text-align: right;
  width: 3.4ch;
  font: 600 16px var(--mono);
  height: 100%;
}
.field:focus-within {
  box-shadow: 0 0 0 2px var(--ink);
}
.field input:focus {
  outline: none;
}
footer {
  gap: 9px;
  border-top: 1px solid #ededf1;
  padding-top: clamp(11px, 1.85vh, 21px);
  flex: none;
}
footer > button,
.split {
  height: var(--btn);
}
.split {
  flex: 1.8;
  display: flex;
  background: var(--ink);
  color: #fff;
  align-items: center;
  border-radius: 15px;
  min-width: 0;
}
.split > button:first-child {
  flex: 1;
  font-size: 16px;
  gap: 8px;
  height: 100%;
}
.split > button:last-child {
  width: 42px;
  height: 100%;
  position: relative;
}
.split > button:last-child:before {
  content: '';
  width: 1px;
  height: 45%;
  background: #fff4;
  position: absolute;
  left: 0;
}
.split b {
  font-weight: 600;
}
footer > button {
  flex: 1;
  background: var(--soft);
  font-size: 15px;
  border-radius: 15px;
  gap: 6px;
}
#save[aria-pressed='true'] svg {
  fill: #ed4761;
  stroke: #ed4761;
}
#rule svg {
  width: 17px;
}
h2 {
  font-size: 19px;
  font-weight: 650;
}
h3 {
  font-size: 15px;
  line-height: 1.3;
}
#veil {
  position: fixed;
  z-index: 6;
  inset: 0;
  background: #14182357;
  display: flex;
  align-items: flex-end;
  justify-content: center;
}
aside {
  max-height: 92%;
  overflow: auto;
  border-radius: 24px 24px 0 0;
  padding: 0 var(--edge) max(20px, env(safe-area-inset-bottom));
  background: #fff;
  width: min(100%, 540px);
  overscroll-behavior: contain;
}
.sheetHead {
  height: 64px;
  position: sticky;
  top: 0;
  background: #fff;
  z-index: 1;
}
#close {
  border-radius: 50%;
  background: var(--soft);
  width: 34px;
  height: 34px;
}
#close svg {
  width: 18px;
  height: 18px;
}
#body {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
#body .dark {
  min-height: 49px;
  border-radius: 14px;
  font-size: 16px;
}
#body textarea,
#body input[type='text'] {
  display: block;
  background: var(--soft);
  border-radius: 12px;
  resize: vertical;
  font-size: 16px;
  width: 100%;
  padding: 12px;
}
#body textarea {
  font: 14px/1.65 var(--mono);
  min-height: 86px;
}
#body textarea[readonly] {
  font-size: 13px;
}
#toast {
  position: fixed;
  z-index: 10;
  top: max(14px, env(safe-area-inset-top));
  left: 50%;
  transform: translateX(-50%);
  max-width: 95%;
  width: max-content;
  background: #1a1b22f7;
  color: #fff;
  text-align: center;
  font-size: 14px;
  padding: 10px 19px;
  border-radius: 22px;
  pointer-events: none;
}
#toast:empty,
.error:empty {
  display: none;
}
.error {
  font-size: 14px;
  color: #b02338;
}
.bar {
  display: flex;
  border-radius: 9px;
  overflow: hidden;
  height: 49px;
  flex: auto;
  box-shadow: 0 0 0 1px #0001;
}
.bar i {
  flex: 1;
  min-width: 0;
}
.choices {
  display: flex;
  gap: 8px;
  align-items: center;
}
.choices button {
  flex: 1;
  border-radius: 10px;
  height: 42px;
  min-width: 0;
  box-shadow: inset 0 0 0 1px #0001;
}
.choices button[aria-pressed='true'] {
  outline: 2px solid var(--ink);
  outline-offset: 2px;
}
.choices svg {
  width: 17px;
  height: 17px;
}
.ruleItem {
  display: grid;
  grid-template-columns: 90px 1fr 20px;
  gap: 12px;
  text-align: left;
}
.ruleItem .bar {
  height: 37px;
}
.ruleItem span {
  justify-self: start;
}
#ruleText,
.hint {
  font-size: 13px;
  color: var(--muted);
}
#formats {
  display: flex;
  gap: 5px;
  background: var(--soft);
  padding: 4px;
  border-radius: 11px;
}
#formats button {
  height: 36px;
  flex: 1;
  border-radius: 8px;
  font-size: 14px;
}
#formats [aria-pressed='true'] {
  background: white;
  box-shadow: 0 1px 3px #1a1c2826;
}
.entry {
  display: flex;
  align-items: center;
  gap: 7px;
}
.entry button:first-child {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  text-align: left;
  white-space: normal;
  overflow-wrap: anywhere;
}
.entry .bar {
  height: 43px;
}
.entry button:last-child {
  width: 42px;
  height: 42px;
}
.manual {
  width: 100%;
  max-width: 100%;
  font: 14px var(--mono);
}
#blendView,
#sample {
  flex: 1;
  border-radius: 16px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 60px;
  box-shadow: inset 0 0 0 1px #0001;
}
#blend .between input {
  flex: 1;
  min-width: 70px;
  margin: 0 12px;
  accent-color: var(--ink);
}
#deg {
  font: 600 14px var(--mono);
  min-width: 44px;
  text-align: right;
}
.tools {
  display: flex;
  gap: 9px;
}
.tools button {
  flex: 1;
}
#sample {
  gap: 6px;
  padding: 9px;
}
#sample strong {
  font-size: clamp(20px, 3.6vh, 36px);
  font-weight: 680;
}
#sample small {
  color: inherit;
  font-size: 15px;
}
#ratio {
  font: bold 24px var(--mono);
  letter-spacing: -0.06em;
}
#rating {
  font-weight: 600;
  font-size: 14px;
}
#pair {
  display: grid;
  grid-template-columns: 1fr 40px 1fr;
  align-items: center;
  gap: 6px;
}
#pair button {
  height: 46px;
  background: var(--soft);
  gap: 7px;
  font-size: 14px;
}
#pair #flip {
  background: none;
}
#pair i {
  border-radius: 7px;
  width: 23px;
  height: 23px;
  box-shadow: 0 0 0 1px #0001;
}
#pair b {
  font: 550 13px var(--mono);
}
#contrast .soft {
  font-size: 14px;
}
#droparea {
  flex: 1;
  min-height: 90px;
  border: 1.5px dashed #c5c6d1;
  background: #f8f8fa;
  border-radius: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  flex-direction: column;
  cursor: pointer;
}
#droparea > svg {
  width: 48px;
  height: 48px;
  stroke-width: 1.3;
}
#droparea b {
  font-size: 17px;
}
#droparea small {
  font-weight: 400;
}
#photoWrap {
  flex: 1;
  position: relative;
  min-height: 65px;
  background: var(--soft);
  border-radius: 13px;
  display: grid;
  place-items: center;
  touch-action: none;
  cursor: crosshair;
}
#photo {
  max-width: 100%;
  max-height: 100%;
  position: absolute;
  display: block;
  margin: auto;
  inset: 0;
  user-select: none;
  pointer-events: none;
}
#aim {
  position: absolute;
  width: 23px;
  height: 23px;
  transform: translate(-50%, -50%);
  box-shadow:
    0 0 0 2px white,
    0 0 0 3px #0005;
  border-radius: 50%;
  pointer-events: none;
}
#zoom {
  border: 3px solid white;
  width: 96px;
  height: 96px;
  border-radius: 50%;
  position: absolute;
  box-shadow: 0 4px 20px #0003;
  pointer-events: none;
  z-index: 2;
}
#pixel {
  font: 600 16px var(--mono);
}
#pixel i {
  width: 22px;
  height: 22px;
  box-shadow: inset 0 0 0 1px #0001;
  border-radius: 6px;
}
#replace {
  font-size: 14px;
}
#file {
  display: none;
}
#photoPanel .choices button {
  height: 36px;
}
${W}
nav button {
  font-size: 14px;
  gap: 4px;
}
nav button[data-panel='contrast'] {
  flex: 1.2;
}
nav button svg {
  width: 17px;
  height: 17px;
}
@media (max-width: 375px) {
  nav button {
    font-size: 13px;
    gap: 3px;
  }
  nav button svg {
    width: 15px;
    height: 15px;
  }
}
@media (max-width: 335px) {
  nav button svg {
    display: none;
  }
}
.inPreview #strip {
  height: clamp(74px, 11.6vh, 119px);
  border-radius: 14px;
}
.inPreview .lock {
  height: 36px;
  padding-bottom: 6px;
}
.inPreview .paint[aria-pressed='true']:after {
  content: '${e(`主色`,`Main`)}';
  font-size: 13px;
  font-weight: 620;
  width: auto;
  height: auto;
  border: none;
  box-shadow: none;
}
.inPreview #codes {
  padding-bottom: 4px;
}
.inPreview #codes button {
  height: 36px;
}
#preview {
  gap: 12px;
  padding: 12px 0 16px;
}
#preview .between {
  gap: 4px;
  flex: none;
  height: 38px;
}
#overviewBtn {
  height: 100%;
  font-size: 16px;
  gap: 8px;
}
#overviewBtn svg {
  width: 17px;
  height: 17px;
}
#overviewBtn svg:first-child {
  width: 18px;
  height: 18px;
}
#sceneN {
  min-width: 46px;
  text-align: center;
  font: 500 13px var(--mono);
  color: var(--muted);
}
.sceneSteps {
  gap: 1px;
}
.sceneSteps button {
  border-radius: 50%;
  height: 36px;
  width: 36px;
}
.sceneSteps svg {
  width: 18px;
  height: 18px;
}
#big {
  flex: 1;
  min-height: 0;
  position: relative;
  display: block;
  width: 100%;
  background: #f2f3f6;
  overflow: hidden;
  border-radius: 14px;
  box-shadow: 0 0 0 1px #0001;
}
#big:active {
  transform: none;
}
#openFull {
  background: var(--soft);
  border-radius: 10px;
  margin-left: 8px;
}
#overviewBtn {
  gap: 6px;
}
#example,
.proof canvas,
#overview canvas {
  width: auto;
  height: auto;
  max-height: 100%;
  max-width: 100%;
  display: block;
  margin: auto;
  box-shadow: 0 2px 8px #15121e0c;
}
#big > span {
  display: grid;
  place-items: center;
  position: absolute;
  right: 8px;
  bottom: 8px;
  width: 32px;
  height: 32px;
  border-radius: 9px;
  background: #ffffffe8;
  box-shadow: 0 1px 5px #0002;
}
#big > span svg {
  width: 16px;
  height: 16px;
}
#sceneActions {
  gap: 8px;
}
#sceneActions button {
  background: white;
  border: 1px solid var(--border);
  height: 42px;
  font-size: 14px;
  font-weight: 550;
  gap: 5px;
  flex: 1;
}
#sceneActions button svg {
  width: 17px;
  height: 17px;
}
#sceneActions #editWords {
  flex: 0.95;
}
#overview {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px 12px;
}
#overview button {
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
}
#overview button > div {
  height: clamp(123px, 19vh, 189px);
  display: flex;
  align-items: center;
  border-radius: 10px;
  overflow: hidden;
  background: #f3f4f8;
  border: 1px solid #0001;
}
#overview span {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 20px;
  font-size: 14px;
}
#overview svg {
  width: 16px;
}
#detail {
  position: fixed;
  width: 100vw;
  max-width: none;
  height: 100vh;
  height: 100dvh;
  max-height: none;
  margin: 0;
  background: #efeff3;
  inset: 0;
  border: 0;
  padding: env(safe-area-inset-top) 0 env(safe-area-inset-bottom);
  color: var(--ink);
}
#detail[open] {
  display: flex;
  flex-direction: column;
}
#detail > .between {
  height: 60px;
  flex: none;
  background: white;
  padding: 0 14px;
}
#detail > .between button {
  min-height: 42px;
  font-size: 15px;
}
#detail .icon {
  background: var(--soft);
  border-radius: 50%;
}
#detailView {
  flex: 1;
  min-height: 0;
  display: grid;
  place-items: center;
  position: relative;
  overflow: auto;
}
#detailCanvas {
  max-width: 100%;
  max-height: 100%;
  position: absolute;
  display: block;
  cursor: zoom-in;
  box-shadow: 0 4px 20px #0001;
}
#detailView.panned {
  display: block;
}
#detailView.panned canvas {
  width: max(190%, 900px);
  height: auto;
  max-width: none;
  max-height: none;
  position: static;
  cursor: zoom-out;
}
.proof {
  height: clamp(120px, 32vh, 360px);
  display: flex;
  align-items: center;
  background: var(--soft);
  border-radius: 12px;
  overflow: hidden;
}
#assignments {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 7px;
}
#assignments button {
  height: 41px;
  font-size: 14px;
  border: 1px solid var(--border);
}
#assignments i {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1px #0001;
}
#assignments button[aria-pressed='true'] {
  border: 2px solid var(--ink);
}
#pigments {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(37px, 1fr));
  gap: 6px;
}
#pigments button {
  box-shadow: inset 0 0 0 1px #0002;
  height: 41px;
  border-radius: 10px;
}
#autoRoles {
  font-size: 14px;
  min-height: 36px;
}
#headline,
#tagline {
  margin-top: 5px;
}
@media (max-height: 690px) {
  .inPreview #strip {
    height: 73px;
  }
  .inPreview #codes button {
    height: 30px;
  }
  .inPreview .lock {
    height: 32px;
    padding-bottom: 3px;
  }
  #preview {
    gap: 6px;
    padding-block: 6px 10px;
  }
  #preview .between {
    height: 34px;
  }
  #sceneActions button {
    height: 37px;
    font-size: 13px;
  }
  .proof {
    height: clamp(100px, 26vh, 180px);
  }
}
@media (max-width: 340px) {
  #sceneActions {
    gap: 4px;
  }
  #sceneActions button {
    font-size: 12px;
    gap: 3px;
  }
  #sceneActions button svg {
    width: 15px;
  }
  #overviewBtn {
    font-size: 14px;
  }
}
@media (max-width: 285px) {
  #sceneActions button svg,
  #overviewBtn svg:first-child {
    display: none;
  }
  #overviewBtn {
    gap: 4px;
  }
  #sceneN {
    font-size: 11px;
    min-width: 36px;
  }
  .sceneSteps button {
    width: 28px;
  }
  #sceneActions button {
    font-size: 11px;
  }
}

html:lang(en) nav button svg,
html:lang(en) #sceneActions button svg {
  display: none;
}
html:lang(en) #assignments button {
  font-size: 12px;
  gap: 4px;
}
html:lang(en) .entry button:last-child {
  min-width: 57px;
}
html:lang(en) #overviewBtn {
  font-size: 15px;
}
html:lang(en) .split > button:first-child {
  font-size: 14px;
}
@media (max-width: 375px) {
  html:lang(en) footer > button svg,
  html:lang(en) #shuffle svg,
  html:lang(en) #overviewBtn svg:first-child {
    display: none;
  }
  html:lang(en) nav button {
    font-size: 12px;
  }
  html:lang(en) #sceneActions button {
    font-size: 13px;
  }
}
@media (max-width: 310px) {
  html:lang(en) nav button,
  html:lang(en) #sceneActions button,
  html:lang(en) footer button,
  html:lang(en) .split > button:first-child {
    font-size: 10px;
  }
  html:lang(en) #library svg,
  html:lang(en) #overviewBtn svg,
  #sceneN {
    display: none;
  }
  html:lang(en) #overviewBtn {
    font-size: 12px;
  }
  html:lang(en) header h1 {
    font-size: 15px;
  }
  html:lang(en) #library {
    font-size: 11px;
  }
  html:lang(en) .inPreview .paint[aria-pressed='true']:after {
    font-size: 10px;
  }
}
@media (max-height: 509px) {
  main {
    min-height: 395px;
    padding-bottom: 5px;
  }
  header {
    height: 36px;
  }
  .inPreview #strip {
    height: 53px;
  }
  .inPreview #codes button {
    height: 21px;
  }
  .inPreview .lock {
    height: 23px;
  }
  .inPreview #codes {
    padding-bottom: 1px;
  }
  nav {
    height: 32px;
    padding: 1px;
  }
  #preview {
    gap: 3px;
    padding-block: 4px;
  }
  #preview .between,
  #sceneActions button {
    height: 28px;
  }
  footer {
    padding-top: 4px;
  }
  footer > button,
  .split {
    height: 35px;
  }
}

#droparea small {
  white-space: normal;
  max-width: 90%;
  line-height: 1.5;
}
@media (max-width: 310px) {
  html:lang(en) nav {
    padding: 1px;
    gap: 0;
  }
  html:lang(en) nav button {
    font-size: 9px;
  }
  html:lang(en) nav button:nth-child(3),
  html:lang(en) nav button:last-child {
    flex-grow: 1.35;
  }
}
`,K=e=>String.raw`
const $ = (id) => document.getElementById(id)
const icons = {
  layout: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M10 9v12"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  expand: '<path d="M9 4H4v5M15 4h5v5M4 15v5h5m6 0h5v-5"/>',
  pen: '<path d="M4 16 16 4q2-2 4 0t0 4L8 20l-5 1zM14 6l4 4"/>',
  more: '<circle cx="4.5" cy="12" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="19.5" cy="12" r="1" fill="currentColor"/>',
  undo: '<path d="M8 4 3 9l5 5M3 9h11a6 6 0 0 1 0 12h-3"/>',
  redo: '<path d="m16 4 5 5-5 5m5-5H10a6 6 0 0 0 0 12h3"/>',
  folder: '<path d="M3 6q0-2 2-2h5l2 3h7q2 0 2 2v9q0 2-2 2H5q-2 0-2-2zM3 10h18"/>',
  tune: '<path d="M3 7h9m6 0h3M3 17h3m6 0h9"/><circle cx="15" cy="7" r="3"/><circle cx="9" cy="17" r="3"/>',
  photo:
    '<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="9" cy="9" r="1.6"/><path d="m3 17 4-3 3 2 5-5 6 6"/>',
  contrast:
    '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 1 0 0 18z" fill="currentColor" stroke="none"/>',
  blend:
    '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M6 5v14m3-14v14m4-14v14m4-14v14" stroke-dasharray="1 3"/><path d="M6 5v14m3-14v14" stroke-width="2.5"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="3"/><path d="M4 16q-1 0-1-2V6q0-3 3-3h8q2 0 2 1"/>',
  enter: '<path d="M14 3h5q2 0 2 2v14q0 2-2 2h-5M3 12h12m-5-5 5 5-5 5"/>',
  heart: '<path d="M12 21 4 13C-2 6 6-1 12 6c6-7 14 0 8 7z"/>',
  shuffle: '<path d="M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2q3 0 5-3M14 9q2-3 4-3h3l-3-3M21 6l-3 3"/>',
  down: '<path d="m5 9 7 7 7-7"/>',
  close: '<path d="M5 5l14 14M19 5 5 19"/>',
  export: '<path d="M12 15V3M7 8l5-5 5 5M4 12v7q0 2 2 2h12q2 0 2-2v-7"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4"/>',
  check: '<path d="m4 12 5 5L20 6" stroke-width="2.4"/>',
  swap: '<path d="M3 8h18l-5-5M21 16H3l5 5"/>',
  del: '<path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  unlock: '<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4.5 4.5 0 0 1 9 0"/>',
}
const icon = (k) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + icons[k] + '</svg>'
document
  .querySelectorAll('[data-ico]')
  .forEach((e) => e.insertAdjacentHTML('afterbegin', icon(e.dataset.ico)))
const clamp = (v, min = 0, max = 1) => Math.max(min, Math.min(max, v))
const rgb = (s) =>
  s
    .slice(1)
    .match(/../g)
    .map((x) => parseInt(x, 16))
const hex = (a) =>
  '#' +
  Array.from(a, (x) =>
    Math.round(clamp(x, 0, 255))
      .toString(16)
      .padStart(2, '0'),
  )
    .join('')
    .toUpperCase()
const valid = (c) => typeof c === 'string' && /^#[A-Fa-f0-9]{6}$/.test(c)
function parseHex(s) {
  const v = s.trim().replace(/^#/, '').toUpperCase()
  if (/^[A-F0-9]{3}$/.test(v)) return '#' + [...v].map((x) => x + x).join('')
  return /^[A-F0-9]{6}$/.test(v) ? '#' + v : null
}
function hsv(c, prior = 0) {
  const [r, g, b] = rgb(c).map((n) => n / 255),
    v = Math.max(r, g, b),
    d = v - Math.min(r, g, b)
  const h = d
    ? ((v === r ? (g - b) / d : v === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360
    : prior
  return [h, v ? d / v : 0, v]
}
function fromHSV(h, s, v) {
  const t = (((h % 360) + 360) % 360) / 60
  return hex([5, 3, 1].map((n) => 255 * (v - v * s * clamp(Math.min((n + t) % 6, 4 - ((n + t) % 6))))))
}
function hsl(c, prior = 0) {
  const [h, s, v] = hsv(c, prior),
    l = v * (1 - s / 2)
  return [h, l > 0 && l < 1 ? (v - l) / Math.min(l, 1 - l) : 0, l]
}
function fromHSL(h, s, l) {
  const v = l + s * Math.min(l, 1 - l)
  return fromHSV(h, v ? 2 * (1 - l / v) : 0, v)
}
const linear = (x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)
function lum(c) {
  const [r, g, b] = rgb(c).map((x) => linear(x / 255))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ink = (c) => (lum(c) > 0.179 ? '#000000' : '#FFFFFF')
const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05)
const fmtHSL = (c) =>
  hsl(c)
    .map((v, i) => Math.round(i ? v * 100 : v) + (i ? '%' : ''))
    .join(', ')
const schemes = ['${e(`精选配色`,`Curated`)}', '${e(`邻近色`,`Analogous`)}', '${e(`互补色`,`Opposite`)}', '${e(`单色`,`Mono`)}', '${e(`五等分`,`Pentad`)}']
// Edit the five inks of each preset here. The two prints also have a dedicated shortcut.
const presets = [
  ['202342', '6556F5', 'B3A6FF', 'FFD08A', 'FF653F'],
  ['132E36', '016E69', '56C5A2', 'F3ECD4', 'FD9E44'],
  ['382941', '8C365D', 'DB5777', 'FCA28C', 'FFDBBE'],
  ['112740', '1755A1', '5088F0', '94D6F0', 'F4F7FB'],
  ['2B2323', '9A503F', 'D68653', 'E7C79D', 'F3E8D6'],
  ['241E29', '6A3A71', 'CE5D92', 'F39667', 'FFC857'],
  ['243842', '5A776F', 'A4B494', 'F8E9BC', 'FB6E56'],
  ['16191B', '383C43', '7F858C', 'D7D9DB', 'E6FA54'],
  ['342B46', '345396', '05A8AA', '9FD373', 'FFF5B8'],
  ['2A2735', '874C97', 'E793D6', 'FFCBDD', 'FFEBDF'],
  ['122F48', '147789', '538F91', 'FFDDA7', 'FA5837'],
  ['0B3B58', '309686', 'FFF0CD', 'F5B950', 'F34B26'],
].map((r) => r.map((c) => '#' + c))
`,ne=e=>String.raw`
// The storage key is unchanged. The current format is { draft, scene, saved: [{name, board, scene}] }.
// Color indices are zero-based. Locks form a bit mask. White and black are -1 and -2.
const newBoard = (colors, index = 0) => ({
  colors,
  active: Math.min(1, colors.length - 1),
  locks: 0,
  index,
  rule: 0,
  fg: 0,
  bg: colors.length - 1,
  stops: colors.map((_, i) => i),
  angle: 120,
  roles: null,
  words: {},
})
let layoutIndex = 0
let state = newBoard(presets[0]),
  saved = [],
  mode = 'tune',
  memoryOK = true,
  undo = [],
  redo = [],
  picker,
  toastTimer,
  returnTo
function say(s) {
  const surface = $('detail').open ? $('detail') : document.body
  surface.append($('toast'))
  clearTimeout(toastTimer)
  $('toast').textContent = s
  toastTimer = setTimeout(() => ($('toast').textContent = ''), 2300)
}
function validBoard(s) {
  if (!s || !Array.isArray(s.colors) || s.colors.length < 2 || s.colors.length > 8 || !s.colors.every(valid))
    return false
  const ok = (i) => Number.isInteger(i) && i >= 0 && i < s.colors.length
  return (
    ok(s.active) &&
    [s.fg, s.bg].every((i) => ok(i) || i === -1 || i === -2) &&
    s.fg !== s.bg &&
    Array.isArray(s.stops) &&
    s.stops.length >= 2 &&
    s.stops.every(ok) &&
    new Set(s.stops).size === s.stops.length &&
    Number.isInteger(s.locks) &&
    s.locks >= 0 &&
    s.locks < 1 << s.colors.length &&
    Number.isInteger(s.index) &&
    presets[s.index] &&
    Number.isInteger(s.rule) &&
    schemes[s.rule] &&
    Number.isInteger(s.angle) &&
    s.angle >= 0 &&
    s.angle <= 360
  )
}
function legacyColors(hex, step) {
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
    ? 60 * (high === r ? (g - b) / range : high === g ? (b - r) / range + 2 : (r - g) / range + 4)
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
// A record keeps the complete palette, role assignments, captions, and bookmarked scene.
// v1 stores [base hex, hue step] pairs. Keep the original rounding for every swatch.
function legacyEntry([base, rule, title, inks, locks]) {
  if (!valid(base)) throw Error('Invalid palette')
  const choice = { mix: 0, 30: 1, 72: 4, 0: 3 }[String(rule)]
  if (!Number.isInteger(choice)) throw Error('Invalid harmony')
  const art = Array.isArray(inks)
  if (!art) {
    if (rule === 'mix') throw Error('Missing colors')
    inks = legacyColors(base, Number(rule))
  }
  if (inks.length !== 5 || !inks.every(valid)) throw Error('Invalid colors')
  const board = newBoard(inks.map((c) => c.toUpperCase()))
  board.active = 2
  board.locks = locks ?? 0
  board.rule = choice
  if (!validBoard(board)) throw Error('Invalid palette')
  if (!art) return { name: board.colors[2] + ' · ' + schemes[choice], board, scene: null }
  if (typeof title !== 'string') throw Error('Invalid title')
  board.roles = [0, 2, 1, 4, 3, -1]
  board.words[8] = [title, 'COASTAL SERIES']
  return { name: title, board, scene: 8 }
}
function restore() {
  try {
    const raw = localStorage.getItem(key)
    if (raw === null) return
    const data = JSON.parse(raw)
    if (Array.isArray(data)) {
      saved = data.map(legacyEntry)
      if (saved.length) {
        state = saved[0].board
        layoutIndex = saved[0].scene ?? 0
      }
      return
    }
    if (
      !validBoard(data?.draft) ||
      !Array.isArray(data.saved) ||
      !data.saved.every((x) => typeof x?.name === 'string' && validBoard(x.board))
    )
      throw Error('Invalid saved palettes')
    state = data.draft
    saved = data.saved
    if (Number.isInteger(data.scene) && layouts[data.scene]) layoutIndex = data.scene
  } catch {
    memoryOK = false
  }
}
function store(next = saved) {
  if (!memoryOK) {
    say('${e(`本机存储不可用，请导出配色`,`Storage unavailable. Export your palette.`)}')
    return false
  }
  try {
    localStorage.setItem(key, JSON.stringify({ draft: state, scene: layoutIndex, saved: next }))
    saved = next
    return true
  } catch {
    say('${e(`未能保存，请检查本机存储空间`,`Could not save. Check device storage.`)}')
    return false
  }
}
`,q=e=>String.raw`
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
    say(value.length === 7 ? '${e(`已复制 `,`Copied `)}' + value : '${e(`已复制`,`Copied`)}')
  } catch {
    sheet('${e(`选中后复制`,`Select and copy`)}', '<textarea readonly class="manual" rows="6" aria-label="${e(`复制内容`,`Copy text`)}"></textarea>')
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
    $('p' + i).setAttribute('aria-label', '${e(`选择 `,`Select `)}' + c)
    if (lock.getAttribute('aria-pressed') !== String(on)) lock.innerHTML = icon(on ? 'lock' : 'unlock')
    lock.setAttribute('aria-pressed', on)
    lock.setAttribute('aria-label', (on ? '${e(`解锁 `,`Unlock `)}' : '${e(`锁定 `,`Lock `)}') + c)
    label.textContent = c
    label.setAttribute('aria-current', onBoard)
    label.setAttribute('aria-label', '${e(`复制 `,`Copy `)}' + c)
  })
  $('undo').disabled = !undo.length
  $('redo').disabled = !redo.length
  $('shuffle').disabled = locks === (1 << colors.length) - 1
  $('shuffle').lastElementChild.textContent = '${e(`换一组`,`Shuffle`)}'
  $('rule').setAttribute('aria-label', '${e(`配色规则，当前为`,`Harmony, currently `)}' + schemes[state.rule])
  const kept = saved.some(matchesCurrent)
  $('save').setAttribute('aria-pressed', kept)
  $('save').lastElementChild.textContent = kept ? '${e(`已收藏`,`Saved`)}' : '${e(`收藏`,`Save`)}'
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
    el.setAttribute('aria-label', kind[i] + (kind !== 'RGB' && i ? '${e(` 百分比`,` percent`)}' : ''))
  })
}
$('mode').onchange = showPicker
$('copy').onclick = () => copyValue(selected())
$('hex').onchange = (e) => {
  const c = parseHex(e.target.value)
  if (!c) {
    say('${e(`请输入三位或六位 HEX 色值`,`Enter a 3- or 6-digit hex code`)}')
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
      say('${e(`数值范围为 0 到 `,`Enter a number from 0 to `)}' + max)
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
`,J=e=>String.raw`
// Harmony, import and export
function suggest(rule, base, index) {
  const n = state.colors.length,
    a = state.active,
    [h, s, l] = hsl(base)
  const curated = presets[index]
  const result = Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1),
      j = i - a
    if (!rule) {
      const pos = t * 4,
        p = Math.floor(pos)
      return p === pos
        ? curated[p]
        : hex(rgb(curated[p]).map((x, k) => x + (rgb(curated[p + 1])[k] - x) * (pos - p)))
    }
    if (!j) return base
    if (rule === 2) return fromHSL(h + (i % 2 === a % 2 ? 0 : 180), s, clamp(l + j * 0.135, 0.06, 0.94))
    return fromHSL(
      h + j * [0, 30, 0, 0, 72][rule],
      s,
      clamp(l + j * (rule === 3 || !s ? 0.16 : 0.055), 0.03, 0.97),
    )
  })
  return result.map((c, i) => (state.locks & (1 << i) ? state.colors[i] : c))
}
$('shuffle').onclick = () => {
  let index = state.index,
    colors
  for (let i = 0; i < presets.length; i++) {
    index = (index + 1) % presets.length
    colors = suggest(state.rule, presets[index][1], index)
    if (colors.join() !== state.colors.join()) break
  }
  change({ colors, index })
}
$('rule').onclick = () => {
  sheet('${e(`配色规则`,`Harmony`)}', '<p id="ruleText">${e(`以选中色为主色，换色时保留已锁定的颜色。`,`The selected color sets the harmony. Locked colors stay in place.`)}</p>')
  schemes.forEach((name, i) => {
    const b = document.createElement('button')
    b.className = 'ruleItem'
    b.innerHTML = '<span>' + name + '</span>' + (state.rule === i ? icon('check') : '<i></i>')
    const colors = suggest(i, selected(), state.index)
    b.firstChild.after(bar(colors))
    b.onclick = () => {
      change({ colors, rule: i })
      close()
    }
    $('body').append(b)
  })
  const label = document.createElement('h3')
  label.textContent = '${e(`插画原色`,`Illustration palettes`)}'
  $('body').append(label)
  for (const [index, name] of [
    [10, '${e(`海风来信`,`Sea Breeze`)}'],
    [11, '${e(`月下锦鲤`,`Moonlit Koi`)}'],
  ]) {
    const b = document.createElement('button')
    b.className = 'ruleItem'
    const colors = suggest(0, selected(), index)
    const caption = document.createElement('span')
    caption.textContent = name
    b.append(caption, bar(colors))
    if (state.index === index && state.rule === 0 && colors.join() === state.colors.join())
      b.insertAdjacentHTML('beforeend', icon('check'))
    b.onclick = () => {
      change({ colors, index, rule: 0 })
      close()
    }
    $('body').append(b)
  }
}
function parseText(text) {
  const out = []
  const matches = text.match(/(?:rgb|hsl)\([^)]*\)|#[a-f0-9]+\b|\b[a-f0-9]{6}\b/gi) || []
  for (const m of matches) {
    const c = parseHex(m)
    if (c) {
      out.push(c)
      continue
    }
    const parsed = m.match(/^(rgb|hsl)\(\s*([^)]*)\)$/i)
    if (!parsed) continue
    const parts = parsed[2].trim().split(/[,\s]+/)
    if (parts.length !== 3 || !parts.every((x) => /^-?(?:\d+\.?\d*|\.\d+)(?:%|deg)?$/i.test(x))) continue
    const ns = parts.map(parseFloat)
    if (!ns.every(Number.isFinite)) continue
    if (parsed[1].toLowerCase() === 'rgb') {
      if (parts.some((x) => /deg$/i.test(x))) continue
      const v = ns.map((x, i) => (parts[i].endsWith('%') ? (x * 255) / 100 : x))
      if (v.every((x) => x >= 0 && x <= 255)) out.push(hex(v))
    } else if (
      !parts[0].endsWith('%') &&
      parts[1].endsWith('%') &&
      parts[2].endsWith('%') &&
      ns.slice(1).every((x) => x >= 0 && x <= 100)
    )
      out.push(fromHSL(ns[0], ns[1] / 100, ns[2] / 100))
  }
  return out
}
function importer(text = '') {
  sheet(
    '${e(`导入色值`,`Import`)}',
    '<p class="hint">${e(`粘贴 HEX、RGB、HSL 或 CSS。单色替换选中色，2 至 8 色替换整组。`,`Paste HEX, RGB, HSL or CSS. One color replaces the selection. Use 2–8 for a new palette.`)}</p><textarea spellcheck="false" id="incoming" rows="4" aria-label="${e(`输入色值`,`Color values`)}" placeholder="#202342 #6556F5 #FFD08A"></textarea><div id="readout"></div><p class="error" id="issue"></p><button id="accept" class="dark">${e(`导入`,`Import`)}</button>',
  )
  const input = $('incoming')
  input.value = text
  function read() {
    const colors = parseText(input.value)
    $('readout').replaceChildren()
    $('issue').textContent =
      colors.length > 8 ? '${e(`一次最多导入 8 个颜色`,`Import up to 8 colors at a time`)}' : input.value && !colors.length ? '${e(`未识别到有效色值`,`No valid colors found`)}' : ''
    $('accept').disabled = colors.length < 1 || colors.length > 8
    if (!$('accept').disabled) {
      $('readout').append(bar(colors))
      $('accept').textContent = colors.length === 1 ? '${e(`替换选中色`,`Replace selection`)}' : '${e(`导入 `,`Import `)}' + colors.length + '${e(` 个颜色`,` colors`)}'
    }
    return colors
  }
  input.oninput = read
  read()
  $('accept').onclick = () => {
    const colors = read()
    if (colors.length === 1) setAt(state.active, colors[0])
    else if (colors.length >= 2 && colors.length <= 8)
      change({ ...newBoard(colors), words: state.words ?? {} })
    close()
  }
  input.focus()
}
$('import').onclick = () => importer()
let saving = false
async function download(canvas, filename) {
  if (saving) return
  saving = true
  try {
    const name = filename + '.png',
      dataUrl = canvas.toDataURL('image/png')
    if (!dataUrl.startsWith('data:image/png')) throw Error('PNG encoding failed')
    if (window.self === window.top) {
      const link = document.createElement('a')
      link.href = dataUrl
      link.download = name
      link.click()
      say('${e(`已开始下载`,`Download started`)}')
    } else {
      say('${e(`正在保存…`,`Saving…`)}')
      const result = await window.sepzok.files.save({ name, mimeType: 'image/png', dataUrl })
      if (!result?.ok) throw Error('Save failed')
      say(result.where === 'browser' ? '${e(`已开始下载`,`Download started`)}' : '${e(`图片已保存`,`Image saved`)}')
    }
  } catch {
    say('${e(`保存失败，请重试`,`Could not save. Try again.`)}')
  } finally {
    saving = false
  }
}
function paletteCard() {
  const canvas = document.createElement('canvas'),
    c = canvas.getContext('2d'),
    n = state.colors.length
  canvas.width = 1650
  canvas.height = 160 + n * 180
  c.fillStyle = '#FFFFFF'
  c.fillRect(0, 0, canvas.width, canvas.height)
  c.font = 'bold 48px system-ui'
  c.fillStyle = '#151722'
  c.fillText('${e(`灵感配色`,`Palette`)}', 56, 86)
  c.font = '28px monospace'
  c.textAlign = 'right'
  c.fillText('HEX   /   RGB   /   HSL', 1594, 83)
  c.textAlign = 'left'
  state.colors.forEach((co, i) => {
    const y = 130 + i * 180
    c.fillStyle = co
    c.fillRect(50, y, 1550, 180)
    c.fillStyle = ink(co)
    c.font = 'bold 60px monospace'
    c.fillText(co, 100, y + 108)
    c.font = '38px monospace'
    c.fillText('rgb(' + rgb(co).join(', ') + ')', 505, y + 103)
    c.fillText('hsl(' + fmtHSL(co) + ')', 1045, y + 103)
  })
  download(canvas, '${e(`配色卡`,`Palette card`)}')
}
$('export').onclick = () => {
  sheet(
    '${e(`导出配色`,`Export palette`)}',
    '<div id="exportColors"></div><div id="formats"></div><textarea id="output" readonly aria-label="${e(`导出内容`,`Export values`)}" rows="6"></textarea><button id="copyAll" class="dark">' +
      icon('copy') +
      '${e(`复制全部`,`Copy all`)}</button><button id="card" class="outline">' +
      icon('download') +
      '${e(`保存色卡 PNG`,`Save palette PNG`)}</button>',
  )
  const a = state.colors
  $('exportColors').append(bar(a))
  const formats = {
    HEX: a.join(' '),
    RGB: a.map((c) => 'rgb(' + rgb(c).join(', ') + ')').join('\n'),
    HSL: a.map((c) => 'hsl(' + fmtHSL(c) + ')').join('\n'),
    CSS: ':root {\n' + a.map((c, i) => '  --color-' + (i + 1) + ': ' + c + ';').join('\n') + '\n}',
    JSON: JSON.stringify(a, null, 2),
  }
  Object.keys(formats).forEach((name) => {
    const b = document.createElement('button')
    b.textContent = name
    b.onclick = () => {
      for (const btn of $('formats').children) btn.setAttribute('aria-pressed', btn === b)
      $('output').value = formats[name]
    }
    $('formats').append(b)
  })
  $('formats').firstChild.click()
  $('copyAll').onclick = () => copyValue($('output').value)
  $('card').onclick = paletteCard
}
function matchesCurrent(entry) {
  return samePalette(entry.board, state) && (mode !== 'preview' || entry.scene === layoutIndex || entry.scene == null)
}
function samePalette(a, b) {
  return (
    a.colors.join() === b.colors.join() &&
    a.locks === b.locks &&
    a.angle === b.angle &&
    a.stops.join() === b.stops.join() &&
    a.fg === b.fg &&
    a.bg === b.bg &&
    a.rule === b.rule &&
    editableRoles(a).join() === editableRoles(b).join() &&
    JSON.stringify(a.words ?? {}) === JSON.stringify(b.words ?? {})
  )
}
$('save').onclick = () => {
  if (saved.some(matchesCurrent)) {
    library()
    return
  }
  sheet(
    '${e(`收藏配色`,`Save palette`)}',
    '<div id="savedPreview"></div><input id="project" aria-label="${e(`名称`,`Name`)}" type="text" maxlength="40" placeholder="${e(`项目名称`,`Project name`)}"><button id="store" class="dark">${e(`收藏`,`Save`)}</button>',
  )
  $('savedPreview').append(bar(state.colors))
  const label = mode === 'preview' ? words(layoutIndex)[0] : '${e(`配色 `,`Palette `)}' + (saved.length + 1)
  $('project').value = label
  $('project').onfocus = () => $('project').select()
  $('project').onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing) $('store').click()
  }
  $('store').onclick = () => {
    if (
      store([
        {
          name: $('project').value.trim() || label,
          board: state,
          scene: mode === 'preview' ? layoutIndex : null,
        },
        ...saved,
      ])
    ) {
      close()
      update()
    }
  }
}
function library() {
  sheet('${e(`收藏夹`,`Library`)}', saved.length ? '' : '<p class="muted">${e(`还没有收藏。调好后点「收藏」，下次可以接着改。`,`Your library is empty. Tap Save to keep a palette for later.`)}</p>')
  saved.forEach((s, i) => {
    const row = document.createElement('div')
    row.className = 'entry'
    const open = document.createElement('button'),
      del = document.createElement('button')
    const withLayout = Number.isInteger(s.scene) && !!layouts[s.scene]
    open.textContent = withLayout ? s.name + ' · ' + layouts[s.scene][0] : s.name
    open.append(bar(s.board.colors))
    open.onclick = () => {
      close()
      if (withLayout) layoutIndex = s.scene
      if (!change({ roles: null, words: {}, ...s.board })) store()
      showPanel(withLayout ? 'preview' : 'tune')
    }
    del.innerHTML = icon('del')
    del.setAttribute('aria-label', '${e(`删除`,`Delete `)}' + s.name)
    del.onclick = () => {
      del.textContent = '${e(`确认`,`Delete?`)}'
      del.style.color = '#ad2135'
      del.setAttribute('aria-label', '${e(`确认删除`,`Confirm deletion`)}')
      del.onclick = () => {
        if (store(saved.filter((_, j) => j !== i))) {
          library()
          update()
        }
      }
    }
    row.append(open, del)
    $('body').append(row)
  })
}
$('library').onclick = library
`,Y=e=>String.raw`
// Contrast and gradients share the palette by index.
function colorButton(c, index, active, action) {
  const b = document.createElement('button')
  b.style.background = c
  b.style.color = ink(c)
  b.setAttribute('aria-label', '${e(`颜色 `,`Color `)}' + (index + 1) + ' ' + c)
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
    role === 'fg' ? '${e(`选择文字色`,`Text color`)}' : '${e(`选择背景色`,`Background color`)}',
    '<div id="pairs" class="choices"></div><div class="flex" id="bw"></div><div id="specific"></div>',
  )
  function use(i) {
    change({ [role]: i, [other]: i === state[other] ? state[role] : state[other] })
    close()
  }
  for (const i of [-1, -2]) {
    const b = document.createElement('button')
    b.className = 'outline'
    b.innerHTML = '<i style="background:' + pairValue(i) + '"></i>' + (i === -1 ? '${e(`纯白`,`White`)}' : '${e(`纯黑`,`Black`)}')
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
  b.textContent = '${e(`精调`,`Edit `)}' + (role === 'fg' ? '${e(`文字色`,`text`)}' : '${e(`背景色`,`background`)}') + ' ' + state.colors[state[role]]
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
    r >= 7 ? '${e(`正文 AAA 通过`,`AAA pass`)}' : r >= 4.5 ? '${e(`正文 AA 通过`,`AA pass`)}' : r >= 3 ? '${e(`仅大字 AA 通过`,`AA large only`)}' : '${e(`对比度不足`,`Low contrast`)}'
  $('rating').style.color = r >= 4.5 ? '#04735b' : '#ab451b'
  $('fix').hidden = r >= 4.5 || fg < 0
  $('fix').textContent = state.locks & (1 << fg) ? '${e(`文字色已锁定`,`Text color is locked`)}' : '${e(`调整至 AA`,`Meet AA`)}'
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
    say('${e(`渐变至少需要两个颜色`,`A gradient needs at least two colors`)}')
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
  download(c, '${e(`渐变背景`,`Gradient`)}')
}
`,X=e=>String.raw`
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
  $('pick').textContent = $('pick').disabled ? '${e(`选中色已锁定`,`Selected color is locked`)}' : '${e(`替换选中色`,`Use sample`)}'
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
    if (id === photoId) say(err.message === 'empty' ? '${e(`没有找到不透明的颜色`,`No opaque colors found`)}' : '${e(`图片无法读取，请换一张重试`,`Cannot read this image. Try another one.`)}')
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
  say('${e(`已替换选中色`,`Color replaced`)}')
}
$('adopt').onclick = () => {
  if (state.locks) {
    const colors = state.colors.slice()
    let n = 0
    for (let i = 0; i < colors.length && n < dominant.length; i++)
      if (!(state.locks & (1 << i))) colors[i] = dominant[n++]
    change({ colors, rule: 0 })
  } else change({ ...newBoard(dominant.slice()), words: state.words ?? {} })
  say('${e(`已应用图片配色`,`Photo palette applied`)}')
}
// Palette size and order are edited in one transaction.
$('manage').onclick = () => {
  let items = state.colors.map((c, i) => ({ c, i }))
  sheet(
    '${e(`编辑色板`,`Edit palette`)}',
    '<div id="editList"></div><div class="between"><label id="addColor"><input id="extra" aria-label="${e(`选择要添加的颜色`,`Choose a color to add`)}" type="color" value="#ffffff">${e(`新颜色`,`New color`)}</label><button class="soft" id="add">${e(`＋ 添加颜色`,`+ Add color`)}</button></div><button class="dark" id="done">${e(`完成`,`Done`)}</button>',
  )
  function list() {
    $('editList').replaceChildren()
    items.forEach((item, i) => {
      const row = document.createElement('div')
      row.innerHTML =
        '<i></i><span>' +
        item.c +
        '</span><button class="up" aria-label="${e(`前移`,`Move up`)}">' +
        icon('down') +
        '</button><button aria-label="${e(`后移`,`Move down`)}">' +
        icon('down') +
        '</button><button aria-label="${e(`移除`,`Remove`)}">' +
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
`,Z=e=>String.raw`
// Layout samples use the same named inks. Drawing units are independent of the viewport.
const layouts = [
  ['${e(`商品网页`,`Storefront`)}', 880, 730, '${e(`让声音有颜色`,`Color your sound`)}', '${e(`无线蓝牙音箱  /  便携系列 02`,`Portable speaker  /  Series 02`)}', storefront],
  ['${e(`手机点单`,`Mobile order`)}', 420, 676, '${e(`桂花燕麦拿铁`,`Oat milk latte`)}', '${e(`浅烘咖啡豆 · 桂花蜜 · 燕麦奶`,`Light roast · Honey · Oat milk`)}', mobile],
  ['${e(`数据看板`,`Dashboard`)}', 920, 768, '${e(`经营概览`,`Sales overview`)}', '${e(`过去 7 天`,`Last 7 days`)}', dashboard],
  ['${e(`活动海报`,`Event poster`)}', 660, 850, '${e(`回声音乐节`,`Echo Fest`)}', '${e(`城市草坪 · 夏夜特别场`,`City Park · Summer nights`)}', poster],
  ['${e(`杂志内页`,`Magazine`)}', 700, 882, '${e(`光落在墙上`,`Walls of light`)}', '${e(`在海边，重新认识建筑与日光。`,`Sunlight shapes a home by the sea.`)}', magazine],
  ['${e(`双面名片`,`Cards`)}', 690, 842, '${e(`序间设计`,`Space Studio`)}', '${e(`林然  /  视觉设计师`,`Ran Lin  /  Visual Designer`)}', business],
  ['${e(`餐厅菜单`,`Menu`)}', 660, 850, '${e(`山间小馆`,`The Grove`)}', '${e(`当季食单  /  午间供应`,`Seasonal lunch menu`)}', menu],
  ['${e(`演示文稿`,`Slides`)}', 1120, 630, '${e(`城市出行趋势`,`Urban mobility`)}', '${e(`年度观察  /  通勤方式`,`Annual report  /  Commutes`)}', slides],
  ['${e(`海岸明信片`,`Postcard`)}', 720, 880, '${e(`海风来信`,`Sea Breeze`)}', 'COASTAL SERIES', coast],
  ['${e(`锦鲤画笺`,`Koi print`)}', 900, 1200, '${e(`浮光`,`GLOW`)}', '${e(`仲夏夜`,`SUMMER`)}', koiPrint],
]
const uses = ['${e(`正文`,`Text`)}', '${e(`主色`,`Main`)}', '${e(`辅色`,`Second`)}', '${e(`衬色`,`Warm`)}', '${e(`强调`,`Accent`)}', '${e(`底色`,`Paper`)}']
const naturalRoles = {
  8: ['${e(`近岸`,`Cliff`)}', '${e(`海水`,`Sea`)}', '${e(`远山`,`Hills`)}', '${e(`天空`,`Sky`)}', '${e(`落日`,`Sun`)}', '${e(`浪花`,`Foam`)}'],
  9: ['${e(`池水`,`Pond`)}', '${e(`荷叶`,`Leaf`)}', '${e(`月光`,`Moon`)}', '${e(`金纹`,`Gold`)}', '${e(`锦鲤`,`Koi`)}', '${e(`纸色`,`Paper`)}'],
}
const roleLabels = () => naturalRoles[layoutIndex] ?? uses
// Five indices keep the background automatic. A sixth pins a paper color chosen in Roles.
function editableRoles(s) {
  const count = s.roles?.[5] == null ? 5 : 6
  return uses.slice(0, count).map((_, i) => {
    const k = s.roles?.[i]
    return Number.isInteger(k) && k >= -2 && k < s.colors.length ? k : i % s.colors.length
  })
}
function roleMap(s) {
  const roles = editableRoles(s)
  if (roles.length === 5) {
    const text = roles[0]
    const color = text === -1 ? '#FFFFFF' : text === -2 ? '#000000' : s.colors[text]
    roles.push(ink(color) === '#FFFFFF' ? -1 : -2)
  }
  return roles
}
function words(i, s = state) {
  return [0, 1].map((j) => (typeof s.words?.[i]?.[j] === 'string' ? s.words[i][j] : layouts[i][j + 3]))
}
function paletteFor(s) {
  return roleMap(s).map((i) => (i === -1 ? '#FFFFFF' : i === -2 ? '#000000' : s.colors[i]))
}
function tint(a, b, t) {
  const end = rgb(b)
  return hex(rgb(a).map((v, i) => v + (end[i] - v) * t))
}
function renderLayout(canvas, index, s = state, scale = 1.5) {
  const [name, W, H, , , paint] = layouts[index],
    ctx = canvas.getContext('2d')
  canvas.width = Math.round(W * scale)
  canvas.height = Math.round(H * scale)
  canvas.setAttribute('aria-label', name + ' · ' + words(index, s)[0])
  ctx.scale(canvas.width / W, canvas.height / H)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  const [text, main, alt, warm, pop, paper] = paletteFor(s)
  const [title, desc] = words(index, s)
  if (paint === koiPrint) {
    koiPrint(canvas, { title, signature: desc, inks: [text, main, pop, warm, alt], base: paper }, W, H, scale)
    return canvas
  }
  const light = tint(paper, main, 0.085),
    faint = tint(paper, text, 0.15),
    sub = tint(text, paper, 0.24)
  const sans = '"Helvetica Neue","PingFang SC","Microsoft YaHei",Arial,sans-serif'
  const serif = 'Georgia,"Songti SC","Noto Serif CJK SC",serif'
  function gradient(x, y, x1, y1, ...colors) {
    const g = ctx.createLinearGradient(x, y, x1, y1)
    colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c))
    return g
  }
  function fill(c) {
    ctx.fillStyle = c
    ctx.fill()
  }
  function stroke(c, b = 1) {
    ctx.strokeStyle = c
    ctx.lineWidth = b
    ctx.stroke()
  }
  function rect(x, y, w, h, c, r = 0, outline = null) {
    r = Math.min(r, h / 2, w / 2)
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)
    ctx.closePath()
    if (c) fill(c)
    if (outline) stroke(outline, 1.5)
  }
  function dot(x, y, r, c, ry = r) {
    ctx.beginPath()
    ctx.ellipse(x, y, r, ry, 0, 0, Math.PI * 2)
    fill(c)
  }
  function ring(x, y, r, c, b = 1, start = 0, end = 2 * Math.PI) {
    ctx.beginPath()
    ctx.arc(x, y, r, start, end)
    stroke(c, b)
  }
  function line(x, y, a, b, c = text, n = 1) {
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(a, b)
    stroke(c, n)
  }
  function path(d, c, outline, n = 1) {
    const p = new Path2D(d)
    if (c) {
      ctx.fillStyle = c
      ctx.fill(p)
    }
    if (outline) {
      ctx.strokeStyle = outline
      ctx.lineWidth = n
      ctx.stroke(p)
    }
  }
  function type(v, x, y, size, color = text, weight = 500, width = W - x, align = 'left', font = sans) {
    ctx.font = weight + ' ' + size + 'px ' + font
    const length = ctx.measureText(v).width
    if (length > width) ctx.font = weight + ' ' + (size * width) / length + 'px ' + font
    ctx.textAlign = align
    ctx.textBaseline = 'middle'
    ctx.fillStyle = color
    ctx.fillText(v, x, y)
  }
  function capsule(x, y, w, h, c, label, size = 20, fg = ink(c)) {
    rect(x, y, w, h, c, h / 2)
    type(label, x + w / 2, y + h / 2 + 1, size, fg, 650, w - 18, 'center')
  }
  function logo(x, y, r, c) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(-0.55)
    for (let i = -1; i <= 1; i++)
      rect(r * i * 0.63 - r * 0.235, -r * (i ? 0.65 : 1), r * 0.47, r * (i ? 1.3 : 2), c, r / 4)
    ctx.restore()
  }
  function petal(x, y, r, c, count = 9) {
    ctx.save()
    ctx.translate(x, y)
    for (let i = 0; i < count; i++) {
      ctx.rotate((2 * Math.PI) / count)
      dot(0, r * 0.47, r * 0.24, c, r * 0.53)
    }
    ctx.restore()
  }
  rect(0, 0, W, H, paper)
  paint({
    ctx,
    W,
    H,
    text,
    main,
    alt,
    warm,
    pop,
    paper,
    title,
    desc,
    light,
    faint,
    sub,
    sans,
    serif,
    gradient,
    rect,
    dot,
    ring,
    line,
    path,
    type,
    capsule,
    logo,
    petal,
    stroke,
    fill,
  })
  return canvas
}
`,re=e=>String.raw`
function storefront({
  ctx,
  text,
  main,
  alt,
  warm,
  pop,
  paper,
  title,
  desc,
  light,
  sub,
  faint,
  gradient,
  rect,
  dot,
  ring,
  line,
  path,
  type,
  capsule,
  logo,
}) {
  logo(57, 46, 23, main)
  type('tono', 90, 46, 40, text, 800)
  type('${e(`产品系列      品牌故事      服务支持`,`Products      About      Support`)}', 360, 48, 21, text, 520)
  path('M798 33h36l4 31h-44z M808 36v-5a8 8 0 0 1 16 0v5', null, text, 3)
  rect(24, 91, 832, 462, light, 27)
  dot(683, 317, 170, alt)
  dot(807, 166, 27, warm)
  // Portable radio: chrome handle, grille, tuning window, selector and buttons.
  ctx.save()
  ctx.translate(628, 346)
  ctx.rotate(-0.125)
  ctx.shadowColor = '#15193438'
  ctx.shadowBlur = 27
  ctx.shadowOffsetY = 19
  rect(-165, -100, 334, 225, tint(main, text, 0.42), 37)
  ctx.shadowColor = 'transparent'
  path('M-128 -83V-126Q-128 -168 -86 -168H84Q124 -168 124 -128V-84', null, tint(text, '#000000', 0.24), 19)
  path('M-128 -83V-126Q-128 -168 -86 -168H84Q124 -168 124 -128V-84', null, tint(text, paper, 0.27), 10)
  rect(-92, -177, 181, 21, text, 9)
  for (let i = 0; i < 3; i++) rect(30 + i * 31, -119, 25, 20, i === 2 ? pop : warm, 6)
  rect(
    -169,
    -106,
    336,
    222,
    gradient(-105, -106, 54, 126, tint(main, paper, 0.19), main, tint(main, text, 0.16)),
    36,
  )
  rect(-158, -96, 313, 199, null, 28, '#ffffff50')
  dot(-55, 6, 87, tint(main, text, 0.54))
  dot(-55, 6, 83, main)
  for (let i = -10; i <= 10; i++)
    for (let j = -10; j <= 10; j++) {
      const x = i * 7.8 + (j % 2) * 3.9,
        y = j * 7.8
      if (x * x + y * y < 77 * 77) {
        dot(x - 55, y + 7, 2.45, '#ffffff50')
        dot(x - 55, y + 5.9, 2.55, tint(text, '#000000', 0.48))
      }
    }
  rect(47, -73, 88, 39, text, 9)
  rect(51, -69, 80, 30, warm, 6)
  for (let i = 0; i < 15; i++) line(56 + i * 5, -65, 56 + i * 5, i % 4 ? -58 : -53, text, 1.3)
  line(81, -68, 81, -41, pop, 3.4)
  dot(91, 25, 41, tint(main, text, 0.57))
  dot(91, 21, 40, gradient(59, -9, 124, 52, '#ffffff', warm))
  dot(91, 21, 32, tint(warm, paper, 0.25))
  line(91, 21, 104, 1, text, 4.5)
  type('tono', 91, 84, 20, ink(main), 800, 80, 'center')
  ctx.restore()
  type('T O N O    /    0 2', 65, 164, 21, main, 700, 330)
  const chars = Array.from(title.trim())
  const breaks = chars.map((c, i) => (c === ' ' ? i : 0)).filter(Boolean)
  const middle = Math.ceil(chars.length / 2)
  const split =
    chars.length <= 4
      ? 0
      : breaks.length
        ? breaks.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0]
        : middle
  if (split) {
    type(chars.slice(0, split).join(''), 62, 244, 79, text, 820, 352)
    type(chars.slice(split).join('').trim(), 62, 327, 79, text, 820, 352)
  } else type(title, 62, 280, 79, text, 820, 352)
  type(desc, 65, 395, 23, sub, 500, 349)
  capsule(64, 448, 204, 65, main, '${e(`立即选购    ↗`,`Buy now    ↗`)}', 24)
  type('¥ 399', 289, 483, 29, text, 700, 119)
  type('${e(`选择外观`,`Color`)}', 45, 605, 26, text, 680)
  ;[main, alt, warm, pop].forEach((c, i) => {
    dot(209 + i * 54, 605, 18, c)
    if (!i) ring(209, 605, 23, text, 2)
  })
  type('${e(`无线音箱   /   S2`,`Speaker   /   S2`)}', 830, 605, 22, sub, 500, 300, 'right')
  line(42, 647, 838, 647, faint, 2)
  ;['${e(`360° 环绕声`,`360° audio`)}', '${e(`18 小时续航`,`18 h battery`)}', '${e(`蓝牙 5.3`,`Bluetooth 5.3`)}'].forEach((v, i) => {
    dot(55 + i * 280, 687, 7, [main, pop, alt][i])
    type(v, 75 + i * 280, 687, 23, text, 550, 223)
  })
}
function mobile({
  ctx,
  text,
  main,
  alt,
  warm,
  pop,
  paper,
  light,
  sub,
  title,
  desc,
  gradient,
  rect,
  dot,
  line,
  ring,
  type,
  capsule,
  path,
  petal,
}) {
  rect(0, 0, 420, 309, light)
  dot(210, 159, 129, alt)
  dot(210, 159, 113, warm)
  // A ceramic cup seen from above, including latte art.
  ctx.save()
  ctx.translate(210, 159)
  ctx.rotate(0.37)
  ctx.shadowColor = '#26162740'
  ctx.shadowBlur = 18
  ctx.shadowOffsetY = 12
  dot(0, 0, 99, paper)
  ctx.shadowColor = 'transparent'
  rect(85, -16, 44, 31, paper, 13)
  dot(0, 0, 91, gradient(-60, -90, 65, 66, '#703519', '#bd6d33', '#8a431e'))
  ring(0, 0, 82, '#f1b77d', 2.6)
  ctx.rotate(-0.69)
  for (let i = 0; i < 7; i++) {
    const r = 61 - i * 5.5,
      y = 60 - i * 14
    for (const sign of [-1, 1]) {
      ctx.save()
      ctx.scale(sign, 1)
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.bezierCurveTo(r * 0.8, y - 6, r * 1.21, y - 45, r * 0.94, y - 64 + i * 9)
      ctx.bezierCurveTo(r * 0.87, y - 65 + i * 9, r * 0.78, y - 26, 0, y - 10)
      ctx.fillStyle = '#fff1d0'
      ctx.fill()
      ctx.restore()
    }
  }
  path('M0 -23C-41 -44 -13 -67 0 -50C14 -67 39 -47 0 -23M0 -39Q-5 23 2 70Q5 25 0 -39', '#fff1d0')
  ctx.restore()
  petal(83, 217, 26, pop)
  dot(83, 217, 7, warm)
  petal(336, 96, 20, main)
  dot(336, 96, 5, paper)
  dot(35, 36, 19, paper)
  path('M39 29l-8 7 8 7', null, text, 2)
  dot(384, 36, 19, paper)
  type('···', 384, 36, 20, text, 700, 30, 'center')
  capsule(24, 260, 74, 26, main, '${e(`本季新品`,`NEW`)}', 12)
  rect(0, 297, 420, 379, paper, 25)
  type(title, 24, 338, 26, text, 750, 271)
  type('¥ 32', 395, 338, 25, main, 750, 90, 'right')
  type(desc, 24, 374, 15, sub, 450, 370)
  ;[
    ['${e(`杯型`,`Size`)}', '${e(`中杯`,`Small`)}', '${e(`大杯`,`Medium`)}', '${e(`超大杯`,`Large`)}'],
    ['${e(`温度`,`Ice`)}', '${e(`热饮`,`Hot`)}', '${e(`少冰`,`Less ice`)}', '${e(`正常冰`,`Regular`)}'],
  ].forEach(([label, ...items], i) => {
    const y = 417 + 83 * i
    type(label, 24, y, 16, text, 650)
    items.forEach((v, k) => {
      const selected = k === (i ? 0 : 1)
      rect(24 + 126 * k, y + 18, 118, 40, selected ? main : light, 11)
      type(v, 83 + k * 126, y + 39, 15, selected ? ink(main) : text, 560, 100, 'center')
    })
  })
  line(22, 581, 398, 581, light, 2)
  rect(23, 602, 116, 49, light, 24)
  type('−    1    +', 81, 628, 19, text, 600, 103, 'center')
  capsule(151, 602, 246, 49, main, '${e(`加入购物车    ¥32`,`Add to cart    ¥32`)}', 17)
}
function dashboard({
  ctx,
  text,
  main,
  alt,
  warm,
  pop,
  paper,
  title,
  desc,
  sub,
  light,
  faint,
  rect,
  dot,
  line,
  path,
  type,
  capsule,
  gradient,
}) {
  rect(0, 0, 920, 768, tint(paper, main, 0.055))
  type(title, 37, 57, 39, text, 720, 510)
  rect(667, 30, 220, 54, paper, 13)
  type(desc, 688, 58, 22, text, 560, 143)
  type('⌄', 850, 54, 24, text, 620)
  ;[
    ['${e(`成交金额`,`Revenue`)}', '¥ 86,420', '+ 18.6%'],
    ['${e(`订单数`,`Orders`)}', '1,284', '+ 12.4%'],
    ['${e(`转化率`,`Conversion`)}', '6.38%', '+ 0.8%'],
  ].forEach(([key, val, rate], i) => {
    const x = 34 + i * 290,
      c = i ? text : ink(main)
    rect(x, 112, 273, 158, i ? paper : main, 20)
    type(key, x + 22, 151, 23, c, 500)
    type(val, x + 21, 202, 40, c, 740, 240)
    type(rate, x + 22, 243, 21, i ? main : c, 570)
  })
  rect(34, 291, 852, 306, paper, 21)
  type('${e(`销售趋势`,`Sales trend`)}', 61, 336, 28, text, 700)
  dot(629, 336, 7, main)
  type('${e(`本周`,`This week`)}', 645, 336, 20)
  dot(746, 336, 7, alt)
  type('${e(`上周`,`Last week`)}', 762, 336, 20)
  for (let j = 0; j < 4; j++) {
    const y = 387 + j * 54
    line(129, y, 852, y, faint, 1.2)
    type(['${e(`3万`,`30k`)}', '${e(`2万`,`20k`)}', '${e(`1万`,`10k`)}', '0'][j], 103, y, 19, sub, 500, 55, 'right')
  }
  const curve =
    'M131 511 C198 480 213 428 250 450S333 500 370 473S444 375 490 407S560 493 610 451S675 405 730 421S816 408 851 381'
  path(curve + 'V549H131Z', gradient(0, 390, 0, 549, tint(main, paper, 0.65), paper))
  path('M131 530Q205 513 250 495T370 503T490 491T610 474T730 461T851 489', null, alt, 5)
  path(curve, null, main, 6)
  ;[511, 450, 473, 407, 451, 421, 381].forEach((y, i) => {
    dot(131 + i * 120, y, 7, main)
    dot(131 + i * 120, y, 3, paper)
    type(
      ['${e(`周一`,`Mon`)}', '${e(`周二`,`Tue`)}', '${e(`周三`,`Wed`)}', '${e(`周四`,`Thu`)}', '${e(`周五`,`Fri`)}', '${e(`周六`,`Sat`)}', '${e(`周日`,`Sun`)}'][i],
      131 + i * 120,
      573,
      18,
      sub,
      500,
      80,
      'center',
    )
  })
  rect(34, 618, 852, 122, paper, 20)
  type('${e(`订单来源`,`Channels`)}', 61, 658, 26, text, 700)
  ;['${e(`自然访问  52%`,`Direct  52%`)}', '${e(`推荐  30%`,`Referral  30%`)}', '${e(`广告  18%`,`Ads  18%`)}'].forEach((v, i) => {
    dot(333 + i * 193, 658, 7, [main, pop, warm][i])
    type(v, 349 + i * 193, 658, 20, text, 500, 159)
  })
  rect(62, 696, 794, 17, warm, 8)
  rect(62, 696, 651, 17, pop, 8)
  rect(62, 696, 413, 17, main, 8)
}
function poster({ ctx, text, main, alt, warm, pop, paper, title, desc, rect, dot, line, type, petal, ring }) {
  rect(0, 0, 660, 850, main)
  const out = ink(main)
  type('E C H O    F E S T', 33, 43, 22, out, 690)
  type('08 / 16 — 17', 625, 43, 24, out, 690, 264, 'right')
  line(34, 79, 626, 79, out, 2)
  type(title, 27, 156, 108, out, 850, 606)
  type('SOUND      IN      MOTION', 38, 245, 24, out, 670, 510)
  petal(593, 246, 29, warm, 12)
  ctx.save()
  rect(0, 281, 660, 417, main)
  ctx.clip()
  dot(178, 441, 218, pop)
  ctx.save()
  ctx.translate(382, 501)
  ctx.rotate(0.44)
  ctx.scale(1, 0.75)
  for (let j = 0; j < 26; j++) {
    const v = j / 25,
      r = 272 - j * 8.3
    dot(-125 + v * 286, -33 + v * 46, r, j % 2 === 0 ? text : alt)
  }
  ctx.restore()
  petal(137, 596, 106, warm, 13)
  dot(137, 596, 32, main)
  dot(519, 575, 35, pop)
  ctx.restore()
  rect(0, 698, 660, 152, warm)
  type(desc, 34, 746, 34, text, 740, 590)
  type('OPEN  15:00      LIVE  17:30', 35, 804, 23, text, 700, 510)
  type('↗', 616, 800, 57, text, 600, 64, 'right')
}
function magazine({
  ctx,
  text,
  main,
  alt,
  warm,
  pop,
  paper,
  title,
  desc,
  sub,
  serif,
  rect,
  dot,
  line,
  path,
  type,
}) {
  type('STILL', 34, 46, 40, text, 700, 230, 'left', serif)
  type('${e(`居住与建筑    /    12`,`Living    /    12`)}', 665, 47, 19, text, 550, 315, 'right')
  line(34, 76, 666, 76, text, 2)
  ctx.save()
  rect(34, 103, 632, 383, alt)
  ctx.clip()
  dot(473, 224, 84, warm)
  rect(34, 349, 632, 137, main)
  path('M34 213L218 104L377 170V503H34Z', warm)
  path('M34 213L218 104V485H34Z', pop)
  path('M87 487V312A45 56 0 0 1 177 312V487Z', text)
  path('M218 485L377 282V485Z', main)
  for (let j = 0; j < 8; j++) {
    const x = 204 + j * 35,
      y = 460 - j * 19
    rect(x, y, 126, 21, paper)
    rect(x, y + 6, 126, 15, main)
  }
  path('M500 500V316A95 95 0 0 1 690 316V500Z', paper)
  path('M542 500V345A63 79 0 0 1 668 345V500Z', text)
  path('M542 419L658 357V500H542Z', pop)
  ctx.restore()
  type('01   /   SPACE', 35, 527, 21, main, 640)
  type(title, 30, 605, 76, text, 600, 635, 'left', serif)
  type(desc, 35, 676, 27, sub, 500, 629, 'left', serif)
  line(34, 715, 666, 715, text, 1.6)
  ;[
    ['${e(`午后，太阳越过屋脊，`,`The afternoon sun`)}', '${e(`一束斜光从拱门穿过，`,`filters through an arch`)}', '${e(`在台阶上缓缓移动。`,`and moves downstairs.`)}'],
    ['${e(`远处的海水映着天光，`,`The sea mirrors the sky.`)}', '${e(`屋里的人拉开窗帘，`,`Someone draws the`)}', '${e(`让风吹进来。`,`curtains to let air in.`)}'],
  ].forEach((col, i) => {
    col.forEach((str, k) => type(str, 35 + 324 * i, 752 + k * 40, 23, text, 450, 302, 'left', serif))
  })
}
function business({
  ctx,
  text,
  main,
  alt,
  warm,
  pop,
  paper,
  title,
  desc,
  light,
  sub,
  rect,
  dot,
  ring,
  line,
  type,
  logo,
}) {
  rect(0, 0, 690, 842, '#e6e5e3')
  function card(y, c) {
    ctx.save()
    ctx.shadowColor = '#00000029'
    ctx.shadowOffsetY = 8
    ctx.shadowBlur = 18
    rect(25, y, 640, 383, c, 4)
    ctx.restore()
  }
  card(25, main)
  ctx.save()
  rect(25, 25, 640, 383, main)
  ctx.clip()
  for (let i = 0; i < 12; i++) {
    const x = 420 + i * 22
    ring(x, 221, 137, alt, 11, Math.PI * 0.5, Math.PI * 1.5)
    ring(x, 221, 75, warm, 11, -Math.PI * 0.5, Math.PI * 0.5)
  }
  ctx.restore()
  const color = ink(main)
  logo(89, 98, 33, color)
  type(title, 59, 294, 48, color, 700, 265)
  type('S P A C E   S T U D I O', 62, 353, 17, color, 630, 260)
  card(434, paper)
  logo(85, 508, 28, main)
  type(title, 132, 509, 29, text, 700, 460)
  line(61, 573, 626, 573, text, 1.7)
  type(desc, 60, 628, 33, text, 630, 554)
  type('hello@space.example', 61, 727, 24, text, 550)
  type('${e(`上海市 · 静安区`,`Jingan · Shanghai`)}', 61, 769, 23, sub, 500)
  dot(563, 745, 30, main)
  dot(591, 745, 30, pop)
}
function menu({
  ctx,
  text,
  main,
  alt,
  warm,
  pop,
  paper,
  title,
  desc,
  light,
  serif,
  rect,
  dot,
  line,
  type,
  petal,
  path,
}) {
  rect(0, 0, 660, 850, tint(warm, paper, 0.79))
  rect(19, 19, 622, 812, null, 1, main)
  type('SEASONAL     •     TABLE', 330, 68, 21, main, 650, 465, 'center', serif)
  type(title, 330, 142, 77, text, 690, 489, 'center', serif)
  type(desc, 330, 213, 24, text, 500, 490, 'center')
  line(54, 258, 606, 258, main, 2.2)
  petal(73, 137, 28, pop)
  dot(73, 137, 8, warm)
  petal(587, 137, 28, pop)
  dot(587, 137, 8, warm)
  ;[
    ['${e(`01    /    前菜`,`01    /    Starters`)}', '${e(`炭烤杏鲍菇与松子`,`Grilled mushrooms`)}', '${e(`柚香番茄沙拉`,`Citrus tomato salad`)}', '32', '38'],
    ['${e(`02    /    主菜`,`02    /    Mains`)}', '${e(`迷迭香烤春鸡`,`Rosemary chicken`)}', '${e(`野菌时蔬烩饭`,`Wild mushroom risotto`)}', '88', '68'],
    ['${e(`03    /    甜品`,`03    /    Desserts`)}', '${e(`桂花米布丁`,`Rice pudding`)}', '${e(`柠檬芝士蛋糕`,`Lemon cheesecake`)}', '26', '36'],
  ].forEach(([name, a, b, pa, pb], i) => {
    const y = 301 + 153 * i
    type(name, 54, y, 24, main, 660)
    ;[a, b].forEach((v, j) => {
      const top = y + 46 + j * 47
      type(v, 54, top, 27, text, 550, 314, 'left', serif)
      for (let k = 0; k < 13; k++) dot(349 + k * 13, top + 5, 1.55, main)
      type('¥ ' + [pa, pb][j], 606, top, 27, text, 550, 90, 'right', serif)
    })
  })
  rect(20, 751, 620, 79, main)
  type('${e(`11:30  —  14:00     /     每周一店休`,`11:30  —  14:00     /     Closed Mondays`)}', 330, 791, 22, ink(main), 600, 510, 'center')
}
function slides({
  ctx,
  text,
  main,
  alt,
  warm,
  pop,
  paper,
  title,
  desc,
  sub,
  faint,
  light,
  rect,
  dot,
  ring,
  line,
  type,
  logo,
}) {
  rect(0, 0, 1120, 630, paper)
  logo(84, 62, 22, main)
  type('MOBILITY   /   06', 125, 65, 23, text, 680)
  type(desc, 1050, 65, 24, sub, 540, 535, 'right')
  line(62, 111, 1058, 111, faint, 2)
  type(title, 60, 194, 63, text, 760, 572)
  type('64%', 59, 327, 119, main, 740, 450)
  type('${e(`公共交通成为首选`,`Transit leads the way`)}', 65, 422, 37, text, 660, 517)
  type('${e(`地铁与公交合计占比，较上年增加 8 个百分点。`,`Bus and rail rose 8 points year over year.`)}', 65, 483, 25, sub, 500, 555)
  let start = -Math.PI / 2
  ctx.lineCap = 'butt'
  ;[0.64, 0.19, 0.11, 0.06].forEach((part, i) => {
    const end = start + Math.PI * 2 * part
    ring(851, 324, 139, [main, alt, pop, warm][i], 80, start + 0.014, end - 0.014)
    start = end
  })
  type('${e(`出行占比`,`Travel`)}', 851, 325, 30, text, 650, 160, 'center')
  ;['${e(`公共交通`,`Transit`)}', '${e(`私家车`,`Car`)}', '${e(`步行`,`Walk`)}', '${e(`其他`,`Other`)}'].forEach((label, i) => {
    const x = [634, 771, 886, 983][i]
    dot(x, 560, 10, [main, alt, pop, warm][i])
    type(label, x + 19, 561, 22, text, 500, 105)
  })
  type('${e(`示例数据   /   n = 1,200`,`Sample data   /   n = 1,200`)}', 65, 560, 21, sub)
}
`,ie=e=>String.raw`
function bindSwatch(i) {
  const roles = editableRoles(state),
    prior = roles[1],
    swap = roles.indexOf(i)
  if (swap >= 0) roles[swap] = prior
  roles[1] = i
  change({ roles, active: i })
}
const layoutName = () => layouts[layoutIndex][0]
function renderCurrent() {
  $('sceneName').textContent = layoutName()
  $('sceneN').textContent = layoutIndex + 1 + ' / ' + layouts.length
  renderLayout($('example'), layoutIndex)
  $('big').setAttribute('aria-label', '${e(`放大`,`Zoom`)}' + layoutName())
}
function stepScene(step) {
  layoutIndex = (layoutIndex + step + layouts.length) % layouts.length
  store()
  update()
  if ($('detail').open) paintDetail()
}
$('prevScene').onclick = () => stepScene(-1)
$('nextScene').onclick = () => stepScene(1)
function swipe(el) {
  let x, y
  el.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length !== 1) {
        x = null
        return
      }
      x = e.touches[0].clientX
      y = e.touches[0].clientY
    },
    { passive: true },
  )
  el.addEventListener(
    'touchend',
    (e) => {
      if (x == null || el.classList.contains('panned')) return
      const end = e.changedTouches[0],
        dx = end.clientX - x
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(end.clientY - y) * 1.4) stepScene(dx > 0 ? -1 : 1)
      x = null
    },
    { passive: true },
  )
}
swipe($('big'))
swipe($('detailView'))
function openLayouts() {
  sheet(
    '${e(`全部场景`,`All layouts`)}',
    '<button id="saveAll" class="soft">' + icon('download') + '${e(`保存总览图`,`Save overview`)}</button><div id="overview"></div>',
  )
  $('saveAll').onclick = boardOverview
  layouts.forEach(([name], i) => {
    const b = document.createElement('button'),
      c = document.createElement('canvas'),
      tile = document.createElement('div')
    renderLayout(c, i, state, 0.78)
    tile.append(c)
    b.append(tile)
    const label = document.createElement('span')
    label.textContent = name
    if (i === layoutIndex) label.insertAdjacentHTML('beforeend', icon('check'))
    b.append(label)
    b.onclick = () => {
      layoutIndex = i
      close()
      store()
      update()
    }
    $('overview').append(b)
  })
}
$('overviewBtn').onclick = openLayouts
function saveLayout() {
  const c = document.createElement('canvas')
  renderLayout(c, layoutIndex, state, Math.max(2, 1600 / layouts[layoutIndex][1]))
  download(c, layoutName() + '-' + (layoutIndex + 1))
}
$('saveScene').onclick = $('bigSave').onclick = saveLayout
function paintDetail() {
  $('detailName').textContent = layoutName()
  $('detailView').classList.remove('panned')
  $('magnify').textContent = '${e(`放大`,`Zoom`)}'
  renderLayout($('detailCanvas'), layoutIndex, state, 2)
}
$('openFull').onclick = $('big').onclick = () => {
  paintDetail()
  $('detail').showModal()
}
$('detail').onclose = () => document.body.append($('toast'))
$('bigClose').onclick = () => $('detail').close()
$('bigPrev').onclick = () => stepScene(-1)
$('bigNext').onclick = () => stepScene(1)
$('detail').onkeydown = (e) => {
  if (e.key === 'ArrowRight') stepScene(1)
  if (e.key === 'ArrowLeft') stepScene(-1)
  e.stopPropagation()
}
$('magnify').onclick = () => {
  const view = $('detailView'),
    enlarged = view.classList.toggle('panned')
  $('magnify').textContent = enlarged ? '${e(`适应屏幕`,`Fit`)}' : '${e(`放大`,`Zoom`)}'
  view.scrollTop = 0
  view.scrollLeft = 0
}
$('detailCanvas').onclick = () => $('magnify').click()
$('editWords').onclick = () => {
  const input = words(layoutIndex)
  sheet(
    '${e(`修改`,`Edit `)}' + layoutName() + '${e(`文案`,` text`)}',
    '<div class="proof"><canvas id="draftCanvas"></canvas></div><label>${e(`标题`,`Title`)}<input id="headline" type="text" maxlength="16"></label><label>${e(`副标题`,`Subtitle`)}<input id="tagline" type="text" maxlength="36"></label><div class="tools"><button class="soft" id="resetText">${e(`恢复示例`,`Reset`)}</button><button id="acceptText" class="dark">${e(`完成`,`Done`)}</button></div>',
  )
  const e1 = $('headline'),
    e2 = $('tagline')
  if (layoutIndex === 9) {
    e1.maxLength = 6
    e2.maxLength = 8
    e1.parentElement.firstChild.nodeValue = '${e(`题字`,`Title`)}'
    e2.parentElement.firstChild.nodeValue = '${e(`落款`,`Signature`)}'
  } else if (layoutIndex === 8) {
    e1.maxLength = 24
    e2.maxLength = 24
  }
  function result() {
    return { ...state.words, [layoutIndex]: [e1.value.trim(), e2.value.trim()] }
  }
  function refresh() {
    renderLayout($('draftCanvas'), layoutIndex, { ...state, words: result() }, 1)
    $('acceptText').disabled = !e1.value.trim()
  }
  e1.value = input[0]
  e2.value = input[1]
  e1.oninput = e2.oninput = refresh
  $('resetText').onclick = () => {
    e1.value = layouts[layoutIndex][3]
    e2.value = layouts[layoutIndex][4]
    refresh()
  }
  $('acceptText').onclick = () => {
    change({ words: result() })
    close()
  }
  refresh()
}
$('assign').onclick = () => {
  const roles = editableRoles(state)
  let current = 1
  sheet(
    '${e(`分配颜色`,`Roles`)}',
    '<div class="proof"><canvas id="draftCanvas"></canvas></div><div id="assignments"></div><div id="pigments"></div><div class="between"><small id="readability"></small><button id="autoRoles">${e(`恢复默认`,`Reset`)}</button></div><button id="useRoles" class="dark">${e(`完成`,`Done`)}</button>',
  )
  function show() {
    const draft = { ...state, roles }
    const resolved = roleMap(draft)
    renderLayout($('draftCanvas'), layoutIndex, draft, 1)
    $('assignments').replaceChildren()
    $('pigments').replaceChildren()
    roleLabels().forEach((name, i) => {
      const b = document.createElement('button'),
        chip = document.createElement('i')
      chip.style.background = pairValue(resolved[i])
      b.append(chip, name)
      b.setAttribute('aria-pressed', i === current)
      b.onclick = () => {
        current = i
        show()
      }
      $('assignments').append(b)
    })
    const available = [...state.colors.keys(), -1, -2]
    for (const i of available) {
      const c = pairValue(i)
      const b = colorButton(c, i, i === resolved[current], () => {
        roles[current] = i
        show()
      })
      b.setAttribute('aria-label', roleLabels()[current] + '${e(`用`,` uses `)}' + (i === -1 ? '${e(`纯白`,`White`)}' : i === -2 ? '${e(`纯黑`,`Black`)}' : c))
      $('pigments').append(b)
    }
    const value = ratio(pairValue(resolved[0]), pairValue(resolved[5]))
    $('readability').hidden = !!naturalRoles[layoutIndex]
    $('readability').textContent = '${e(`正文与底色  `,`Text on paper  `)}' + (Math.floor(value * 100) / 100).toFixed(2) + ' : 1'
    $('readability').style.color = value < 4.5 ? '#b1412a' : '#136151'
  }
  $('autoRoles').onclick = () => {
    roles.splice(0, 6, ...editableRoles({ colors: state.colors }))
    show()
  }
  $('useRoles').onclick = () => {
    change({ roles, active: roles[1] < 0 ? state.active : roles[1] })
    close()
  }
  show()
}

function boardOverview() {
  const canvas = document.createElement('canvas'),
    ctx = canvas.getContext('2d')
  const W = 2080,
    slot = 976,
    H = 5468
  canvas.width = W
  canvas.height = H
  ctx.fillStyle = '#f3f4f7'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#191b23'
  ctx.font = 'bold 58px system-ui'
  ctx.fillText('${e(`灵感配色`,`Palette`)}', 64, 105)
  ctx.font = '35px system-ui'
  ctx.fillText('${e(`应用场景`,`Layouts`)}', 64, 173)
  const section = 1536 / state.colors.length
  for (const [i, c] of state.colors.entries()) {
    ctx.fillStyle = c
    ctx.fillRect(480 + i * section, 54, section + 1, 136)
    ctx.fillStyle = ink(c)
    ctx.font = 'bold 33px monospace'
    ctx.fillText(c, 502 + i * section, 138, section - 35)
  }
  // Pair landscape layouts on row one. Keep the two prints together.
  const order = [0, 2, 1, 3, 4, 5, 6, 7, 8, 9]
  for (const [i, id] of order.entries()) {
    const [name, w, h] = layouts[id],
      x = 64 + (i % 2) * slot,
      y = [275, 1228, 2290, 3344, 4398][Math.floor(i / 2)]
    const maxH = i < 2 ? 777 : 895
    ctx.fillStyle = '#242631'
    ctx.font = '600 42px system-ui'
    ctx.fillText(name, x, y + 34)
    const k = Math.min((slot - 26) / w, maxH / h)
    const art = renderLayout(document.createElement('canvas'), id, state, k)
    ctx.fillStyle = '#e8eaf0'
    ctx.fillRect(x, y + 70, slot - 26, maxH)
    ctx.drawImage(
      art,
      Math.round(x + (slot - 26 - art.width) / 2),
      Math.round(y + 70 + (maxH - art.height) / 2),
    )
  }
  download(canvas, '${e(`应用场景总览`,`All layouts`)}')
}
`,ae=String.raw`
// Coastal print. Keep the composition intact when the user changes the caption or inks.
function coast({
  ctx,
  text: cliff,
  main: sea,
  alt: hills,
  warm: sky,
  pop: sun,
  paper,
  title,
  desc,
  rect,
  dot,
  line,
  path,
  type,
  serif,
}) {
  const light = tint(paper, '#fff6db', 0.7),
    dark = '#102638',
    letter = ink(sky)
  ctx.scale(2, 2)
  rect(0, 0, 360, 440, sky)
  type(desc, 22, 28, 11, letter, 650, 187, 'left', 'monospace')
  line(219, 28, 289, 28, letter)
  type('35° N', 305, 28, 11, letter, 550, 44)
  const chars = Array.from(title)
  if (chars.reduce((n, c) => n + (c.charCodeAt(0) > 127 ? 1 : 0.61), 0) > 12) {
    const cut = Math.ceil(chars.length / 2)
    type(chars.slice(0, cut).join(''), 19, 58, 26, letter, 700, 320, 'left', serif)
    type(chars.slice(cut).join(''), 19, 89, 26, letter, 700, 320, 'left', serif)
  } else type(title, 19, 77, 61, letter, 700, 320, 'left', serif)
  dot(244, 196, 73, sun)
  path('M304 155h56v4h-70zM201 174h-52l18 -3h56zM0 149h42l-11 -3H0ZM305 162h42l-7 2h-43Z', light + '88')
  path('M0 175L47 192L73 207L99 201L141 225L170 218L218 239L269 228L293 209L317 206L360 174V268H0', hills)
  path('M0 247L93 217L178 249L252 245L302 225L334 221L360 207V259H0', dark + '48')
  rect(0, 257, 360, 183, sea)
  line(0, 257, 360, 257, light, 2)
  for (let i = 0; i < 106; i++) {
    const y = 260 + ((i * 47) % 180),
      x = i % 3 ? (i * 137) % 360 : 233 + Math.sin(i) * (y - 210) * 0.38
    line(x, y, x + 4 + (i % 22), y, i % 3 ? light + '4a' : sun + 'e6', 1 + (i % 3))
  }
  path('M121 155q8 -1 12 5q2 -8 11 -10M149 138q5 0 8 4q3 -6 8 -6M109 133q6 1 9 5q2 -6 8 -7', null, dark, 2.3)
  path('M0 267Q101 251 164 306L199 329L109 352L45 414H0', light)
  path(
    'M0 215L41 230L63 224L110 241L125 281L158 294L172 316L191 324L138 332L115 353L57 369L23 394L0 387Z',
    cliff,
  )
  path('M0 226L74 244L81 292L103 315L27 342L0 364ZM110 245L118 298L158 316L125 280Z', dark + '73')
  ctx.save()
  ctx.translate(60, 155)
  path('M-9 80L-3 25H14L20 84Z', light, dark, 2)
  path('M-5 40L16 46L18 61L-7 55Z', sun)
  path('M-3 10H14V24H-3Z', light, dark, 2)
  path('M5 0V-8M-7 10L5 0L18 10ZM-7 24H18V28H-7Z', dark, dark, 2)
  path('M5 32v5M5 66v9M-10 23V18H21V23', null, dark, 2)
  path('M20 74H45V89H20Z', light, dark, 2)
  path('M16 74L26 64H40L49 74Z', sun, dark, 2)
  ctx.restore()
  ctx.save()
  ctx.translate(280, 311)
  path('M0 0H-29Q-7 -23 0 -58ZM5 -2V-43L21 -2Z', light, dark, 0.6)
  path('M-33 3H24L16 10H-25Z', dark)
  path('M-17 14H17M-10 18H6', null, light, 1)
  ctx.restore()
  path('M0 350L36 346L85 360L117 388L147 393L189 428L257 440H0', cliff)
  path('M0 365L51 374L81 405L158 440H0', dark + '66')
  path('M182 336l-37 3 -24 18 27 -15zM38 355l33 3 32 24 -35 -21zM0 262l30 6 -6 -5z', light + 'b3')
  path('M21 411q6 -7 12 0t12 0t12 0t12 0M21 417q6 -7 12 0t12 0t12 0t12 0', null, light, 2)
}

const lerp = (a, b, t) => a + (b - a) * t
const tau = Math.PI * 2,
  { sin, cos } = Math
function seeded(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
function interpolatePoint(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]
}
function cubic(a, b, c, d, t) {
  return interpolatePoint(
    interpolatePoint(interpolatePoint(a, b, t), interpolatePoint(b, c, t), t),
    interpolatePoint(interpolatePoint(b, c, t), interpolatePoint(c, d, t), t),
    t,
  )
}
function spline(data, t) {
  const s = Math.min(0.999999, Math.max(0, t)) * (data.length - 1),
    i = Math.floor(s),
    u = s - i
  const [a, b, c, d] = [
    data[Math.max(0, i - 1)],
    data[i],
    data[i + 1],
    data[Math.min(i + 2, data.length - 1)],
  ]
  return b.map(
    (v, j) =>
      v +
      (u / 2) * (c[j] - a[j] + u * (2 * a[j] - 5 * v + 4 * c[j] - d[j] + u * (3 * (v - c[j]) + d[j] - a[j]))),
  )
}
// A fixed seed keeps the ink, scales and surface grain in place when colors change.
function koiPrint(canvas, model, w = 900, h = 1200, quality = 1) {
  const ctx = canvas.getContext('2d', { alpha: false })
  canvas.width = Math.round(w * quality)
  canvas.height = Math.round(h * quality)
  ctx.scale(quality, quality)
  const mix = tint,
    luminance = lum
  const random = seeded(739),
    rand = (a, b) => lerp(a, b, random())
  const [water, leaf, red, gold, paper] = model.inks
  const night = '#091728',
    cotton = tint(model.base, '#fffaf0', 0.72),
    deep = mix(water, night, 0.57)
  const milk = mix(paper, cotton, 0.19),
    glow = mix(gold, paper, 0.43)
  const pearl = mix(milk, cotton, 0.49),
    shadow = mix(deep, night, 0.48)
  const wave = mix(leaf, paper, 0.31)
  const lightPool = luminance(water) > 0.36
  const edgeInk = lightPool ? deep : glow
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  function paint(c, o = 1) {
    ctx.fillStyle = c
    ctx.globalAlpha = o
    ctx.fill()
    ctx.globalAlpha = 1
  }
  function trace(c, b = 1, o = 1) {
    ctx.strokeStyle = c
    ctx.lineWidth = b
    ctx.globalAlpha = o
    ctx.stroke()
    ctx.globalAlpha = 1
  }
  function path(ps) {
    ctx.beginPath()
    ctx.moveTo(...ps[0])
    for (let i = 1; i < ps.length; i++) ctx.lineTo(...ps[i])
  }
  function line(ps, c, b, o) {
    path(ps)
    trace(c, b, o)
  }
  function poly(ps, c, o = 1) {
    path(ps)
    ctx.closePath()
    paint(c, o)
  }
  function circle(x, y, r, c, o = 1) {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, tau)
    paint(c, o)
  }
  function arc(x, y, r, a, b, c, width, opacity, ratio = 1) {
    ctx.beginPath()
    ctx.ellipse(x, y, r, r * ratio, 0, a, b)
    trace(c, width, opacity)
  }
  function gradient(x, y, X, Y, ...colors) {
    const g = ctx.createLinearGradient(x, y, X, Y)
    colors.forEach((z, i) => g.addColorStop(i / (colors.length - 1), z))
    return g
  }
  function star(x, y, r, c, o = 1) {
    ctx.beginPath()
    ctx.moveTo(x, y - r * 1.5)
    ctx.quadraticCurveTo(x + 1, y - 1, x + r, y)
    ctx.quadraticCurveTo(x + 1, y + 1, x, y + r * 1.5)
    ctx.quadraticCurveTo(x - 1, y + 1, x - r, y)
    ctx.quadraticCurveTo(x - 1, y - 1, x, y - r * 1.5)
    paint(c, o)
  }
  // The layout grows at the edges, keeping the moon round.
  const k = Math.min(1.065, h / 1170),
    oy = (h - 1200 * k) / 2
  ctx.fillStyle = gradient(
    0,
    0,
    w * 0.26,
    h,
    mix(water, night, 0.18),
    water,
    mix(water, leaf, 0.35),
    water,
    deep,
  )
  ctx.fillRect(0, 0, w, h)
  ctx.save()
  ctx.translate(450, oy)
  ctx.scale(k, k)
  ctx.translate(-450, 0)
  const moon = [543, 348, 254]
  // Curving, broken woodcut lines in the water.
  function current(x, y, r, n, rot, flatten) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(rot)
    for (let i = 0; i < n; i++) {
      const rad = r + i * 7.5 + sin(i * 0.6) * 4
      arc(0, 0, rad, -Math.PI, Math.PI, wave, i % 8 === 0 ? 2 : 1.1, rand(0.09, 0.29), flatten)
    }
    ctx.restore()
  }
  current(852, 28, 201, 24, -0.2, 1)
  current(1, 710, 191, 19, 0.37, 1.2)
  current(812, 1142, 205, 21, 0.32, 1.18)
  current(137, 1349, 240, 34, -0.2, 1.1)
  current(-133, -172, 197, 31, -0.46, 0.75)
  const [mx, my, mr] = moon
  for (const r of [mr + 16, mr + 29, mr + 54])
    arc(mx, my, r, -2.76, -0.55, glow, 1.6, r === mr + 16 ? 0.66 : 0.34)
  circle(mx, my, mr, gradient(mx, my - mr, mx, my + mr, pearl, milk, mix(paper, gold, 0.67)))
  arc(mx, my, mr, 0, tau, milk, 2, 0.95)
  ctx.save()
  ctx.beginPath()
  ctx.arc(mx, my, mr, 0, tau)
  ctx.clip()
  for (let i = 0; i < 4100; i++) {
    const x = rand(mx - mr, mx + mr),
      y = rand(my - mr, my + mr)
    if (sin(y * 0.041 + x * 0.023) + cos(y * 0.029 - x * 0.043) + cos(y * 0.082) < 0.58) continue
    circle(x, y, rand(0.5, 3.6), gold, rand(0.05, 0.22))
  }
  ctx.restore()
  function streak(x, y, r, c, o) {
    ctx.beginPath()
    ctx.moveTo(x - r, y)
    ctx.bezierCurveTo(x - r * 0.24, y - 1, x - r * 0.24, y - 6, x, y - 5)
    ctx.bezierCurveTo(x + r * 0.12, y - 4, x + r * 0.4, y - 2, x + r, y)
    ctx.bezierCurveTo(x + r * 0.25, y + 1, x - r * 0.4, y + 6, x - r, y)
    paint(c, o)
  }
  for (const [x, y, b] of [
    [681, 210, 162],
    [756, 235, 192],
    [342, 282, 84],
    [806, 288, 112],
    [253, 293, 32],
    [565, 513, 220],
    [360, 554, 140],
    [408, 573, 118],
  ]) {
    streak(x, y, b, milk, 0.62)
    streak(x - 30, y + 11, b * 0.65, gold, 0.34)
  }
  for (let i = 0; i < 260; i++) {
    const x = rand(0, 900),
      y = rand(60, 1180)
    if (Math.hypot(x - mx, y - my) < mr || (x < 220 && y < 390)) continue
    const len = rand(3, 32) * (1 + 0.4 * sin(y * 0.03))
    line(
      [
        [x, y],
        [x + len, y - 0.6],
      ],
      i % 4 === 0 ? gold : wave,
      rand(0.7, 2.1),
      rand(0.1, 0.33),
    )
  }
  function rings(x, y, r) {
    for (const t of [0.42, 0.63, 1, 1.08, 1.45]) {
      arc(x, y, r * t, 0.2, 2.82, wave, 1.7, 0.52, 0.48)
      arc(x, y, r * t, 3.1, 5.92, wave, 1.3, 0.42, 0.48)
      arc(x, y, r * t, 1.6, 2.1, glow, 2.2, 0.57, 0.48)
    }
  }
  rings(370, 445, 105)
  rings(569, 782, 128)
  rings(795, 627, 58)
  rings(122, 997, 105)
  // Water lily pads. Each leaf has its own notch and fan of veins.
  function pad(x, y, r, a, d, flat = 0.78) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(a)
    ctx.scale(1, flat)
    let fill = mix(leaf, deep, d)
    const rim = (v) => {
      const u = r * (1 + sin(7 * v) * 0.018 + cos(13 * v) * 0.008 + 0.04 * cos(3 * v))
      return [u * cos(v), u * sin(v)]
    }
    const pts = [[r * 0.05, 0]]
    for (let i = 0; i <= 160; i++) pts.push(rim(0.16 + (i / 160) * (tau - 0.34)))
    ctx.save()
    ctx.translate(2, 12)
    poly(pts, shadow, 0.42)
    ctx.restore()
    poly(pts, gradient(-r, -r, r, r, mix(fill, gold, 0.19), fill, mix(fill, deep, 0.44)))
    trace(mix(fill, milk, 0.34), 1.8, 0.74)
    ctx.save()
    ctx.clip()
    for (let i = 0; i < 21; i++) {
      const v = 0.15 + i * 0.296,
        tip = rim(v),
        x0 = rand(-0.04, 0.12) * r
      ctx.beginPath()
      ctx.moveTo(r * 0.06, 0)
      ctx.quadraticCurveTo(tip[0] * 0.66 + x0, tip[1] * 0.55, tip[0], tip[1])
      trace(mix(milk, leaf, 0.55), i % 2 === 0 ? 1.8 : 0.95, 0.4)
      for (let j = 1; j < 5; j++) {
        let p = interpolatePoint([r * 0.06, 0], tip, j * 0.175),
          q = interpolatePoint([r * 0.06, 0], rim(v + 0.12), j * 0.175 + 0.16)
        line([p, q], milk, 0.94, 0.2)
      }
    }
    for (let i = 0; i < 170; i++) circle(rand(-r, r), rand(-r, r), rand(0.4, 2.2), milk, rand(0.05, 0.29))
    ctx.restore()
    circle(0.06 * r, 0, r * 0.033, glow, 0.87)
    ctx.restore()
  }
  pad(879, 8, 192, 1.96, 0.39)
  pad(777, 57, 105, 2.8, 0.09, 0.84)
  pad(915, 185, 131, 2.28, 0.12)
  pad(827, 308, 55, 1.79, 0.23)
  pad(92, 1154, 204, -1.1, 0.37)
  pad(-40, 946, 153, -0.12, 0.15)
  pad(216, 1008, 111, -0.36, 0.04)
  pad(68, 1049, 95, -0.72, 0.29)
  pad(307, 1210, 149, -1.66, 0.18)
  pad(890, 1086, 122, -2.8, 0.4)
  // A fin is a fan of curved rays. Each row describes one cubic from root to tip.
  function silk(rays, tint, base) {
    const strands = []
    for (let i = 0; i <= 44; i++) {
      const v = i / 44
      const c = spline(rays, v)
      const end = [c[6] + 2.8 * sin(i * 1.45), c[7] + 2.8 * cos(i * 1.47)]
      const row = []
      for (let j = 0; j <= 24; j++) row.push(cubic(c.slice(0, 2), c.slice(2, 4), c.slice(4, 6), end, j / 24))
      strands.push(row)
    }
    const [x, y] = strands[22][0],
      [u, v] = strands[22][24]
    const outline = [...strands[0], ...strands.map((a) => a[24]), ...strands[44].slice().reverse()]
    poly(outline, gradient(x, y, u, v, base, tint, mix(tint, milk, 0.7)), 0.82)
    trace(mix(tint, deep, 0.34), 2, 0.63)
    for (let i = 0; i < 45; i++) {
      line(strands[i], i % 2 === 0 ? pearl : mix(base, deep, 0.57), i % 4 === 0 ? 2.3 : 1.1, rand(0.2, 0.64))
    }
    line(strands[0], pearl, 3, 0.9)
    line(strands[44], glow, 2, 0.88)
  }
  function koi(spine, isRed, tail) {
    const body = isRed ? red : milk
    const edge = isRed ? mix(red, shadow, 0.44) : mix(gold, deep, 0.42)

    const finColor = isRed ? mix(red, gold, 0.45) : mix(milk, gold, 0.44)
    function at(t, q = 0) {
      const [x, y, r] = spline(spine, t)
      const [x1, y1] = spline(spine, t - 0.001),
        [x2, y2] = spline(spine, t + 0.001)
      const a = Math.atan2(y2 - y1, x2 - x1)
      return [x + q * r * sin(a), y - q * r * cos(a)]
    }
    const shape = []
    for (let i = 0; i <= 120; i++) shape.push(at(i / 120, 1))
    for (let i = 120; i >= 0; i--) shape.push(at(i / 120, -1))
    ctx.save()
    ctx.translate(4, 17)
    poly(shape, shadow, 0.47)
    ctx.restore()
    for (const rays of tail) silk(rays, finColor, body)
    for (const side of [-1, 1]) {
      for (const [t, size] of [
        [0.32, 0.91],
        [0.67, 0.48],
      ]) {
        const p = at(t, side * 0.74),
          c = at(t + 0.025, side * 0.74)
        const a = Math.atan2(c[1] - p[1], c[0] - p[0])
        ctx.save()
        ctx.translate(...p)
        ctx.rotate(a)
        ctx.scale(size * (isRed ? 0.83 : 1), -side * size * (isRed ? 0.82 : 1))
        silk(
          [
            [-21, 1, -32, 50, 5, 131, 91, 145],
            [-13, 0, -16, 60, 37, 134, 105, 140],
            [0, 0, 10, 64, 71, 127, 114, 117],
            [22, 0, 62, 76, 102, 83, 109, 79],
            [32, 0, 65, 38, 86, 59, 92, 49],
            [38, 0, 68, 34, 78, 31, 86, 26],
          ],
          finColor,
          baseTint(body),
        )
        ctx.restore()
      }
    }
    function baseTint(c) {
      return mix(c, gold, 0.32)
    }
    poly(shape, body)
    trace(edge, 2.3, 0.8)
    ctx.save()
    ctx.clip()
    function patch(t, q, len, b, c) {
      const a = rand(0, 6),
        ps = []
      for (let j = 0; j < 80; j++) {
        const theta = (tau * j) / 80,
          f = 1 + 0.115 * sin(theta * 4 + a) + 0.056 * sin(theta * 9 + a * 4) + 0.028 * cos(theta * 13)
        ps.push(at(t + len * f * cos(theta), q + b * f * sin(theta)))
      }
      poly(ps, c)
    }
    if (!isRed) {
      circle(...at(0.166, 0), 32, red)
      patch(0.182, 0.15, 0.062, 0.49, red)
      patch(0.356, 0.69, 0.085, 0.87, red)
      patch(0.438, -0.72, 0.072, 0.63, red)
      patch(0.536, 0.14, 0.098, 0.67, red)
      patch(0.74, -0.44, 0.074, 0.84, red)
      patch(0.831, 0.76, 0.078, 0.88, red)
      patch(0.94, -0.24, 0.042, 0.56, red)
      for (const [s, x] of [
        [0.31, -0.45],
        [0.476, 0.65],
        [0.655, 0.35],
        [0.76, 0.66],
        [0.86, -0.6],
      ]) {
        patch(s, x, 0.028, 0.29, deep)
        patch(s + 0.031, x - 0.25, 0.013, 0.16, deep)
      }
    } else {
      patch(0.192, 0.98, 0.077, 0.39, milk)
      patch(0.3, -0.83, 0.112, 0.5, milk)
      patch(0.43, 0.73, 0.086, 0.57, milk)
      patch(0.55, -0.74, 0.067, 0.66, milk)
      patch(0.715, 0.71, 0.083, 0.49, milk)
      patch(0.84, -0.55, 0.062, 0.74, milk)
      patch(0.932, 0.4, 0.053, 0.8, milk)
    }
    // Side shading follows the spine instead of the bounding box.
    for (let n = -35; n < 35; n++) {
      const q = n / 35,
        v = Math.abs(q)
      const a = [],
        b = []
      for (let j = 0; j <= 80; j++) {
        a.push(at(j / 80, q))
        b.push(at(j / 80, q + 0.031))
      }
      poly(
        [...a, ...b.reverse()],
        v > 0.56 ? shadow : pearl,
        v > 0.56 ? (v - 0.56) ** 1.65 * 1.1 : 0.15 * (0.56 - v),
      )
    }
    for (let row = 0; row < 26; row++) {
      const t = 0.308 + row * 0.025
      for (let j = -5; j < 5; j++) {
        const q = (j + (row % 2) * 0.5) * 0.234
        if (Math.abs(q) > 1.1) continue
        const lf = at(t, q - 0.114),
          rt = at(t, q + 0.114),
          mid = at(t + 0.028, q)
        ctx.beginPath()
        ctx.moveTo(...lf)
        ctx.quadraticCurveTo(...mid, ...rt)
        trace(edge, 1.8, rand(0.18, 0.47))
        ctx.beginPath()
        ctx.moveTo(...at(t - 0.002, q - 0.1))
        ctx.quadraticCurveTo(...at(t + 0.023, q), ...at(t - 0.002, q + 0.1))
        trace(pearl, 1.45, rand(0.2, 0.58))
        if (random() > 0.74) circle(...at(t + 0.006, q), 1.65, gold, 0.86)
      }
    }
    for (let i = 0; i < 510; i++) {
      const p = at(rand(0.045, 0.94), rand(-1, 1))
      circle(...p, rand(0.42, 1.9), random() > 0.49 ? pearl : edge, rand(0.08, 0.43))
    }
    ctx.restore()
    const ridge = [
      at(0.39, 0),
      at(0.48, -0.08),
      at(0.63, -0.1),
      at(0.76, 0.01),
      at(0.875, 0.035),
      at(0.74, 0.17),
      at(0.63, 0.16),
      at(0.5, 0.063),
    ]
    poly(ridge, mix(pearl, gold, 0.18), 0.47)
    trace(pearl, 1.8, 0.93)
    for (let i = 0; i < 15; i++) {
      const t = 0.44 + i * 0.023
      line([at(t, -0.036), at(t + 0.053, 0.138)], edge, 1.2, 0.38)
    }
    for (const side of [-1, 1]) {
      const eye = at(0.153, side * 0.89)
      circle(...eye, 10, shadow)
      circle(...eye, 8, glow)
      circle(...eye, 6, night)
      circle(eye[0] - 2, eye[1] - 1.5, 2.25, cotton)
      const gill = at(0.253, side * 0.94)
      ctx.beginPath()
      ctx.moveTo(...at(0.29, side * 0.42))
      ctx.quadraticCurveTo(...at(0.285, side * 0.91), ...gill)
      trace(edge, 2.5, 0.84)
      ctx.beginPath()
      ctx.moveTo(...at(0.282, side * 0.42))
      ctx.quadraticCurveTo(...at(0.274, side * 0.91), ...gill)
      trace(milk, 2.5, 0.7)
      const p = at(0.066, side * 0.75),
        b = at(0.115, side * 1.45),
        c = at(0.01, side * 2.8)
      ctx.beginPath()
      ctx.moveTo(...p)
      ctx.quadraticCurveTo(...c, ...b)
      trace(glow, 3.3, 0.94)
      circle(...at(0.071, side * 0.27), 2.8, edge, 0.88)
    }
    ctx.beginPath()
    ctx.moveTo(...at(0.03, -0.74))
    ctx.quadraticCurveTo(...at(0.057, 0), ...at(0.03, 0.74))
    trace(edge, 2.5, 0.93)
  }
  koi(
    [
      [315, 397, 4],
      [324, 380, 27],
      [351, 351, 52],
      [392, 326, 70],
      [450, 313, 78],
      [521, 316, 84],
      [588, 345, 80],
      [646, 397, 73],
      [684, 460, 61],
      [705, 531, 47],
      [706, 599, 31],
      [698, 657, 18],
    ],
    false,
    [
      [
        [681, 642, 670, 765, 505, 839, 543, 1055],
        [688, 642, 671, 794, 528, 846, 572, 1006],
        [693, 645, 688, 783, 583, 830, 605, 959],
        [698, 648, 688, 766, 615, 813, 634, 896],
        [702, 650, 682, 762, 683, 790, 664, 854],
        [709, 651, 691, 751, 694, 760, 689, 814],
      ],
      [
        [697, 642, 669, 775, 767, 849, 694, 945],
        [702, 645, 682, 774, 805, 887, 714, 987],
        [706, 643, 694, 762, 830, 817, 767, 915],
        [711, 643, 691, 774, 825, 768, 814, 854],
        [713, 646, 695, 744, 811, 775, 852, 822],
      ],
    ],
  )
  koi(
    [
      [501, 728, 5],
      [492, 745, 24],
      [471, 771, 42],
      [438, 798, 53],
      [393, 812, 63],
      [344, 813, 66],
      [288, 794, 64],
      [247, 752, 57],
      [225, 702, 43],
      [221, 654, 29],
      [228, 602, 16],
    ],
    true,
    [
      [
        [213, 618, 215, 520, 130, 539, 107, 394],
        [220, 617, 225, 520, 156, 473, 144, 412],
        [228, 619, 230, 506, 178, 450, 197, 419],
        [235, 616, 252, 531, 189, 488, 213, 462],
        [241, 615, 269, 535, 236, 484, 268, 448],
      ],
      [
        [213, 607, 209, 561, 104, 661, 21, 542],
        [217, 612, 185, 554, 85, 604, 30, 480],
        [226, 613, 187, 551, 98, 550, 57, 480],
        [231, 608, 191, 543, 127, 564, 98, 508],
        [235, 609, 197, 547, 175, 555, 153, 542],
      ],
    ],
  )
  function lotus(x, y, r, angle) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    ctx.scale(r / 100, r / 100)
    for (let i = 0; i < 15; i++) {
      const j = i < 8 ? (i * tau) / 8 : ((i - 8) * tau) / 7 + 0.31
      ctx.save()
      ctx.rotate(j)
      const size = i < 8 ? rand(89, 115) : rand(62, 84)
      ctx.beginPath()
      ctx.moveTo(0, 3)
      ctx.bezierCurveTo(-36, -17, -22, -size * 0.64, 0, -size)
      ctx.bezierCurveTo(10, -size * 0.74, 39, -size * 0.31, 0, 3)
      paint(gradient(0, 0, 0, -size, mix(red, paper, 0.6), milk, pearl))
      trace(glow, 1.7, 0.9)
      for (let k = -2; k <= 2; k++) {
        ctx.beginPath()
        ctx.moveTo(0, -4)
        ctx.quadraticCurveTo(k * 11, -size * 0.5, 0, -size * 0.9)
        trace(red, 0.97, 0.28)
      }
      ctx.restore()
    }
    circle(0, 0, 17, gold)
    for (let i = 0; i < 23; i++) {
      const u = i * 2.4,
        r = rand(17, 33)
      line(
        [
          [0, 0],
          [cos(u) * r, sin(u) * r],
        ],
        gold,
        1.5,
        1,
      )
      circle(cos(u) * r, sin(u) * r, 3, mix(red, gold, 0.65))
    }
    ctx.restore()
  }
  lotus(117, 936, 83, -0.2)
  lotus(828, 174, 52, 0.4)
  for (const [x, y] of [
    [289, 425],
    [260, 462],
    [314, 455],
    [555, 708],
    [603, 696],
    [527, 672],
    [591, 652],
    [436, 962],
    [727, 301],
  ]) {
    const r = rand(4, 14)
    arc(x, y, r, 0, tau, milk, 1.8, 0.74)
    arc(x, y, r * 0.7, 3.6, 4.65, milk, 2.2, 0.85)
  }
  for (const [x, y, r] of [
    [356, 132, 11],
    [247, 371, 6],
    [506, 603, 13],
    [472, 627, 5],
    [377, 529, 7],
    [145, 710, 10],
    [164, 691, 5],
    [824, 733, 8],
    [82, 804, 7],
    [400, 1042, 10],
    [622, 1073, 6],
    [725, 108, 5],
    [482, 68, 6],
  ]) {
    star(x, y, r, edgeInk)
  }
  for (let i = 0; i < 410; i++) {
    const t = rand(0, tau),
      r = rand(352, 495),
      x = 444 + cos(t) * r,
      y = 602 + sin(t) * r * 1.26
    if (x < 254 && y < 393) continue
    const size = rand(0.8, 4)
    if (i % 4 === 0)
      poly(
        [
          [x - size, y],
          [x, y - size * 1.8],
          [x + size, y],
          [x, y + size],
        ],
        glow,
        rand(0.5, 0.96),
      )
    else circle(x, y, size * 0.67, glow, rand(0.3, 0.93))
  }
  ctx.restore()
  // A personal inscription set in vertical type and a small carved fish seal.
  const factor = k,
    left = 450 + (122 - 450) * k
  const titleInk = luminance(mix(water, night, 0.13)) > 0.2 ? night : mix(pearl, cotton, 0.7)
  const letters = Array.from(model.title),
    sig = Array.from(model.signature)
  const fs = Math.min(109, 215 / Math.max(1, letters.length)) * factor
  const top = oy + 75 * k
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = titleInk
  ctx.font = 'bold ' + fs + 'px "Songti SC", "Noto Serif CJK SC", SimSun, serif'
  letters.forEach((c, i) => ctx.fillText(c, left, top + fs * (0.54 + i * 1.1)))
  const stampY = top + fs * (letters.length * 1.1) + 12 * k
  ctx.save()
  ctx.translate(left - 24 * k, stampY)
  ctx.scale(0.95 * k, 0.95 * k)
  ctx.fillStyle = luminance(red) > 0.52 ? mix(red, night, 0.52) : red
  ctx.fillRect(0, 0, 52, 52)
  ctx.strokeStyle = cotton
  ctx.lineWidth = 2
  ctx.strokeRect(4, 4, 44, 44)
  ctx.beginPath()
  ctx.moveTo(12, 20)
  ctx.quadraticCurveTo(25, 7, 40, 31)
  ctx.quadraticCurveTo(23, 43, 12, 20)
  ctx.moveTo(12, 20)
  ctx.lineTo(10, 31)
  ctx.lineTo(22, 33)
  ctx.moveTo(39, 31)
  ctx.lineTo(42, 19)
  ctx.lineTo(30, 17)
  trace(cotton, 2.6)
  circle(20, 20, 2.4, cotton)
  circle(32, 31, 2.4, cotton)
  ctx.restore()
  if (sig.length) {
    const size = Math.min(27, 184 / sig.length) * factor
    ctx.font = '500 ' + size + 'px "Songti SC", "Noto Serif CJK SC", serif'
    ctx.fillStyle = titleInk
    const sx = left + fs * 0.64 + 29 * k
    sig.forEach((c, i) => ctx.fillText(c, sx, top + size * (0.89 + i * 1.35)))
    const y = top + size * (0.91 + sig.length * 1.35)
    line(
      [
        [sx, y],
        [sx, y + 45 * factor],
      ],
      titleInk,
      1.6,
      0.7,
    )
    star(sx, y + 57 * factor, 5.8, titleInk)
  }
  if (quality > 0.5) {
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height),
      a = pixels.data
    for (let i = 0; i < a.length; i += 4) {
      const g = (random() + random() + random() - 1.5) * 15
      a[i] += g
      a[i + 1] += g
      a[i + 2] += g
    }
    ctx.putImageData(pixels, 0, 0)
  }
}
`;function oe(e){return{html:U(e),css:G(e),js:[K(e),ne(e),q(e),J(e),Y(e),X(e),Z(e),re(e),ie(e),ae,`restore()
syncPicker()
showPanel('preview')
if (!memoryOK) say('${e(`无法读取收藏，仍可调色和导出`,`Cannot read library. Editing and export are still available.`)}')`].join(`
`),test:`pocketTest.expectVisible('#example')
pocketTest.click('#export')
pocketTest.expectText('#heading', '${e(`导出配色`,`Export palette`)}')
pocketTest.click('#close')
pocketTest.expectVisible('#sceneName')`}}function se(e){let t=[],n=[],r=[];function i(r,i,a){n=[],t.push({id:r,name:e(i,a),steps:n})}function a(t,i){r=[],n.push({cue:e(t,i),marks:r})}function o(e,t,n){r.push({color:e,width:t,points:n})}function s(e,t){r.push({color:e,width:3.5,points:t,fill:!0})}function c(e,t,n,r,i=0){return Array.from({length:30},(a,o)=>{let s=o*Math.PI/15,c=n*Math.cos(s),l=r*Math.sin(s);return[e+c*Math.cos(i)-l*Math.sin(i),t+c*Math.sin(i)+l*Math.cos(i)]})}let l=`#fff8e7`,u=`#263d4d`,d=`#356cb3`,f=`#9abecb`,p=`#256752`,m=`#87a45e`,h=`#b95045`,g=`#eb703a`,_=`#f3b449`;function v(e,t,n,r){let i=t[0]-e[0],a=t[1]-e[1],c=Math.hypot(i,a),l=(t,n)=>[e[0]+i*t-a/c*n,e[1]+a*t+i/c*n];s(r?m:p,[e,l(.28,n*.7),l(.58,n),l(.83,n*.55),t,l(.73,-n*.65),l(.42,-n*.8),l(.18,-n*.5)]);let u=r?p:m;o(u,1.2,[l(.04,0),l(.4,1),l(.73,.7)]),n>=8&&(o(u,1,[l(.29,1),l(.45,n*.55)]),o(u,1,[l(.46,1),l(.63,-n*.35)]))}function y(e,t,n){let r=(r,i)=>[e+n*r,t+n*i];s(g,[[-.15,-.86],[-.55,-.9],[-.83,-.68],[-1,-.23],[-.97,.29],[-.75,.7],[-.33,.96],[.15,1],[.65,.84],[.96,.44],[1,-.12],[.85,-.58],[.48,-.86],[.15,-.9]].map(([e,t])=>r(e,t))),o(h,3,[r(.89,.13),r(.84,.41),r(.61,.67),r(.31,.82),r(.06,.84)]),o(_,3.5,[r(-.73,-.18),r(-.65,-.39),r(-.45,-.57)]),o(_,1.5,[r(-.8,.08),r(-.79,.01)]),o(p,2.4,[r(-.33,-.83),r(-.04,-.78),r(.04,-1.04),r(.02,-.8),r(.23,-.66)]);for(let[e,t]of[[.43,.47],[.57,.28],[.22,.61]])o(h,1.5,[r(e,t)])}function b(e,t){let n=Array.from({length:5},(n,r)=>{let i=(r/5-.25)*Math.PI*2;return[e+4.5*Math.cos(i),t+4.5*Math.sin(i)]});for(let[r,i]of n)o(f,6,[[r,i],[e,t]]);for(let[r,i]of n)o(l,4,[[r,i-.6],[e,t]]);o(_,4,[[e,t]]),o(h,1.2,[[e+1,t]])}i(`citrus`,`柑橘花枝`,`Citrus still life`),a(`交叉几道白线，画出桌布`,`Cross pale lines over the tablecloth`),s(f,[[4,216],[77,201],[241,211],[250,225],[181,244],[18,234]]);for(let e of[18,48,78,108,138,168,198])o(l,1.8,[[e,216-9*Math.sin(e/80)],[e+28,233+5*Math.sin(e/80)]]);o(l,2,[[13,224],[87,210],[232,219]]),o(l,1.3,[[31,232],[96,219],[217,227]]),s(d,[[81,218],[126,211],[176,212],[193,217],[163,222],[108,223]]),a(`顺着枝条添上尖叶`,`Follow the branches with pointed leaves`),o(p,3.8,[[125,156],[117,134],[104,112],[91,91],[69,66],[43,53]]),o(p,3.3,[[129,151],[132,122],[141,95],[153,71],[161,45],[175,26]]),o(p,2.7,[[138,104],[161,90],[181,73],[203,66]]),o(p,2.5,[[149,79],[142,62],[138,48],[124,32]]),o(p,2.2,[[99,104],[77,97],[64,85],[62,71]]),v([66,68],[25,50],8,!1),v([88,88],[75,39],10,!0),v([97,105],[52,112],9,!1),v([113,130],[71,135],7,!0),v([153,68],[185,28],9.5,!1),v([161,45],[156,14],6,!0),v([178,76],[220,52],8,!1),v([150,98],[175,122],7,!0),v([141,60],[109,28],7.5,!1),a(`点上白花，叠出果实的明暗`,`Dot in blossoms and shade the fruit`),o(p,1.8,[[59,61],[49,53],[47,42],[43,36]]),b(43,35),o(p,1.8,[[193,68],[207,66],[217,72]]),b(219,73),y(61,83,20),y(128,52,15),y(184,94,23),a(`画出蓝壶，留出把手的空隙`,`Shape the jug around its open handle`),o(u,9,[[155,158],[168,151],[179,151],[185,157],[186,170],[181,184],[171,193],[159,194]]),o(d,6,[[156,157],[168,151],[178,151],[184,157],[185,169],[180,182],[169,191],[159,192]]),s(d,[[88,141],[112,146],[152,143],[160,146],[155,159],[160,172],[167,188],[167,200],[163,210],[153,218],[109,218],[99,213],[94,204],[92,191],[96,173],[99,159]]),s(f,[[89,142],[110,146],[152,143],[156,146],[151,150],[108,153],[98,149]]),o(u,2.5,[[91,142],[109,147],[128,147],[154,144]]),o(l,4,[[102,158],[119,161],[137,160],[152,156]]);for(let e of[102,112,148,156]){let t=(e-129)/8;o(l,3.3,[[e,169],[e+t,178],[e+1.5*t,192],[e+t,202],[e,208]])}o(f,2,[[127,203],[131,192],[130,180]]),o(l,3,[[130,196],[125,191],[123,187],[127,189],[130,194]]),o(l,3,[[131,191],[136,184],[138,183],[137,187],[132,191]]);for(let e of[[125,176],[128,172],[132,172],[136,176],[133,181],[128,181]])o(l,3.3,[e,[131,177]]);o(_,3.5,[[131,177]]),o(f,2.4,[[104,211],[119,215],[145,215],[157,211]]),a(`在桌上添一枚落果`,`Rest a fallen orange on the cloth`),v([63,190],[35,175],5,!1),y(66,201,16),v([69,188],[91,177],4.5,!0),i(`lake`,`山湖帆影`,`Alpine sail`),a(`从远山的冷色轮廓开始`,`Start with the cool ridge in the distance`),s(_,c(192,52,17,17)),s(f,[[13,128],[52,89],[64,94],[106,44],[119,62],[132,53],[163,93],[176,85],[243,132]]),s(d,[[15,133],[61,99],[72,104],[106,58],[98,89],[112,77],[124,88],[140,81],[181,126],[201,110],[241,136]]),s(l,[[81,84],[106,44],[119,62],[132,53],[148,76],[133,66],[125,77],[115,69],[109,81],[105,63]]),o(f,1.6,[[79,87],[106,44],[119,62],[132,53],[150,78]]),o(f,1.2,[[104,57],[98,69],[94,71]]),a(`用横向笔触铺开湖面`,`Sweep horizontal strokes across the lake`),s(f,[[13,139],[241,139],[233,178],[206,201],[145,221],[69,211],[23,190]]),s(p,[[13,129],[35,119],[65,124],[81,130],[102,133],[136,139],[14,141]]),s(m,[[143,139],[191,124],[217,125],[242,121],[241,137]]);for(let[e,t,n]of[[31,152,40],[125,146,24],[165,154,49],[60,164,34],[22,176,21],[157,189,38],[91,207,32]])o(l,2,[[e,t],[e+n,t-1]]);a(`立起桅杆，画出两面帆`,`Raise the mast and shape the two sails`),o(u,2.4,[[130,84],[130,179]]),s(l,[[126,92],[126,166],[81,165],[97,147]]),s(g,[[135,107],[161,160],[134,165]]),o(_,1.6,[[121,111],[119,162]]),s(u,[[77,173],[118,178],[169,169],[158,182],[94,185]]),o(h,2.2,[[83,173],[119,176],[164,170]]),a(`用断续的短线画倒影`,`Break the reflection into short lines`);for(let[e,t,n]of[[96,189,57],[110,194,23],[102,198,19],[134,188,16]])o(d,2,[[e,t],[e+n,t-1]]);o(g,2.2,[[136,192],[148,191]]);for(let[e,t]of[[47,61],[64,55]])o(u,1.5,[[e-5,t-2],[e,t+1],[e+5,t-3]]);i(`sunflower`,`向日葵`,`Sunflowers`),a(`用长弧线定出花茎`,`Set the stems with long, curved strokes`),o(p,5,[[119,228],[124,196],[128,158],[131,124],[134,86]]),o(p,3.5,[[124,198],[106,172],[89,148],[70,122]]),a(`从叶柄向外铺出阔叶`,`Sweep broad leaves out from each stem`),v([126,166],[194,135],14,!1),v([123,193],[63,175],12,!0),v([92,151],[47,145],8,!1),a(`花瓣从花心向外辐射`,`Fan the petals out from each center`);let x=[[137,81,49],[65,119,28]];for(let[e,t,n]of x)for(let[r,i,a]of[[0,16,g],[1,15,_]])for(let o=0;o<i;o++){let c=o*Math.PI*2/i+r*.15,l=(r,i)=>[e+n*(r*Math.cos(c)-i*Math.sin(c)),t+n*(r*Math.sin(c)+i*Math.cos(c))];s(a,[l(.27,0),l(.56,-.14),l(.8,-.11),l(1+.055*Math.sin(o*5)-r*.09,0),l(.75,.13),l(.46,.12)])}for(let[e,t,n]of x)for(let r=0;r<13;r++){let i=r*Math.PI*2/13+.12;o(g,1.3,[[e+n*.41*Math.cos(i),t+n*.41*Math.sin(i)],[e+n*.67*Math.cos(i+.035),t+n*.67*Math.sin(i+.035)]])}a(`用深色细点刻画花盘`,`Stipple the dark centers with seeds`);for(let[e,t,n]of x){s(u,c(e,t,n*.37,n*.36));for(let r=0;r<32;r++){let i=r*2.4,a=n*.31*Math.sqrt(r/32);o(r%3==0?g:_,n/29,[[e+a*Math.cos(i),t+a*Math.sin(i)]])}}i(`koi`,`锦鲤戏水`,`Koi pond`),a(`先用细弧线画水纹`,`Start with thin arcs for the ripples`);for(let[e,t,n]of[[57,75,32],[181,178,43],[91,200,17]])for(let r of[0,6])o(f,1.6,Array.from({length:19},(i,a)=>{let o=-.8+a*.19;return[e+(n+r)*Math.cos(o),t+(n*.44+r*.44)*Math.sin(o)]}));let S=[[104,103,-.7,1],[157,163,2.25,.8]];function C(e,t,n,r,i){return i.map(([i,a])=>[e+r*(i*Math.cos(n)-a*Math.sin(n)),t+r*(i*Math.sin(n)+a*Math.cos(n))])}a(`把扇形鱼尾接在弯曲的鱼身上`,`Join fan-shaped tails to curved bodies`);for(let[e,t,n,r]of S){let i=i=>C(e,t,n,r,i);s(f,i([[-39,2],[-64,-2],[-80,-16],[-67,-18],[-54,-13],[-60,-29],[-49,-20]])),s(_,i([[7,9],[-1,26],[-15,30],[-10,13]])),s(f,i([[18,-9],[4,-24],[-6,-26],[1,-11]])),s(e===104?_:f,i([[-56,-10],[-37,-7],[-11,-15],[12,-18],[32,-15],[45,-7],[48,0],[41,9],[27,15],[7,16],[-14,8],[-38,0]]))}a(`沿背脊叠上不规则色斑`,`Layer uneven patches along the backs`);for(let[e,t,n,r]of S){let i=i=>C(e,t,n,r,i);s(g,i([[20,-14],[31,-12],[43,-5],[43,2],[35,5],[27,3],[22,8],[16,2]])),s(e===104?h:u,i([[-17,-11],[-5,-15],[4,-13],[8,-6],[0,-2],[3,7],[-5,9],[-14,4],[-11,-3]])),s(g,i([[-41,-6],[-31,-8],[-25,-6],[-27,0],[-33,1],[-39,-1]]))}a(`点出眼睛，再添几笔鳍纹`,`Dot the eyes and add fine fin lines`);for(let[e,t,n,r]of S){let i=i=>C(e,t,n,r,i);o(u,3.6,i([[36,-7]])),o(u,3,i([[39,4]])),o(l,1.3,i([[36,-7.8]])),o(u,1.2,i([[45,0],[52,1],[55,-2]])),o(u,1.2,i([[-44,-5],[-56,-11],[-67,-15]])),o(h,1.2,i([[1,15],[-7,24]])),o(l,1.4,i([[5,-11],[11,-13],[16,-13]]));for(let[e,t]of[[9,2],[12,0],[12,5],[15,3]])o(l,1.1,i([[e,t-1.4],[e+1,t],[e,t+1.4]]))}i(`mooncat`,`月下小猫`,`Moonlit cat`),a(`在蓝色夜空中画一轮金色的月亮`,`Paint a golden moon in a blue sky`),s(d,c(128,123,104,104)),s(_,c(100,95,59,59));for(let[e,t]of[[159,49],[192,77],[204,121],[51,158]])o(l,2,[[e,t-5],[e,t+5]]),o(l,2,[[e-3,t],[e+3,t]]);a(`铺上屋瓦，沿屋脊勾一道亮边`,`Lay roof tiles and highlight the ridge`),s(h,[[25,186],[214,177],[239,204],[44,218]]);for(let e=36;e<210;e+=24){let t=186-(e-25)/20;o(g,4,[[e,t],[e+17,t+25]])}o(u,6,[[24,186],[216,176]]),o(f,2,[[24,183],[216,173]]),a(`画出尖耳朵，向上勾起尾巴`,`Add pointed ears and curl the tail up`),s(u,[[111,117],[141,116],[155,137],[166,163],[162,178],[92,182],[95,156],[105,138]]),o(u,11,[[156,171],[178,172],[192,164],[194,151],[186,143],[177,145]]),s(u,[[85,107],[83,67],[112,88]]),s(u,[[132,87],[159,62],[157,106]]),s(u,c(121,104,37,26,-.09)),o(f,1.4,[[111,154],[110,169],[105,174],[107,177],[120,176],[122,158]]),o(f,1.4,[[130,156],[132,169],[128,174],[141,174],[143,171],[140,155]]),a(`点亮猫眼，添上胡须和围巾`,`Light up the eyes, then add whiskers and a scarf`);for(let[e,t]of[[105,103],[134,101]])o(_,10,[[e,t]]),o(u,3,[[e,t-3],[e,t+3]]),o(l,2,[[e-2,t-2]]);o(g,3,[[116,111],[119,113],[121,111]]);for(let e of[-1,1])o(l,1.2,[[120+e*25,110],[120+e*46,105]]),o(l,1.2,[[120+e*25,114],[120+e*44,119]]);o(g,7,[[102,126],[122,130],[146,123]]),o(g,8,[[108,128],[92,145],[73,144],[63,151]]),o(_,2,[[79,141],[82,148]]),i(`balloon`,`云上热气球`,`Hot air balloon`),a(`画几朵云，给热气球留出空间`,`Leave room between the clouds`);for(let[e,t]of[[48,92],[205,155],[66,208]])s(f,c(e,t-7,16,12)),s(f,c(e-16,t-3,11,7)),o(f,7,[[e-30,t],[e+25,t]]),o(f,2,[[e-9,t+10],[e+17,t+10]]);a(`画圆鼓鼓的球身，底部慢慢收窄`,`Round the top and taper the base`),s(d,[[128,22],[104,26],[83,38],[68,57],[62,78],[64,99],[75,121],[98,148],[112,170],[144,170],[158,148],[181,121],[192,99],[194,78],[188,57],[173,38],[152,26]]),a(`顺着球身的弧度画彩条`,`Curve the stripes around the balloon`);for(let e of[-1,1]){let t=t=>t.map(([t,n])=>[128+e*t,n]);s(_,t([[0,23],[23,32],[40,52],[48,77],[45,103],[36,127],[12,169],[0,169]])),s(l,t([[0,23],[13,36],[24,57],[28,82],[25,110],[16,141],[7,169],[0,169]]))}s(g,[[128,23],[118,56],[115,87],[118,119],[125,169],[131,169],[138,119],[141,87],[138,56]]),o(u,4,[[122,22],[134,22]]),o(h,7,[[113,169],[143,169]]),a(`用细线挂上藤篮，添两只飞鸟`,`Hang the basket and add two birds`);for(let e of[115,141])o(u,2,[[e,173],[e,200]]);s(_,[[110,200],[146,200],[142,222],[114,222]]);for(let e of[118,126,134])o(h,2,[[e,204],[e+3,219]]);o(u,5,[[109,200],[147,200]]),o(h,3,[[114,222],[142,222]]);for(let[e,t]of[[208,55],[225,44]])o(u,2,[[e-7,t-3],[e-3,t-2],[e,t+1],[e+4,t-3],[e+8,t-4]]);i(`lighthouse`,`海边灯塔`,`Seaside lighthouse`),a(`先分出天空和海面，留一轮落日`,`Block the sky and sea, leaving a low sun`),s(d,[[13,14],[243,14],[243,142],[13,142]]),s(f,[[13,142],[243,142],[243,230],[13,230]]),s(_,c(194,58,19,19)),o(l,2,[[26,106],[65,102],[97,108]]),o(l,2,[[181,118],[220,111],[239,114]]),a(`用两条直边立起灯塔`,`Build the lighthouse with two straight sides`),s(l,[[128,91],[160,91],[166,194],[123,194]]),s(h,[[121,91],[167,91],[158,79],[130,79]]),o(u,4,[[128,79],[160,79]]),o(h,5,[[128,112],[162,112]]),o(h,5,[[130,145],[164,145]]),s(u,[[132,72],[158,72],[156,61],[135,61]]),o(u,3,[[145,61],[145,48]]),a(`点亮灯室，画出海浪和礁石`,`Light the lantern, then layer waves and rocks`),s(_,[[144,79],[117,67],[108,70],[137,86]]),s(_,[[148,79],[177,66],[186,69],[158,86]]),o(_,3,[[145,68],[145,83]]);for(let[e,t,n]of[[26,161,50],[81,172,37],[179,157,54],[40,190,74],[143,183,66],[18,213,60],[99,218,83]])o(l,2,[[e,t],[e+n/2,t-3],[e+n,t]]);s(u,[[31,224],[73,211],[109,221],[137,214],[184,224],[228,213],[243,230],[13,230]]),o(f,2,[[34,220],[68,216],[101,222]]),a(`添上飞鸟和远处的光线`,`Finish with birds and distant beams`),o(u,1.8,[[43,55],[48,51],[53,55],[58,51],[63,55]]),o(u,1.8,[[207,73],[212,69],[217,73],[222,69],[227,73]]),o(_,1.5,[[163,83],[203,74],[221,75]]),o(_,1.5,[[128,85],[103,79],[84,82]]);for(let[e,t]of[[78,205],[92,202],[207,204]])o(l,1.2,[[e,t],[e+7,t-4],[e+13,t]]);i(`teacup`,`窗边茶杯`,`Window tea`),a(`铺开窗光与木桌`,`Block the window light and wooden table`),s(f,[[13,14],[243,14],[243,148],[13,148]]),s(_,c(191,52,18,18)),o(l,2,[[17,112],[62,108],[103,114]]),o(l,2,[[151,117],[198,109],[239,113]]),s(h,[[13,151],[243,151],[243,230],[13,230]]);for(let e of[27,61,95,129,163,197,231])o(g,1.5,[[e,151],[e+10,230]]);a(`画出杯身和弧形把手`,`Shape the cup and its curved handle`),s(l,[[77,119],[179,119],[174,190],[160,208],[96,208],[82,190]]),s(d,[[75,112],[181,112],[176,126],[166,134],[91,134],[80,126]]),o(u,3,[[78,113],[103,119],[151,119],[178,113]]),o(d,12,[[166,136],[196,138],[210,153],[207,177],[194,188],[176,186]]),o(l,5,[[171,143],[191,145],[199,156],[197,170],[188,177],[177,174]]),o(g,3,[[95,145],[96,191],[107,201]]),o(g,3,[[158,144],[157,190],[147,202]]),o(u,2.5,[[91,207],[160,207],[173,196]]),s(_,c(128,211,55,9)),o(u,2,[[76,211],[180,211]]),a(`添上茶叶、蒸汽和窗边小枝`,`Add tea, steam, and a sprig by the window`),s(u,[[92,119],[166,119],[160,130],[100,130]]);for(let[e,t]of[[108,126],[125,123],[143,126],[155,121]])o(l,1.6,[[e,t],[e+4,t-3]]);return o(l,2.4,[[124,104],[116,91],[119,78],[112,64]]),o(l,2.4,[[143,105],[150,91],[147,78],[154,64]]),o(p,2.2,[[35,93],[53,72],[71,64],[87,48]]),v([51,74],[34,54],6,!1),v([65,63],[72,37],6,!0),v([75,55],[101,45],5,!1),o(_,2.2,[[183,199],[210,191],[225,193]]),t}function Q(e){let t=e=>JSON.stringify(e,(e,t)=>typeof t==`number`?Math.round(t*100)/100:t);return(`[
`+se(e).map(e=>`{ "id": `+t(e.id)+`, "name": `+t(e.name)+`, "steps": [
`+e.steps.map(e=>`  { "cue": `+t(e.cue)+`, "marks": [
    `+e.marks.map(e=>t(e)).join(`,
    `)+`
  ] }`).join(`,
`)+`
] }`).join(`,
`)+`
]`).replaceAll(`<`,`\\u003c`)}var ce={nib:`M4 19l2-6L16 3l5 5-10 10-7 2z M6 13l5 5 M14 5l5 5`,export:`M12 15V3m-4 4 4-4 4 4 M5 13v6h14v-6`,undo:`M9 5 4 10l5 5 M5 10h9a6 6 0 0 1 6 6v2`,redo:`m15 5 5 5-5 5 M19 10h-9a6 6 0 0 0-6 6v2`,erase:`m4 13 9-9a2 2 0 0 1 3 0l4 4a2 2 0 0 1 0 3l-8 8H9l-5-5z M8 9l8 7 M12 19h8`,clear:`M5 6h14 M9 6V3h6v3 M7 6l1 14h8l1-14 M10 10v6m4-6v6`};function $(e){return`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ce[e]}"/></svg>`}var le=e=>`
<section class="studio" id="studio">
  <div class="mast">
    <h1><span class="stamp">${$(`nib`)}</span><span id="studio-title">${e(`随手画`,`Sketch`)}</span></h1>
    <button id="examples">${e(`画例`,`Examples`)}</button>
    <button id="export">${$(`export`)}${e(`导出`,`Export`)}</button>
  </div>
  <div id="feedback" hidden>
    <button id="retry">${e(`重试`,`Retry`)}</button>
    <button id="leave-unsaved" hidden>${e(`暂不保存并离开`,`Leave unsaved`)}</button>
  </div>
  <div class="desk"><canvas width="800" height="800" id="paper" aria-label="${e(`画布`,`Canvas`)}"></canvas></div>
  <div id="guidebar" hidden>
    <p class="cue" id="guide-cue"></p>
    <div class="lesson-controls">
      <button id="guide-prev" aria-label="${e(`上一步`,`Previous step`)}">‹</button>
      <span id="guide-count"></span>
      <button id="guide-next" aria-label="${e(`下一步`,`Next step`)}">›</button>
      <button id="watch-step">${e(`看示范`,`Watch step`)}</button>
    </div>
  </div>
  <div class="tools">
    <div id="colors" role="group" aria-label="${e(`画笔颜色`,`Brush colors`)}"></div>
    <div class="brush-line">
      <label for="size">${e(`粗细`,`Size`)}</label>
      <input type="range" id="size" min="3" max="45" value="12" aria-label="${e(`笔刷粗细`,`Brush size`)}">
      <output for="size" id="width-value"></output>
      <button id="eraser" aria-pressed="false">${$(`erase`)}${e(`橡皮擦`,`Eraser`)}</button>
    </div>
    <div class="history">
      <button id="undo">${$(`undo`)}${e(`撤销`,`Undo`)}</button>
      <button id="redo">${$(`redo`)}${e(`重做`,`Redo`)}</button>
      <button id="clear">${$(`clear`)}${e(`清空`,`Clear`)}</button>
    </div>
  </div>
</section>
<section id="library" hidden aria-labelledby="library-title">
  <div class="mast"><h2 id="library-title">${e(`绘画示范`,`Drawing studies`)}</h2>
    <button id="library-back">${e(`返回`,`Back`)}</button></div>
  <div id="study-grid"></div>
  <button id="my-replay">${e(`回放我的画`,`Replay my drawing`)}</button>
</section>
<section id="player" hidden aria-labelledby="player-title">
  <div class="mast"><h2 id="player-title"></h2><button id="player-back">${e(`返回`,`Back`)}</button></div>
  <div class="desk"><canvas id="demo" width="800" height="800" aria-label="${e(`绘制过程`,`Drawing in progress`)}"></canvas></div>
  <div class="lesson-meta"><span id="step-count"></span><span id="brush-info"></span></div>
  <p class="cue" id="lesson-cue"></p>
  <input id="seek" type="range" min="0" step="1" value="0" aria-label="${e(`回放进度`,`Replay progress`)}">
  <div class="lesson-controls">
    <button id="step-prev" aria-label="${e(`上一步`,`Previous step`)}">‹</button>
    <button id="play"></button>
    <button id="step-next" aria-label="${e(`下一步`,`Next step`)}">›</button>
    <button id="practice">${e(`跟着画`,`Draw along`)}</button>
  </div>
  <p id="lesson-error" role="status"></p>
</section>
<section id="print" hidden aria-labelledby="print-title">
  <div class="mast"><h2 id="print-title">${e(`作品原图`,`Your drawing`)}</h2>
    <button id="back">${e(`返回画板`,`Back to sketch`)}</button></div>
  <div class="desk"><img id="original" alt="${e(`作品原图`,`Full-size drawing`)}"></div>
  <div class="print-foot">
    <small id="save-hint" role="status"></small>
    <button id="download">${e(`保存图片`,`Save image`)}</button>
  </div>
</section>
<script id="study-book" type="application/json">${Q(e)}<\/script>`,ue=`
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
#paper, #original, #demo { display:block; width:auto; height:auto; max-width:100%; max-height:100%; aspect-ratio:1;
  background:var(--sheet); box-shadow:1px 2px 0 #bdb6a2, 2px 4px 0 #e8dec7, 3px 6px 5px #09201e75; }
#paper { touch-action:none; cursor:crosshair; background-size:100% 100%; }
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
#feedback { flex:none; flex-wrap:wrap; gap:3px; color:#432b16; background:#ffe7b6; padding:1px 5px; border-radius:3px; }
#feedback #notice, #feedback button { color:inherit; font-size:12px; }
#feedback #notice { flex:1 1 94px; padding:2px; background:none; }
#retry { text-decoration:underline; }
.print-foot { min-height:46px; justify-content:space-between; gap:4px; }
.print-foot small { font:12px/1.3 system-ui,sans-serif; color:var(--type); }
#download { display:inline-flex; align-items:center; text-decoration:none; }
:focus-visible { outline:2px solid var(--brass); outline-offset:1px; }
#examples { margin-left:auto; margin-right:5px; color:var(--brass); }
#library { gap:8px; }
#study-grid { flex:1; min-height:0; display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); grid-auto-rows:minmax(0,1fr); gap:10px 12px; }
#study-grid button { flex-direction:column; justify-content:flex-end; align-items:stretch; gap:0; padding:0; min-height:0; text-align:left; }
.study-art { display:grid; flex:1; min-height:0; place-items:center; width:100%; background:var(--sheet); border-radius:2px; box-shadow:1px 2px #b5ae99; }
.study-art canvas { display:block; max-width:100%; max-height:100%; width:auto; height:auto; min-width:0; min-height:0; }
.study-label { display:flex; justify-content:space-between; align-items:center; gap:3px; min-height:30px; padding:3px 1px; white-space:normal; }
.study-label small { color:#dfce9f; white-space:nowrap; font:500 11px/1.2 system-ui,sans-serif; }
#my-replay { border:1px dashed var(--rule); border-radius:2px; color:var(--brass); gap:9px; }
#my-replay::before { content:""; border:8px solid transparent; border-right:0; border-left:13px solid currentColor; }
#library-back, #player-back { border:1px solid var(--rule); }
#player .mast h2, #library .mast h2 { font-size:clamp(18px,6vw,26px); }
.lesson-meta, .lesson-controls { display:flex; align-items:center; gap:7px; }
.lesson-meta { justify-content:space-between; color:var(--brass); font-size:12px; }
#brush-info { display:flex; align-items:center; gap:5px; color:var(--type); }
#brush-info::before { content:""; width:9px; height:9px; background:var(--ink); border:1px solid #fff6; border-radius:50%; }
.cue { font-size:14px; line-height:1.3; font-weight:550; margin:3px 0; }
#seek { width:100%; flex:none; min-height:26px; height:26px; border:0; background:transparent; accent-color:var(--brass); margin:0; }
.lesson-controls button { border:1px solid var(--rule); }
#step-prev, #step-next, #guide-prev, #guide-next { min-width:33px; font:22px/1 Georgia,serif; }
#play { min-width:66px; }
#practice, #watch-step { margin-left:auto; color:var(--desk); background:var(--brass); border-color:var(--brass); }
#lesson-error { color:#ffe7b6; font-size:13px; }
#guidebar { padding:2px 0 4px; border-bottom:1px solid var(--rule); }
#guide-count { color:var(--brass); font-size:12px; }
@media (max-width:280px) {
  .mast h1 .stamp, #export svg { display:none; }
  #examples { margin-right:2px; }
  #library, #study-grid { gap:4px 7px; }
  .study-label { flex-wrap:wrap; min-height:32px; }
  .study-label small { font-size:10px; }
  .lesson-controls { gap:4px; }
  #play { min-width:42px; }
  #step-prev, #step-next, #guide-prev, #guide-next { min-width:24px; }
  .cue { font-size:12px; }
}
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
`,de=String.raw`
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

const freeSheet = { strokes: [], undone: [], error: '' }
const practiceSheets = new Map()
let sheet = freeSheet, model = null, guideStep = 0
let freeBrush = null

function persist() {
  const record = { strokes: sheet.strokes, undone: sheet.undone }
  if (!model) {
    save(record)
  } else {
    try {
      localStorage.setItem(key + '.study.' + model.id, JSON.stringify(record))
      notice('')
    } catch {
      notice(t('未能保存，请检查存储空间后重试', 'Could not save. Check storage and retry.'))
    }
  }
  $('leave-unsaved').hidden = true
  sheet.error = $('notice').textContent
  $('feedback').hidden = !sheet.error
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

function stamp(stroke, from, to, pen = ctx) {
  pen.globalCompositeOperation = stroke.erase ? 'destination-out' : 'source-over'
  pen.fillStyle = pen.strokeStyle = stroke.color
  pen.lineWidth = stroke.width
  pen.lineCap = 'round'
  pen.beginPath()
  if (!from) {
    pen.arc(to[0], to[1], stroke.width / 2, 0, 2 * Math.PI)
    pen.fill()
  } else {
    pen.moveTo(...from)
    pen.lineTo(...to)
    pen.stroke()
  }
}
function redraw() {
  ctx.clearRect(0, 0, extent, extent)
  const first = sheet.strokes.findIndex(stroke => stroke.clear) + 1
  for (let i = first; i < sheet.strokes.length; i++) {
    const stroke = sheet.strokes[i]
    stroke.points.forEach((point, index) => stamp(stroke, stroke.points[index - 1], point))
  }
}
function historyButtons() {
  $('undo').disabled = !!active || !sheet.strokes.length
  $('redo').disabled = !!active || !sheet.undone.length
  $('clear').disabled = !!active || !sheet.strokes.length || !!sheet.strokes[sheet.strokes.length - 1].clear
  $('export').disabled = $('examples').disabled = !!active
  if (model) {
    $('guide-prev').disabled = !!active || guideStep === 0
    $('guide-next').disabled = !!active || guideStep === model.steps.length - 1
    $('watch-step').disabled = !!active
  }
}
function commit(stroke) {
  sheet.strokes.push(stroke)
  sheet.undone = []
  historyButtons()
  persist()
}
on('undo', () => { sheet.undone.push(sheet.strokes.pop()); redraw(); historyButtons(); persist() })
on('redo', () => { sheet.strokes.push(sheet.undone.pop()); redraw(); historyButtons(); persist() })
on('clear', () => {
  // Keep the last sheet recoverable after reopening without archiving every cleared sheet.
  const previous = sheet.strokes.findIndex(stroke => stroke.clear)
  if (previous >= 0) sheet.strokes = sheet.strokes.slice(previous + 1)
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
  sheet.strokes = Array.isArray(stored) ? stored : stored.strokes
  sheet.undone = Array.isArray(stored) ? [] : stored.undone
  if (!Array.isArray(sheet.strokes) || !Array.isArray(sheet.undone)) throw new Error('Invalid drawing')
  redraw()
  historyButtons()
} catch {
  // Keep the saved document intact if storage is unreachable or the record is unreadable.
  notice(t('无法读取保存的画稿，请重试', 'Could not open the saved drawing. Try again.'))
  $('feedback').hidden = false
  $('examples').disabled = $('export').disabled = true
  canvas.hidden = document.querySelector('.tools').hidden = true
  on('retry', () => location.reload())
}
`,fe=e=>({html:le(e),css:ue,js:de+pe,test:`pocketTest.click('#colors button');pocketTest.expectText('#undo','`+e(`撤销`,`Undo`)+`')`}),pe=String.raw`
// A fill is a single back-and-forth brushstroke, so its motion can be watched and copied.
function hatch(outline) {
  const ys = outline.map(point => point[1]), points = []
  for (let y = Math.min(...ys) + 1; y < Math.max(...ys); y += 2.4) {
    const ends = []
    for (let i = 0; i < outline.length; i++) {
      const [x1, y1] = outline[i], [x2, y2] = outline[(i + 1) % outline.length]
      if ((y1 <= y && y < y2) || (y2 <= y && y < y1))
        ends.push(x1 + (y - y1) * (x2 - x1) / (y2 - y1))
    }
    ends.sort((a, b) => a - b)
    if ((points.length / 2) % 2) ends.reverse()
    for (const x of ends) points.push([x, y])
  }
  return points.length ? points : outline
}
function prepareStudy(study) {
  for (const step of study.steps) {
    step.strokes = step.marks.map(mark => ({
      color: mark.color,
      width: Math.max(3, Math.round(mark.width * extent / 256)),
      points: (mark.fill ? hatch(mark.points) : mark.points).map(([x,y]) =>
        [Math.round(x * extent / 256), Math.round(y * extent / 256)]),
    }))
  }
}
function renderStudy(study, through, surface) {
  const pen = surface.getContext('2d')
  pen.clearRect(0, 0, surface.width, surface.height)
  pen.save()
  pen.scale(surface.width / extent, surface.height / extent)
  for (const step of study.steps.slice(0, through + 1)) {
    for (const stroke of step.strokes)
      stroke.points.forEach((p, i) => stamp(stroke, stroke.points[i - 1], p, pen))
  }
  pen.restore()
}
function showView(id) {
  for (const view of ['studio', 'library', 'player']) $(view).hidden = view !== id
}
function openLibrary() {
  if (!$('study-grid').children.length) {
    for (const study of JSON.parse($('study-book').textContent)) {
      prepareStudy(study)
      const tile = document.createElement('button')
      tile.dataset.study = study.id
      tile.innerHTML = '<span class="study-art"><canvas aria-hidden="true" width="300" height="300"></canvas></span>' +
        '<span class="study-label"><b></b><small></small></span>'
      tile.querySelector('b').textContent = study.name
      tile.querySelector('small').textContent = study.steps.length + t(' 步', ' steps')
      renderStudy(study, study.steps.length - 1, tile.querySelector('canvas'))
      tile.onclick = () => openPlayer(study, 0)
      $('study-grid').append(tile)
    }
  }
  $('my-replay').disabled = !sheet.strokes.length || !!sheet.strokes[sheet.strokes.length - 1].clear
  showView('library')
  $('library-back').focus()
}
on('examples', () => { if (model) finishPractice(); else openLibrary() })
on('library-back', () => { showView('studio'); $('examples').focus() })
on('my-replay', () => {
  const visible = sheet.strokes.slice(sheet.strokes.findIndex(stroke => stroke.clear) + 1)
  openPlayer({
    name: t('我的画', 'My drawing'),
    steps: visible.map(stroke => ({ cue: stroke.erase ? t('擦除笔迹', 'Erase') : t('画下笔触', 'Brushstroke'), strokes: [stroke] })),
  }, 0)
})

// A timeline references the original points. Only the unfinished part of each stroke is painted.
const screen = $('demo').getContext('2d')
let film = null, cursor = 0, fraction = 0, position = 0, chapter = 0, frame = 0, lastTime = 0
let replayFrom = 0, stopAt = 0
function buildFilm(study) {
  const items = [], ends = []
  let time = 0
  study.steps.forEach((step, index) => {
    for (const stroke of step.strokes) {
      let length = 0
      for (let i = 1; i < stroke.points.length; i++) {
        const [x,y] = stroke.points[i], [px,py] = stroke.points[i - 1]
        length += Math.hypot(x - px, y - py)
      }
      const duration = Math.max(125, Math.min(1350, length * 1.4))
      items.push({ stroke, index, start: time, duration })
      time += duration
    }
    ends.push(time)
  })
  return { study, items, ends, time }
}
function pointAlong(points, offset) {
  const i = Math.floor(offset), a = points[i], b = points[Math.min(i + 1, points.length - 1)]
  return [a[0] + (b[0] - a[0]) * (offset - i), a[1] + (b[1] - a[1]) * (offset - i)]
}
function paintPart(stroke, before, after) {
  const points = stroke.points
  if (!before) stamp(stroke, null, points[0], screen)
  if (points.length < 2) return
  const start = before * (points.length - 1), end = after * (points.length - 1)
  let previous = pointAlong(points, start)
  for (let i = Math.floor(start) + 1; i <= end; i++) {
    stamp(stroke, previous, points[i], screen)
    previous = points[i]
  }
  if (end % 1) stamp(stroke, previous, pointAlong(points, end), screen)
}
function describe(item) {
  chapter = item.index
  const stroke = item.stroke, step = film.study.steps[chapter]
  $('step-count').textContent = (chapter + 1) + ' / ' + film.ends.length
  $('lesson-cue').textContent = step.cue
  const pigment = palette.find(row => row[0] === stroke.color)
  const label = stroke.erase ? t('橡皮擦', 'Eraser') : pigment ? t(pigment[1], pigment[2]) : stroke.color
  $('brush-info').textContent = label + ' · ' + stroke.width + ' px'
  $('brush-info').style.setProperty('--ink', stroke.erase ? 'var(--sheet)' : stroke.color)
  $('step-prev').disabled = chapter === 0
  $('step-next').disabled = chapter === film.ends.length - 1
}
function seekTo(target) {
  const time = Math.max(0, Math.min(target, film.time))
  if (time === position && time > 0) return
  if (time < position || !time) {
    screen.clearRect(0, 0, extent, extent)
    cursor = 0
    fraction = 0
  }
  let item = film.items[Math.min(cursor, film.items.length - 1)]
  while (cursor < film.items.length && time > film.items[cursor].start) {
    item = film.items[cursor]
    const next = time >= item.start + item.duration ? 1 : (time - item.start) / item.duration
    if (next > fraction) paintPart(item.stroke, fraction, next)
    fraction = next
    if (fraction < 1) break
    cursor++
    fraction = 0
  }
  position = time
  $('seek').value = Math.round(time)
  if (item !== film.displayed) {
    describe(item)
    film.displayed = item
  }
}
function playLabel() {
  $('play').textContent = frame ? t('暂停', 'Pause')
    : position >= stopAt ? t('重播', 'Replay') : t('播放', 'Play')
}
function pauseFilm() {
  cancelAnimationFrame(frame)
  frame = 0
  lastTime = 0
  playLabel()
}
function advance(now) {
  const delta = lastTime ? now - lastTime : 0
  lastTime = now
  if (delta) seekTo(Math.min(stopAt, position + delta))
  if (position >= stopAt) pauseFilm()
  else frame = requestAnimationFrame(advance)
}
function startFilm() {
  if (frame || document.hidden) return
  if (position >= stopAt) {
    seekTo(replayFrom)
    describe(film.items[cursor])
  }
  frame = requestAnimationFrame(advance)
  playLabel()
}
function openPlayer(study, index) {
  pauseFilm()
  film = buildFilm(study)
  if (!film.items.length) return
  showView('player')
  $('player-title').textContent = study.name
  $('practice').hidden = !study.id || !!model
  $('lesson-error').textContent = ''
  $('seek').max = Math.ceil(film.time)
  replayFrom = index ? film.ends[index - 1] : 0
  stopAt = model ? film.ends[index] : film.time
  seekTo(0)
  if (index) {
    seekTo(replayFrom)
    describe(film.items[cursor])
  }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) viewStep(index)
  else startFilm()
  $('play').focus()
}
on('play', () => { if (frame) pauseFilm(); else startFilm() })
function viewStep(index) {
  pauseFilm()
  replayFrom = index ? film.ends[index - 1] : 0
  stopAt = film.ends[index]
  seekTo(stopAt)
  playLabel()
}
on('step-prev', () => viewStep(chapter - 1))
on('step-next', () => viewStep(chapter + 1))
$('seek').oninput = () => {
  pauseFilm()
  replayFrom = 0
  stopAt = film.time
  seekTo(Number($('seek').value))
  playLabel()
}
on('player-back', () => {
  pauseFilm()
  if (model) { showView('studio'); $('watch-step').focus() }
  else {
    showView('library')
    const focus = film.study.id ? $('study-grid').querySelector('[data-study="' + film.study.id + '"]') : $('my-replay')
    focus.focus()
  }
  film = null
})
document.addEventListener('visibilitychange', () => { if (document.hidden && frame) pauseFilm() })
window.addEventListener('pagehide', pauseFilm)

// A guide is a CSS background. It never enters the editable ink, undo stack or exported PNG.
const guideImage = document.createElement('canvas')
guideImage.width = guideImage.height = 400
function showGuide(index) {
  guideStep = index
  renderStudy(model, index, guideImage)
  const pen = guideImage.getContext('2d')
  pen.save()
  pen.globalCompositeOperation = 'destination-in'
  pen.fillStyle = 'rgba(0,0,0,.28)'
  pen.fillRect(0, 0, guideImage.width, guideImage.height)
  pen.restore()
  canvas.style.backgroundImage = 'url("' + guideImage.toDataURL('image/png') + '")'
  const step = model.steps[index]
  $('guide-cue').textContent = step.cue
  $('guide-count').textContent = (index + 1) + ' / ' + model.steps.length
  color = step.strokes[0].color
  size.value = step.strokes[0].width
  erasing = false
  updateBrush()
  historyButtons()
}
function readableHistory(marks) {
  return Array.isArray(marks) && marks.every(mark => mark && (mark.clear === true ||
    (Number.isFinite(mark.width) && mark.width > 0 && typeof mark.color === 'string' &&
      Array.isArray(mark.points) && mark.points.length &&
      mark.points.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)))))
}
on('practice', () => {
  pauseFilm()
  const study = film.study
  if (!practiceSheets.has(study.id)) {
    try {
      const raw = localStorage.getItem(key + '.study.' + study.id)
      const record = raw === null ? { strokes: [], undone: [] } : JSON.parse(raw)
      if (!readableHistory(record.strokes) || !readableHistory(record.undone)) throw Error('Invalid practice')
      practiceSheets.set(study.id, { strokes: record.strokes, undone: record.undone, error: '' })
    } catch {
      $('lesson-error').textContent = t('练习画稿读取失败，请重试', 'Could not open your practice drawing. Try again.')
      return
    }
  }
  freeBrush = { color, erasing, width: size.value }
  model = study
  sheet = practiceSheets.get(study.id)
  $('studio-title').textContent = t('跟画', 'Practice')
  $('examples').textContent = t('完成', 'Done')
  $('guidebar').hidden = false
  showView('studio')
  notice(sheet.error)
  $('feedback').hidden = !sheet.error
  redraw()
  showGuide(chapter)
  $('watch-step').focus()
  film = null
})
function finishPractice(leaveUnsaved = false) {
  if (sheet.error && !leaveUnsaved) {
    persist()
    if (sheet.error) {
      $('leave-unsaved').hidden = false
      $('retry').focus()
      return
    }
  }
  $('leave-unsaved').hidden = true
  model = null
  sheet = freeSheet
  color = freeBrush.color
  erasing = freeBrush.erasing
  size.value = freeBrush.width
  canvas.style.backgroundImage = ''
  $('guidebar').hidden = true
  $('studio-title').textContent = t('随手画', 'Sketch')
  $('examples').textContent = t('画例', 'Examples')
  notice(sheet.error)
  $('feedback').hidden = !sheet.error
  redraw()
  updateBrush()
  historyButtons()
  $('examples').focus()
}
on('leave-unsaved', () => finishPractice(true))
on('watch-step', () => openPlayer(model, guideStep))
on('guide-prev', () => showGuide(guideStep - 1))
on('guide-next', () => showGuide(guideStep + 1))
`,me={draw:fe,palette:oe},he={...y,...te,...L,...H,...me};function ge(i,a){let o=t.findIndex(e=>e.replayId===i);if(o<0)throw Error(a===`en`?`Template unavailable`:`模板暂不可用`);let[s,c,l,u,d,,,f,p,m,h]=e[o],g=(e,t)=>a===`en`?t:e,_=g(u,d),v={id:c,background:l,color:`#ffffff`},y=g(t[o].promptZh,t[o].promptEn),b=g(t[o].summaryZh,t[o].summaryEn),x=[g(f,m),g(p,h)],S=he[s](g),C=`#`+l.slice(1).match(/../g).map(e=>Math.round(255*.92+parseInt(e,16)*.08).toString(16)).join(``),w=s===`palette`,T={"index.html":`<!doctype html>
<html lang="${a}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${_}</title><link rel="stylesheet" href="./styles.css"></head>
<body>${w?S.html:`<main>
<header><h1>${_}</h1><svg aria-hidden="true" viewBox="0 0 40 14" fill="currentColor"><circle cx="7" cy="7" r="7"/><circle cx="20" cy="7" r="7" opacity=".55"/><circle cx="33" cy="7" r="7" opacity=".22"/></svg></header>
<div id="notice" role="status"></div>
${S.html}
</main>`}<script src="./main.js"><\/script></body></html>`,"styles.css":`:root{--accent:${l};--paper:${C}}\n${w?``:n}\n${S.css??``}`,"main.js":`// ${g(`页面结构见 index.html，配色见 styles.css 顶部。`,`Markup: index.html. Theme: top of styles.css.`)}
 // ${g(`保留存储键和已保存的字段，新增字段要兼容旧记录。`,`Keep the storage key and read older records when adding fields.`)}
'use strict';\n(() => {\nconst key='${i}.v1'\n${w?``:r}\n// ${_} · ${g(`功能与参数`,`Behavior and settings`)}\n${S.js}\n})()`,"tests/ui.js":`pocketTest.run(function () {
`+S.test+`
})`};return{id:`promo-`+i,entry:`empty-brief`,brief:{prompt:y,form:`app`,surface:`light`},noTools:{intent:{id:`brief`},ideas:[{title:_,goal:y}],brief:{recap:y,followUps:[],minutes:1}},plan:{completions:[{tools:[{name:`update_create_plan`,arguments:{name:_,icon:v,description:b,plan:x}}]}]},layout:{completions:[{tools:[...Object.keys(T).slice(0,3).map(e=>({name:`read_file`,arguments:{path:e}})),...Object.entries(T).map(([e,t])=>({name:`write_file`,path:e,contents:t})),{name:`set_meta`,arguments:{colorScheme:`light`,themeColor:w?`#ffffff`:C,...s===`draw`||s===`palette`?{requestedCapabilities:[{connectionId:`sepzok-files`,capabilities:[`files_save`],optional:!0,description:s===`palette`?g(`保存配色卡、渐变和场景图片`,`Save palette cards, gradients and layouts as PNG files`):g(`保存画好的图片`,`Save your drawing as a PNG`)}]}:{}}},{name:`update_create_plan`,arguments:{name:_,icon:v,items:x.map((e,t)=>({id:`i`+(t+1),label:e,status:`done`}))}},{name:`check_preview`},{name:`run_tests`,arguments:{suite:`ui`}},{name:`finish`}]}]},layoutIterate:{completions:[]},fill:{completions:[]},fillIterate:{completions:[]}}}export{ge as authoredReplay};