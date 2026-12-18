/**
 * 成语接龙 — 家长陪学 · 末字接龙 · 八轮一局
 * 词表均为常用四字成语。pocket-idiom-chain-*
 */
const PREFIX = 'pocket-idiom-chain-'
const KEYS = { best: PREFIX + 'best' }
const ROUNDS = 8

const IDIOMS = [
  { w: '温故知新', e: '复习已经学过的，能有新的体会。' },
  { w: '新陈代谢', e: '旧的不断离去，新的不断生长，是常态。' },
  { w: '谢天谢地', e: '表示庆幸或感激，事情总算有了着落。' },
  { w: '地大物博', e: '土地辽阔，物产丰富。' },
  { w: '博古通今', e: '对古代和现代的事情都通晓。' },
  { w: '今非昔比', e: '现在和过去比，变化已经很大。' },
  { w: '比比皆是', e: '到处都是，非常多。' },
  { w: '是非曲直', e: '事情的对与错、合理与不合理。' },
  { w: '直截了当', e: '说话做事干脆，不绕弯子。' },
  { w: '当机立断', e: '在紧要时刻立刻做出决断。' },
  { w: '断章取义', e: '不顾全文，只截取片段来解释，容易歪曲原意。' },
  { w: '义不容辞', e: '从道义上说，这件事不能推辞。' },
  { w: '辞旧迎新', e: '告别旧的一年，迎接新的一年。' },
  { w: '开门见山', e: '一开头就进入正题，不绕圈子。' },
  { w: '山清水秀', e: '山水风景清丽美好。' },
  { w: '秀外慧中', e: '外表秀美，内心聪慧。' },
  { w: '中西合璧', e: '把中西两方面的长处结合起来。' },
  { w: '璧合珠联', e: '美好的事物聚集在一起。' },
  { w: '联翩而至', e: '接连不断地到来。' },
  { w: '至理名言', e: '最正确、最有道理的话。' },
  { w: '言而有信', e: '说话算数，守信用。' },
  { w: '举一反三', e: '从一件事类推到许多同类的事。' },
  { w: '三思而行', e: '反复考虑以后再做。' },
  { w: '行云流水', e: '文章或动作自然流畅，毫不做作。' },
  { w: '水落石出', e: '事情的真相完全显露出来。' },
  { w: '出人头地', e: '超出一般人，有所成就。' },
  { w: '手不释卷', e: '书本不离手，形容学习勤奋。' },
  { w: '卷土重来', e: '失败以后重新积蓄力量再来。' },
  { w: '来日方长', e: '未来的日子还很长，不必急于一时。' },
  { w: '画蛇添足', e: '做了多余的事，反而变得不恰当。' },
  { w: '足智多谋', e: '智慧高，办法多。' },
  { w: '谋事在人', e: '事情能不能成，先要靠人去努力。' },
  { w: '人定胜天', e: '人的努力可以克服很大的困难。' },
  { w: '天经地义', e: '理所当然、不容置疑的道理。' },
  { w: '绝处逢生', e: '在几乎没有出路的时候，又找到了办法。' },
  { w: '生龙活虎', e: '精力旺盛，活泼有力。' },
]

function byId(id) { return document.getElementById(id) }

let toastTimer = null
function showToast(msg) {
  const el = byId('toast')
  if (!el) return
  el.hidden = false
  el.textContent = msg
  el.classList.add('is-on')
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { el.classList.remove('is-on'); el.hidden = true }, 2200)
}

function loadBest() {
  try { return Number(localStorage.getItem(KEYS.best)) || 0 }
  catch { showToast('本地数据读取失败'); return 0 }
}
function saveBest(n) {
  try { localStorage.setItem(KEYS.best, String(n)); return true }
  catch { showToast('本地保存失败'); return false }
}

function installViewport() {
  if (window.__sepzokLayoutAssistInjected) return
  window.__sepzokLayoutAssistInjected = true
  const root = document.documentElement
  const apply = () => {
    const vv = window.visualViewport
    root.style.setProperty('--vvh', (vv ? vv.height : window.innerHeight) + 'px')
  }
  apply()
  window.visualViewport?.addEventListener('resize', apply)
  window.addEventListener('resize', apply)
}

function lastChar(w) { return w.charAt(w.length - 1) }
function firstChar(w) { return w.charAt(0) }

function byWord(w) { return IDIOMS.find((it) => it.w === w) }

function outgoing(word, used) {
  const ch = lastChar(word)
  return IDIOMS.filter((it) => firstChar(it.w) === ch && it.w !== word && !used.has(it.w))
}

