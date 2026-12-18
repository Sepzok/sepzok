/**
 * 家常匣 — 单张菜谱卡 + 目录条 + 收藏 / 查找
 * storage: pocket-recipe-box-*
 */
const PREFIX = 'pocket-recipe-box-'
const KEYS = { recipes: PREFIX + 'recipes', current: PREFIX + 'current', seeded: PREFIX + 'seeded' }

function byId(id) { return document.getElementById(id) }
function uid() {
  return crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + '-' + Math.random().toString(36).slice(2, 7)
}

let toastTimer = null
function showToast(msg) {
  const el = byId('toast')
  if (!el) return
  el.hidden = false; el.textContent = msg; el.classList.add('is-on')
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { el.classList.remove('is-on'); el.hidden = true }, 2400)
}

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch { showToast('本地数据读取失败'); return fallback }
}
function saveJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true }
  catch { showToast('本地保存失败，空间可能已满'); return false }
}

function lines(text) {
  return String(text || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
}

function seedRecipes() {
  return [
    {
      id: uid(),
      title: '番茄炒蛋',
      servings: 2,
      fav: true,
      ingredients: ['番茄 2 个', '鸡蛋 3 个', '盐 少许', '糖 一小撮', '油 适量'],
      steps: ['鸡蛋打散，加少许盐。', '番茄切块。', '热锅倒油，先炒蛋盛起。', '下番茄炒出汁，加糖调味。', '倒回鸡蛋翻匀即可。'],
    },
    {
      id: uid(),
      title: '葱油面',
      servings: 1,
      fav: false,
      ingredients: ['干面 1 把', '小葱 3 根', '生抽 1 勺', '香油 几滴', '盐 少许'],
      steps: ['面条煮至刚好。', '葱切末，热油泼香。', '碗底放生抽、盐、香油。', '捞面入碗，浇葱油拌匀。'],
    },
  ]
}

function ensureSeed() {
  if (localStorage.getItem(KEYS.seeded)) return
  const existing = loadJSON(KEYS.recipes, null)
  if (!Array.isArray(existing) || !existing.length) {
    const seeded = seedRecipes()
    saveJSON(KEYS.recipes, seeded)
    localStorage.setItem(KEYS.current, seeded[0].id)
  }
  localStorage.setItem(KEYS.seeded, '1')
}

function installKeyboardAssist() {
  if (window.__sepzokLayoutAssistInjected) return
  window.__sepzokLayoutAssistInjected = true
  const root = document.documentElement
  const apply = () => {
    const vv = window.visualViewport
    if (!vv) { root.style.setProperty('--vvh', window.innerHeight + 'px'); return }
    root.style.setProperty('--vvh', vv.height + 'px')
  }
  apply()
  window.visualViewport?.addEventListener('resize', apply)
  window.addEventListener('resize', apply)
  document.addEventListener('focusin', (e) => {
    const t = e.target
    if (!(t instanceof HTMLElement) || !t.matches('textarea, input')) return
    window.setTimeout(() => t.scrollIntoView({ block: 'center', behavior: 'smooth' }), 120)
  })
}

ensureSeed()
installKeyboardAssist()

/** @type {{ id: string, title: string, servings: number, fav: boolean, ingredients: string[], steps: string[] }[]} */
let recipes = loadJSON(KEYS.recipes, [])
if (!Array.isArray(recipes)) recipes = []
recipes = recipes.map((r) => ({
  id: String(r.id || uid()),
  title: String(r.title || '未命名').slice(0, 20),
  servings: Math.max(1, Number(r.servings) || 1),
  fav: !!r.fav,
  ingredients: Array.isArray(r.ingredients) ? r.ingredients.map(String) : [],
  steps: Array.isArray(r.steps) ? r.steps.map(String) : [],
}))

let currentId = localStorage.getItem(KEYS.current) || (recipes[0] && recipes[0].id) || ''
if (currentId && !recipes.some((r) => r.id === currentId)) currentId = recipes[0] ? recipes[0].id : ''
let query = ''
/** @type {string | null} */
let editingId = null
let sheetMode = 'form'

function persist() {
  const ok = saveJSON(KEYS.recipes, recipes)
  if (ok) {
    try { localStorage.setItem(KEYS.current, currentId) }
    catch { showToast('本地保存失败，空间可能已满'); return false }
    publishListPreview()
  }
  return ok
}

function hasListPreview() {
  return typeof sepzok !== 'undefined' && sepzok.listPreview && typeof sepzok.listPreview.set === 'function'
}
function formatListPreview() {
  const r = currentRecipe()
  if (!r) return ''
  return r.title + ' · ' + r.servings + ' 人份'
}
function publishListPreview() {
  if (!hasListPreview()) return
  const text = formatListPreview()
  if (!text) {
    sepzok.listPreview.clear().catch(function () {})
    return
  }
  sepzok.listPreview.set({ text: text }).catch(function () {})
}
function currentRecipe() { return recipes.find((r) => r.id === currentId) || null }
function filtered() {
  const q = query.trim()
  if (!q) return recipes
  return recipes.filter((r) => r.title.indexOf(q) >= 0)
}

function openSheet(recipe) {
  editingId = recipe ? recipe.id : null
  sheetMode = 'form'
  byId('sheet-form').hidden = false
  byId('sheet-confirm').hidden = true
  byId('sheet-title').textContent = recipe ? '改这张' : '新菜'
  byId('btn-save').textContent = recipe ? '保存' : '收进匣里'
  byId('r-title').value = recipe ? recipe.title : ''
  byId('r-serv').value = recipe ? String(recipe.servings) : '2'
  byId('r-ing').value = recipe ? recipe.ingredients.join('\n') : ''
  byId('r-steps').value = recipe ? recipe.steps.join('\n') : ''
  byId('scrim').hidden = false
  byId('sheet').hidden = false
  document.body.classList.add('modal-open')
  window.setTimeout(() => byId('r-title').focus(), 50)
}
function openConfirm() {
  sheetMode = 'confirm'
  byId('sheet-form').hidden = true
  byId('sheet-confirm').hidden = false
  byId('sheet-title').textContent = '抽掉这张'
  byId('scrim').hidden = false
  byId('sheet').hidden = false
  document.body.classList.add('modal-open')
}
function closeSheet() {
  editingId = null
  byId('scrim').hidden = true
  byId('sheet').hidden = true
  document.body.classList.remove('modal-open')
}

function fillList(el, items) {
  el.textContent = ''
  items.forEach((t) => {
    const li = document.createElement('li')
    li.textContent = t
    el.appendChild(li)
  })
}

function renderCard(r) {
  const card = byId('recipe-card')
  if (!r) { card.hidden = true; return }
  card.hidden = false
  byId('card-title').textContent = r.title
  byId('card-serv').textContent = r.servings + ' 人份'
  const fav = byId('btn-fav')
  fav.textContent = r.fav ? '藏' : '收'
  fav.classList.toggle('is-on', r.fav)
  fav.setAttribute('aria-pressed', r.fav ? 'true' : 'false')
  fillList(byId('ing-list'), r.ingredients.length ? r.ingredients : ['还没有用料'])
  fillList(byId('step-list'), r.steps.length ? r.steps : ['还没有步骤'])
}

function render() {
  const list = filtered()
  if (currentId && !list.some((r) => r.id === currentId)) {
    currentId = list[0] ? list[0].id : ''
  }
  const strip = byId('index-strip')
  strip.textContent = ''
  list.forEach((r) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'index-tab' + (r.id === currentId ? ' is-on' : '') + (r.fav ? ' is-fav' : '')
    b.setAttribute('role', 'tab')
    b.setAttribute('aria-selected', r.id === currentId ? 'true' : 'false')
    b.textContent = r.title
    b.addEventListener('click', () => { currentId = r.id; persist(); render() })
    strip.appendChild(b)
  })
  const rec = currentRecipe()
  const visible = rec && list.some((r) => r.id === rec.id) ? rec : null
  renderCard(visible)
  const empty = byId('empty')
  if (!recipes.length) {
    empty.hidden = false
    empty.querySelector('.empty-title').textContent = '匣里还没有菜'
    empty.querySelector('.empty-lead').textContent = '点「新菜」写下用料与步骤。可收藏、可按菜名找。数据只在本机。'
  } else if (!list.length) {
    empty.hidden = false
    empty.querySelector('.empty-title').textContent = '没有叫这个名字的菜'
    empty.querySelector('.empty-lead').textContent = '换个词，或清空查找。'
  } else {
    empty.hidden = true
  }
}

