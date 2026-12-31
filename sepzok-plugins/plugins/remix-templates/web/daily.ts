import { three } from './apps/three.ts'
import { focus } from './apps/focus.ts'
import { sip } from './apps/sip.ts'
import { habit } from './apps/habit.ts'
import type { Page, T } from './base.ts'

export const dailyPages: Record<string, (t: T) => Page> = {
  focus,
  sip,
  three,
  habit,
  mood: (t) => ({
    html: `<section><div class="between"><h2>${t('这一天过得怎样？', 'How was your day?')}</h2></div>
    <input type="date" id="date" required aria-label="${t('日期', 'Date')}"><div class="row" id="faces"></div>
    <b class="center" id="feeling"></b><textarea rows="3" id="note" maxlength="300" placeholder="${t('记下一个瞬间…', 'Keep a moment…')}"></textarea>
    <button id="save" class="primary">${t('记下这一天', 'Save entry')}</button></section><div id="past" class="stack"></div>`,
    css: `#faces button{padding:3px;border-radius:50%;aspect-ratio:1}@media(max-width:319px){#faces button{min-height:0}}#faces svg{display:block;width:100%}#past button{background:white;text-align:left;white-space:pre-wrap}`,
    js: String.raw`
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
`,
    test:
      "pocketTest.click('#faces button');pocketTest.expectText('#feeling','" +
      t('低落', 'Low') +
      "')",
  }),
}
