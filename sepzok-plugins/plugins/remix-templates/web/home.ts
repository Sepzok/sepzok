import { trip } from './apps/trip.ts'
import { wheel } from './apps/wheel.ts'
import type { Page, T } from './base.ts'
export const homePages: Record<string, (t: T) => Page> = {
  wheel,
  trip,
  split: (t) => ({
    html: `<section class="hero center"><small>${t('每人支付', 'Per person')}</small><b id="price" class="big"></b><p id="extra"></p></section>
    <section><label>${t('账单总额', 'Total bill')}<input id="bill" type="number" step=".01" min="0" max="99999999" required inputmode="decimal"></label>
    <label>${t('人数', 'People')}<input id="people" type="number" min="1" max="100" required inputmode="numeric"></label><div id="shares"></div></section>`,
    css: `#shares{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}#shares b{padding:10px 0;background:var(--paper);color:var(--accent);border-radius:12px;text-align:center;overflow-wrap:anywhere}`,
    js: String.raw`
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
`,
    test: "pocketTest.fill('#people','3');pocketTest.fill('#bill','10');pocketTest.expectText('#shares','3.34')",
  }),
  scale: (t) => ({
    html: `<section class="hero"><div class="between"><span>${t('用餐人数', 'Servings')}</span><b class="big" id="number"></b></div>
      <input type="range" id="guests" min="1" max="24" aria-label="${t('人数', 'Servings')}"></section>
      <section><h2>${t('需要准备', 'Ingredients needed')}</h2><div id="result"></div>
      <details><summary>${t('编辑原食谱', 'Edit recipe')}</summary><form id="edit">
      <label>${t('原食谱人数', 'Original servings')}<input type="number" id="base" required min="1" max="100"></label>
      <label>${t('每行填写食材和克数，如「面粉 200」', 'One item and grams per line, e.g. Flour 200')}<textarea id="recipe" rows="6" required maxlength="800"></textarea></label>
      <button class="primary">${t('保存', 'Save')}</button></form></details></section>`,
    css: `input[type=range]{accent-color:#ffc597}summary{color:var(--accent);font-weight:600;padding:10px 0;cursor:pointer}`,
    js: String.raw`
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
`,
    test: "pocketTest.click('summary');pocketTest.fill('#base','1');pocketTest.fill('#recipe','Rice 1');pocketTest.click('#edit button');pocketTest.expectText('#result','Rice')",
  }),
  days: (t) => ({
    html: `<section class="hero"><small id="next"></small><div class="big" id="days"></div>
      <svg viewBox="0 0 300 54" aria-hidden="true"><path fill="#ffffff45" d="M0 50 76 5 142 48 205 12 300 44V54H0Z"/><circle fill="#ffe7ae" cx="146" cy="15" r="12"/><path fill="#fff8" d="M0 44 61 34 94 42 174 22 300 54H0Z"/></svg></section>
      <section><form id="form"><input required id="title" maxlength="50" placeholder="${t('值得期待的日子', 'Event name')}"><input type="date" required id="date" aria-label="${t('日期', 'Date')}"><button class="primary">${t('添加日期', 'Add date')}</button></form><div id="list"></div></section>`,
    js: String.raw`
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
`,
    test: "pocketTest.fill('#title','Travel');pocketTest.click('#form button');pocketTest.expectText('#list','Travel')",
  }),
}
