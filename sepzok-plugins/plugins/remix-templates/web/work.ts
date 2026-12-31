import { score } from './apps/score.ts'
import type { Page, T } from './base.ts'
export const workPages: Record<string, (t: T) => Page> = {
  goal: (t) => ({
    html: `<section class="hero"><b id="wish"></b><div class="big" id="sum"></div><div id="progress"></div><p id="left"></p></section>
    <section><form id="add"><label>${t('存入金额', 'Deposit')}<input id="cash" type="number" min=".01" max="9999999" step=".01" required placeholder="0.00"></label><button class="primary">${t('存一笔', 'Log deposit')}</button></form>
    <form id="edit"><label>${t('心愿', 'Wish')}<input id="name" maxlength="40" required></label><label>${t('目标金额', 'Goal')}<input type="number" min=".01" max="99999999" step=".01" required id="target"></label><button>${t('更新目标', 'Update goal')}</button></form>
    <button id="undo">${t('撤销上一笔', 'Undo last deposit')}</button><div id="history"></div></section>`,
    css: `.bar{background:#ffffff45}.bar i{background:#ffe192}#wish{font-size:22px}`,
    js: String.raw`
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
`,
    test: "pocketTest.fill('#cash','12.34');pocketTest.click('#add button');pocketTest.expectText('#history','12.34');pocketTest.click('#undo')",
  }),
  shift: (t) => ({
    html: `<section class="hero"><input type="month" id="month" aria-label="${t('月份', 'Month')}"><div id="total" class="big"></div></section>
    <section><form id="form"><label>${t('上班日期', 'Shift date')}<input type="date" required id="date"></label><div class="row">
    <label>${t('上班', 'In')}<input type="time" required id="start" value="09:00"></label><label>${t('下班', 'Out')}<input type="time" required id="end" value="18:00"></label></div>
    <label>${t('休息（分钟）', 'Break in minutes')}<input type="number" required min="0" max="1439" id="rest" value="60"></label>
    <p id="preview"></p><button class="primary">${t('记录班次', 'Log shift')}</button></form><div id="rows"></div></section>`,
    js: String.raw`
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
`,
    test: "pocketTest.fill('#start','22:00');pocketTest.fill('#end','06:00');pocketTest.fill('#rest','30');pocketTest.expectText('#preview','7 h 30 min')",
  }),
  score,
  breathe: (t) => ({
    html: `<section class="center"><div class="orb"><div id="bloom"></div><b id="phase"></b></div>
      <div class="big" id="time"></div><small>${t('吸气 4 秒 · 呼气 6 秒', 'Inhale 4s · Exhale 6s')}</small>
      <div class="row"><button id="start" class="primary"></button><button id="reset">${t('重置', 'Reset')}</button></div></section>`,
    css: `.orb{width:min(68vw,300px);aspect-ratio:1;position:relative;display:grid;place-items:center;margin:12px auto;background:#eef9f8;border-radius:50%}
      #bloom{position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle,#166461 36%,#5db6ae 37%,#5db6ae 48%,#9edcd4 49%,#9edcd4 62%,#dbf4ee 63%)}
      #phase{color:white;z-index:1;font-size:16px}`,
    js: String.raw`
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
`,
    test: "pocketTest.click('#start');pocketTest.click('#reset');pocketTest.expectText('#time','60 s')",
  }),
}
