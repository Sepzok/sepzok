import type { Page, T } from '../base.ts'

const markup = (t: T) => `
<div id="home">
  <div class="mast">
    <h1>${t('吃什么', 'Menu spin')}</h1>
    <button class="text-button" id="edit">${t('编辑清单', 'Edit menu')}</button>
  </div>
  <div class="menu-bar">
    <label class="menu-picker"><select id="menus" aria-label="${t('美食清单', 'Food menus')}"></select></label>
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
      <span>${t('避开上次结果', 'Skip last pick')}</span></label>
    <button id="spin"><span aria-hidden="true">↻</span> ${t('转一转', 'Spin wheel')}</button>
  </div>
</div>
<div id="editor" role="group" aria-labelledby="editor-title" hidden>
  <div class="mast"><h2 id="editor-title"></h2></div>
  <label for="menu-name">${t('清单名称', 'Menu name')}</label>
  <input id="menu-name" maxlength="48" required>
  <label for="list">${t('菜名', 'Dishes')} <small id="dish-limit"></small></label>
  <textarea id="list" rows="6" maxlength="320"></textarea>
  <div class="editor-actions">
    <button type="button" id="remove" class="text-button">${t('删除清单', 'Delete menu')}</button>
    <button class="text-button" type="button" id="cancel">${t('取消', 'Cancel')}</button>
    <button id="save-menu" type="button">${t('保存清单', 'Save menu')}</button>
  </div>
</div>`

const styles = `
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
`

const behavior = String.raw`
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
`

export const wheel = (t: T): Page => ({
  html: markup(t), css: styles, js: behavior,
  test: "pocketTest.click('#edit');pocketTest.fill('#list','Rice');pocketTest.click('#save-menu');pocketTest.click('#spin');pocketTest.expectText('#choice','Rice')",
})
