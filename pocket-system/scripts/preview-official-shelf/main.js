const APPS = [
  ['healthNews', '一口水', 'water-sip'],
  ['healthNews', '呼吸方', 'breath-box'],
  ['healthNews', '工位拉伸', 'stretch-desk'],
  ['productivity', '点阵习惯', 'habit-dots'],
  ['productivity', '聚餐分账', 'tip-split'],
  ['productivity', '一颗番茄', 'focus-timer'],
  ['journalLife', '倒数日', 'countdown-board'],
  ['journalLife', '出行匣', 'packing-kit'],
  ['journalLife', '家常匣', 'recipe-box'],
  ['journalLife', '绿植日历', 'plant-care'],
  ['journalLife', '送礼备忘', 'gift-notes'],
  ['journalLife', '配色卡', 'color-cards'],
  ['journalLife', '字幕条', 'caption-strip'],
  ['journalLife', '买菜单', 'grocery-run'],
  ['journalLife', '今晚看', 'movie-pick'],
  ['lightGames', '贪吃蛇', 'snake-lane'],
  ['lightGames', '五字猜', 'word-guess'],
  ['lightGames', '三消果', 'match-three'],
  ['lightGames', '节奏点', 'piano-tap'],
  ['lightGames', '方块落', 'tetris-drop'],
  ['boardGames', '扫雷格', 'mines-grid'],
  ['boardGames', '移格十五', 'slide-fifteen'],
  ['boardGames', '四子棋', 'connect-four'],
  ['boardGames', '纸牌接龙', 'solitaire-klondike'],
  ['boardGames', '数独九宫', 'sudoku-nine'],
  ['boardGames', '黑白棋', 'reversi-local'],
  ['parentLearn', '成语接龙', 'idiom-chain'],
]

const chips = document.getElementById('chips')
const grid = document.getElementById('grid')
const widthBtns = document.querySelector('.width-btns')
let domain = 'all'
let width = 375

function domains() {
  return ['all', ...new Set(APPS.map((a) => a[0]))]
}

function renderChips() {
  chips.textContent = ''
  domains().forEach((d) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = d === 'all' ? '全部' : d
    b.className = d === domain ? 'is-on' : ''
    b.addEventListener('click', () => { domain = d; render() })
    chips.appendChild(b)
  })
}

function render() {
  renderChips()
  grid.textContent = ''
  APPS.filter((a) => domain === 'all' || a[0] === domain).forEach(([d, name, slug]) => {
    const card = document.createElement('article')
    card.className = 'card'
    const h = document.createElement('h2')
    h.textContent = name + ' · ' + slug + ' · ' + d
    const wrap = document.createElement('div')
    wrap.className = 'frame-wrap'
    const iframe = document.createElement('iframe')
    iframe.src = '../../src/lib/presets/' + slug + '/index.html'
    iframe.style.width = width + 'px'
    iframe.title = name
    wrap.appendChild(iframe)
    card.appendChild(h)
    card.appendChild(wrap)
    grid.appendChild(card)
  })
}

document.querySelectorAll('[data-width]').forEach((b) => {
  b.addEventListener('click', () => {
    width = Number(b.getAttribute('data-width'))
    document.querySelectorAll('[data-width]').forEach((x) => x.classList.toggle('is-on', x === b))
    render()
  })
})

render()