function findPath(start, need, used) {
  if (need === 0) return []
  const opts = outgoing(start, used)
  for (let i = opts.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const t = opts[i]; opts[i] = opts[j]; opts[j] = t
  }
  for (let i = 0; i < opts.length; i++) {
    const next = opts[i].w
    used.add(next)
    const rest = findPath(next, need - 1, used)
    if (rest) return [next].concat(rest)
    used.delete(next)
  }
  return null
}

function buildSet() {
  const starts = IDIOMS.slice()
  for (let i = starts.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const t = starts[i]; starts[i] = starts[j]; starts[j] = t
  }
  for (let s = 0; s < starts.length; s++) {
    const used = new Set([starts[s].w])
    const path = findPath(starts[s].w, ROUNDS, used)
    if (path && path.length === ROUNDS) return { start: starts[s].w, path }
  }
  return null
}

function pickDistractors(needFirst, avoid) {
  const pool = IDIOMS.filter((it) => firstChar(it.w) !== needFirst && !avoid.has(it.w))
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const t = pool[i]; pool[i] = pool[j]; pool[j] = t
  }
  return pool.slice(0, 2).map((it) => it.w)
}

function shuffle(list) {
  const d = list.slice()
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const t = d[i]; d[i] = d[j]; d[j] = t
  }
  return d
}

let best = loadBest()
let view = 'intro'
let pack = null
let round = 0
let correct = 0
let streak = 0
let lastOk = false
let lastWord = ''

function setView(name) {
  view = name
  ;['intro', 'play', 'explain', 'summary'].forEach((id) => {
    const el = byId('view-' + id)
    if (el) el.hidden = id !== name
  })
  byId('app').dataset.view = name
  const sub = { intro: '末字开头 · 八轮一局', play: '家长陪学', explain: '读给孩子听', summary: '本局结束' }
  byId('page-sub').textContent = sub[name] || '家长陪学'
}

function renderBest() {
  byId('best-streak').textContent = String(best)
}

function startSet() {
  pack = buildSet()
  if (!pack) { showToast('词表接不上，请再试一次'); return }
  round = 0
  correct = 0
  streak = 0
  renderPlay()
  setView('play')
}

function currentWord() {
  return round === 0 ? pack.start : pack.path[round - 1]
}

function renderPlay() {
  const cur = currentWord()
  const need = lastChar(cur)
  byId('progress').textContent = (round + 1) + ' / ' + ROUNDS
  byId('current').textContent = cur
  byId('link-hint').textContent = '下一句须以「' + need + '」字开头'
  const right = pack.path[round]
  const avoid = new Set([cur, right])
  const opts = shuffle([right].concat(pickDistractors(need, avoid)))
  const host = byId('choices')
  host.textContent = ''
  opts.forEach((w) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'choice'
    b.textContent = w
    b.addEventListener('click', () => pick(w))
    host.appendChild(b)
  })
}

function pick(w) {
  const cur = currentWord()
  const need = lastChar(cur)
  const right = pack.path[round]
  lastOk = firstChar(w) === need && w === right
  lastWord = lastOk ? w : right
  if (lastOk) {
    correct += 1
    streak += 1
    if (streak > best) { best = streak; saveBest(best) }
  } else {
    streak = 0
  }
  const item = byWord(lastWord)
  const badge = byId('explain-badge')
  badge.textContent = lastOk ? '接上了' : '这句接不上'
  badge.className = 'badge ' + (lastOk ? 'is-ok' : 'is-bad')
  byId('explain-word').textContent = lastWord
  byId('explain-body').textContent = item ? item.e : ''
  byId('explain-note').textContent = lastOk
    ? '末字是「' + lastChar(lastWord) + '」。可以让孩子跟着读一遍。'
    : '上一句末字是「' + need + '」，应接「' + right + '」。'
  byId('btn-next').textContent = round >= ROUNDS - 1 ? '看本局结果' : '下一轮'
  setView('explain')
}

function goNext() {
  if (round >= ROUNDS - 1) {
    byId('summary-score').textContent = correct + ' / ' + ROUNDS
    let note = correct === ROUNDS
      ? '八轮都接上了。可以再开一局，换一条链。'
      : correct >= 5
        ? '大部分接上了。错的那几句，可以再读一遍释义。'
        : '先把释义读熟，再来一局。接龙看的是末字，不是意思相近。'
    note += ' 本机最长连对 ' + best + '。'
    byId('summary-note').textContent = note
    setView('summary')
    return
  }
  round += 1
  renderPlay()
  setView('play')
}

installViewport()
byId('btn-start').addEventListener('click', startSet)
byId('btn-next').addEventListener('click', goNext)
byId('btn-again').addEventListener('click', startSet)
byId('btn-home').addEventListener('click', () => { setView('intro'); renderBest() })
renderBest()
setView('intro')