byId('btn-add').addEventListener('click', () => openSheet(null))
byId('btn-edit').addEventListener('click', () => {
  const r = currentRecipe()
  if (r) openSheet(r)
})
byId('btn-ask-remove').addEventListener('click', () => {
  if (!currentRecipe()) return
  editingId = currentId
  openConfirm()
})
byId('btn-fav').addEventListener('click', () => {
  const r = currentRecipe()
  if (!r) return
  r.fav = !r.fav
  if (persist()) { showToast(r.fav ? '已收藏' : '已取消收藏'); render() }
})
byId('search').addEventListener('input', () => {
  query = byId('search').value || ''
  render()
})
byId('btn-close').addEventListener('click', closeSheet)
byId('scrim').addEventListener('click', closeSheet)
byId('btn-confirm-no').addEventListener('click', closeSheet)
byId('btn-confirm-yes').addEventListener('click', () => {
  const id = editingId || currentId
  recipes = recipes.filter((r) => r.id !== id)
  if (currentId === id) currentId = recipes[0] ? recipes[0].id : ''
  if (!persist()) return
  closeSheet(); showToast('已抽掉'); render()
})
byId('btn-save').addEventListener('click', () => {
  const title = (byId('r-title').value || '').trim()
  if (!title) { showToast('先写下菜名'); return }
  const serv = Math.max(1, Number(String(byId('r-serv').value || '').trim()) || 1)
  const ingredients = lines(byId('r-ing').value)
  const steps = lines(byId('r-steps').value)
  if (!ingredients.length) { showToast('至少写一项用料'); return }
  if (!steps.length) { showToast('至少写一步做法'); return }
  if (editingId) {
    const r = recipes.find((x) => x.id === editingId)
    if (!r) { showToast('菜谱不存在'); closeSheet(); return }
    r.title = title.slice(0, 20)
    r.servings = serv
    r.ingredients = ingredients
    r.steps = steps
    currentId = r.id
  } else {
    const r = {
      id: uid(), title: title.slice(0, 20), servings: serv, fav: false,
      ingredients, steps,
    }
    recipes.push(r)
    currentId = r.id
  }
  if (!persist()) return
  closeSheet(); showToast('已收进匣里'); render()
})

render()
publishListPreview()
