import type { Page, T } from '../base.ts'

// The illustrations are cut from simple shapes, like a two-ink print on paper.
const engravings = `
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
</svg>`

const sky = `<svg class="sky" viewBox="0 0 172 92" fill="none" aria-hidden="true">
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
</svg>`

const layout = (t: T) => `${engravings}
<section id="game">
  <div class="mast">${sky}<h1>${t('翻牌配对', 'Pairs')}</h1><p id="hint" role="status"></p></div>
  <div class="controls">
    <div><span class="label" id="level-label">${t('每局对数', 'Pairs per game')}</span>
      <div id="levels" role="group" aria-labelledby="level-label"></div></div>
    <div class="stat"><span class="label">${t('步数', 'Moves')}</span><b id="moves"></b></div>
    <div class="stat"><span class="label">${t('最佳', 'Best')}</span><b id="best"></b></div>
  </div>
  <div id="board" role="group" aria-label="${t('牌桌', 'Card table')}"></div>
  <div class="foot">
    <div><span id="pairs"></span><div class="track" aria-hidden="true"><i id="filled"></i></div></div>
    <button id="reset"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M3 6h3c5 0 7 12 12 12h3m-4-4 4 4-4 4M3 18h3c2 0 4-3 5-5m3-5c1-1 2-2 4-2h3m-4-4 4 4-4 4"/>
    </svg><span></span></button>
  </div>
</section>`

const styles = `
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
`

const behavior = String.raw`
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
`

export const memory = (t: T): Page => ({
  html: layout(t),
  css: styles,
  js: behavior,
  test: "pocketTest.click('#reset');pocketTest.click('#board button');pocketTest.click('#board button:nth-child(2)');pocketTest.expectText('#moves','1')",
})
