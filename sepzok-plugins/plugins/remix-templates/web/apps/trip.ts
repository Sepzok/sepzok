import type { Page, T } from '../base.ts'

const suitcase = `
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
</svg>`

const html = (t: T) => `
<div class="sky">
  <div aria-live="polite">
    <strong id="status"></strong>
    <div id="count"></div>
    <div id="progress"><i></i></div>
    ${t("已装好", "Packed")}
  </div>
  ${suitcase}
</div>
<nav>
  <button id="all">${t("全部", "All")}</button>
  <button id="left">${t("未装", "To pack")}</button>
</nav>
<div id="items"></div>
<div class="actions">
  <button id="reset">${t("全部取消勾选", "Uncheck all")}</button>
  <button id="undo" hidden></button>
</div>
<form id="form">
  <input id="name" required maxlength="60" aria-label="${t("物品名称", "Item name")}" placeholder="${t("还要带什么？", "Add an item")}">
  <button aria-label="${t("添加", "Add")}">＋</button>
</form>`

const css = `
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
`

const js = String.raw`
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
`

export const trip = (t: T): Page => ({
  html: html(t), css, js,
  test: "pocketTest.fill('#name','USB');pocketTest.click('#form button');pocketTest.expectText('#items','USB');pocketTest.click('#items button')",
})
