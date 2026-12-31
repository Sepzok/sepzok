import type { Page, T } from '../base.ts'

// A two-ink landscape for the jacket, drawn in the colors of each book.
const bookplate = `<svg class="bookplate" viewBox="0 0 112 146" aria-hidden="true" fill="none">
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
</svg>`

const markup = (t: T) => `
<div class="mast">
  <h1><i class="shelf-mark" aria-hidden="true"></i>${t('我的书架', 'My bookshelf')}</h1>
  <button id="add" class="text-button">${t('＋ 添加书籍', '+ Add book')}</button>
</div>
<section id="jacket">
  ${bookplate}<i class="ribbon" aria-hidden="true"></i>
  <div class="jacket-type"><small id="status"></small><h2 id="title"></h2>
    <div id="progress"><div class="figures"><b id="percent"></b><span id="left"></span></div><div id="bar"></div></div>
  </div>
</section>
<section class="desk">
  <div class="heading"><h2 id="work-title"></h2>
    <button class="text-button" id="edit">${t('编辑书籍', 'Edit book')}</button>
    <button class="text-button" id="cancel">${t('取消', 'Cancel')}</button></div>
  <form id="form" novalidate>
    <label class="name-field details">${t('书名', 'Book title')}<input id="name" required maxlength="80" autocomplete="off"></label>
    <label class="total-field details">${t('总页数', 'Total pages')}<input id="total" type="number" inputmode="numeric" min="1" required></label>
    <label class="page-field"><span class="page-label">${t('读到第几页', 'Current page')}</span>
      <span class="page-input"><input id="page" type="number" inputmode="numeric" min="0" required><span id="out-of"></span></span></label>
    <button id="record" class="solid" type="submit"></button><button type="button" id="advance"></button>
  </form>
  <div class="actions" id="manage">
    <button id="finish" class="text-button">${t('标为读完', 'Mark as finished')}</button>
    <button id="remove" class="text-button">${t('移除此书', 'Remove book')}</button>
  </div>
  <div id="confirm" hidden><p id="question"></p><div class="actions">
    <button id="keep">${t('保留', 'Keep book')}</button>
    <button id="discard">${t('确认移除', 'Remove book')}</button>
  </div></div>
</section>
<section id="shelf">
  <div class="heading"><h2>${t('架上藏书', 'On the shelf')}</h2><span id="count"></span></div>
  <div id="books" aria-label="${t('选择书籍', 'Choose a book')}"></div><div class="ledge" aria-hidden="true"></div>
</section>`

const styles = `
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
`

const behavior = String.raw`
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
`

export const reading = (t: T): Page => ({
  html: markup(t),
  css: styles,
  js: behavior,
  test: "pocketTest.fill('#name','Test book');pocketTest.fill('#total','100');pocketTest.fill('#page','40');pocketTest.click('#form button');pocketTest.expectText('#percent','40%')",
})
