import type { Page, T } from '../base.ts'

const html = (t: T) => `
<div class="title">
  <h1>${t('今日三件事', 'Top three')}</h1>
  <button id="today">${t('今天', 'Today')}</button>
</div>
<div class="pad">
  <div class="rings" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>
  <div class="calendar">
    <button id="prev" aria-label="${t('前一天', 'Previous day')}">‹</button>
    <label><span id="weekday"></span><strong id="stamp"></strong>
      <input type="date" id="date" required aria-label="${t('选择日期', 'Choose date')}">
    </label>
    <button id="next" aria-label="${t('后一天', 'Next day')}">›</button>
  </div>
  <div id="week"></div>
  <div id="items"></div>
  <footer aria-live="polite">
    <div class="between"><span id="status"></span><b id="n"></b></div>
    <div id="progress"><i></i><i></i><i></i></div>
  </footer>
</div>`

const css = `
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
`

const js = String.raw`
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
`

export const three = (t: T): Page => ({
  html: html(t),
  css,
  js,
  test: "pocketTest.fill('#items textarea','A'); pocketTest.click('#items input'); pocketTest.expectText('#n','1 / 3')",
})
