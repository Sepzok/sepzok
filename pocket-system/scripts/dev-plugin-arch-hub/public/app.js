import { renderDetail, renderIssues, renderKernel } from './detail.js'
import { dependencyGraph } from './graph.js'
import { renderImpact } from './impact-view.js'
import { matrixLegend, renderMatrix } from './matrix.js'
import { STATUS_LABEL, esc, hashFor, parseHash } from './util.js'

const state = {
  tab: 'assembly',
  arch: null,
  status: null,
  changes: null,
  commits: [],
  sel: null,
  q: '',
  pool: 'all',
  view: 'matrix',
  scope: { preset: 'head', repo: 'app', from: '', to: '', view: 'matrix' },
}
let gen = 0
const $ = (id) => document.getElementById(id)

const PRESETS = [
  ['worktree', '未提交改动'],
  ['head', '最近一次提交'],
  ['today', '今天'],
  ['week', '近 7 天'],
  ['range', '自选范围'],
]
const REPOS = [
  ['app', '应用仓'],
  ['assembly', '组装仓'],
  ['both', '两边'],
]

function showError(message) {
  const el = $('err')
  el.hidden = !message
  el.textContent = message ? `读取失败：${message}` : ''
}

/* ---------- hash <-> state ---------- */

function parseSel(raw) {
  const [kind, ...rest] = String(raw || '').split(':')
  const id = rest.join(':')
  return ['plugin', 'channel', 'point'].includes(kind) && id ? { kind, id } : null
}

function applyHash() {
  const { tab, params } = parseHash(location.hash)
  state.tab = tab
  state.sel = parseSel(params.get('sel'))
  if (tab === 'assembly') {
    state.q = params.get('q') || ''
    state.pool = ['open', 'commercial'].includes(params.get('pool')) ? params.get('pool') : 'all'
    state.view = params.get('view') === 'graph' ? 'graph' : 'matrix'
  }
  if (tab === 'impact') {
    const preset = params.get('preset')
    if (PRESETS.some(([id]) => id === preset)) state.scope.preset = preset
    const repo = params.get('repo')
    if (REPOS.some(([id]) => id === repo)) state.scope.repo = repo
    state.scope.from = params.get('from') || state.scope.from
    state.scope.to = params.get('to') || state.scope.to
    state.scope.view = params.get('view') === 'graph' ? 'graph' : 'matrix'
  }
}

function currentHash(tab = state.tab) {
  if (tab === 'assembly') {
    return hashFor('assembly', {
      sel: state.sel ? `${state.sel.kind}:${state.sel.id}` : '',
      q: state.q,
      pool: state.pool === 'all' ? '' : state.pool,
      view: state.view === 'graph' ? 'graph' : '',
    })
  }
  if (tab === 'impact') {
    const s = state.scope
    return hashFor('impact', {
      preset: s.preset,
      repo: s.repo,
      from: s.preset === 'range' ? s.from : '',
      to: s.preset === 'range' ? s.to : '',
      view: s.view === 'graph' ? 'graph' : '',
    })
  }
  return hashFor('progress', {})
}

function remember(push) {
  const next = currentHash()
  if (location.hash === next) return
  if (push) history.pushState(null, '', next)
  else history.replaceState(null, '', next)
}

/* ---------- loading ---------- */

async function getJson(url) {
  const res = await fetch(url, { cache: 'no-store' })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
  return data
}

async function loadBase() {
  const [arch, status] = await Promise.all([getJson('/api/architecture'), getJson('/api/status')])
  state.arch = arch
  state.status = status
  $('stamp').textContent = `读取于 ${new Date(arch.generatedAt).toLocaleTimeString('zh-CN')}`
}

async function loadCommits() {
  const repo = state.scope.repo === 'assembly' ? 'assembly' : 'app'
  state.commits = (await getJson(`/api/commits?repo=${repo}`)).commits || []
  const s = state.scope
  if (!s.from && state.commits.length) {
    s.from = state.commits[Math.min(5, state.commits.length - 1)].sha
  }
  if (!s.to && state.commits[0]) s.to = state.commits[0].sha
  paintCommits()
}

async function loadChanges() {
  const my = ++gen
  const s = state.scope
  if (s.preset === 'range' && s.repo === 'both') {
    state.changes = {
      available: false,
      sentence: '自选范围一次看一个仓，请改选应用仓或组装仓。',
      reason: '自选范围一次看一个仓，请改选应用仓或组装仓。',
    }
    paintImpact()
    return
  }
  try {
    if (s.preset === 'range' && !state.commits.length) {
      await loadCommits()
      if (my !== gen) return
    }
    const params = new URLSearchParams({ preset: s.preset, repo: s.repo })
    if (s.preset === 'range') {
      params.set('from', s.from)
      params.set('to', s.to)
    }
    state.changes = null
    paintImpact()
    const data = await getJson(`/api/changes?${params}`)
    if (my !== gen) return
    state.changes = data
    showError('')
    paintImpact()
  } catch (err) {
    if (my !== gen) return
    showError(err instanceof Error ? err.message : String(err))
  }
}

/* ---------- assembly tab ---------- */

function seg(testid, attr, items, current) {
  return `<span class="seg" data-testid="${testid}">${items
    .map(
      ([id, label]) =>
        `<button type="button" class="btn" ${attr}="${id}" aria-pressed="${current === id}">${label}</button>`,
    )
    .join('')}</span>`
}

function assemblyShell() {
  return `
    <div class="toolbar">
      <input id="q" class="search" type="text" placeholder="搜索插件或能力" value="${esc(state.q)}" autocomplete="off" />
      ${seg('pool-filter', 'data-pool', [['all', '全部'], ['open', '开源'], ['commercial', '商业']], state.pool)}
      ${seg('asm-view', 'data-asmview', [['matrix', '矩阵'], ['graph', '依赖图']], state.view)}
    </div>
    <div id="issues"></div>
    <div class="asm-grid">
      <div class="asm-main">
        <section class="layer" data-testid="layer-assembly">
          <div class="layer-head"><h2>渠道与插件</h2><span class="meta" id="asm-meta"></span></div>
          <div id="asm-body"></div>
        </section>
        <div class="flow">插件绑定的扩展点 ↓</div>
        <div id="kernel"></div>
      </div>
      <aside id="detail" class="detail" data-testid="detail"></aside>
    </div>`
}

function filteredPlugins() {
  const q = state.q.trim().toLowerCase()
  return state.arch.plugins.filter((p) => {
    if (state.pool !== 'all' && p.pool !== state.pool) return false
    if (!q) return true
    return (
      p.id.toLowerCase().includes(q) ||
      p.provides.some((x) => x.toLowerCase().includes(q)) ||
      p.slots.some((x) => x.toLowerCase().includes(q))
    )
  })
}

function paintAssembly() {
  const arch = state.arch
  if (!arch || state.tab !== 'assembly' || !$('asm-body')) return
  const wrap = document.querySelector('.matrix-wrap, .graph-wrap')
  const scroll = wrap ? { top: wrap.scrollTop, left: wrap.scrollLeft } : null
  const rows = filteredPlugins()
  $('asm-meta').textContent = `${arch.channels.length} 个渠道清单 · ${rows.length}/${arch.plugins.length} 个插件${arch.assemblyPresent ? '' : ' · 未接入组装仓：商业渠道与商业插件不在其中（启动环境需设置 SEPZOK_ASSEMBLY_ROOT）'}`
  $('asm-body').innerHTML =
    state.view === 'graph'
      ? dependencyGraph(arch, { rows, sel: state.sel })
      : renderMatrix(arch, { rows, channels: arch.channels, sel: state.sel }) + matrixLegend(false)
  $('issues').innerHTML = renderIssues(arch)
  $('kernel').innerHTML = renderKernel(arch, state.sel)
  $('detail').innerHTML = renderDetail(arch, state.sel)
  const next = document.querySelector('.matrix-wrap, .graph-wrap')
  if (next && scroll) {
    next.scrollTop = scroll.top
    next.scrollLeft = scroll.left
  }
  for (const b of document.querySelectorAll('[data-pool]')) {
    b.setAttribute('aria-pressed', String(b.dataset.pool === state.pool))
  }
  for (const b of document.querySelectorAll('[data-asmview]')) {
    b.setAttribute('aria-pressed', String(b.dataset.asmview === state.view))
  }
}

/* ---------- impact tab ---------- */

function impactShell() {
  return `
    <div class="scope" data-testid="lens-presets">
      ${seg('preset-buttons', 'data-preset', PRESETS, state.scope.preset)}
      ${seg('repo-buttons', 'data-repo', REPOS, state.scope.repo)}
      ${seg('impact-view', 'data-impactview', [['matrix', '矩阵'], ['graph', '依赖图']], state.scope.view)}
      <button type="button" class="btn" id="refresh">刷新</button>
    </div>
    <div id="custom" class="custom" hidden data-testid="commit-picker">
      <div><h3>起点（不含这一次）</h3><div class="commit-list" id="pick-from"></div></div>
      <div><h3>终点（含这一次）</h3><div class="commit-list" id="pick-to"></div></div>
      <button type="button" class="btn primary" id="apply-range">查看这段</button>
    </div>
    <p id="lens-line" class="lens-line"></p>
    <div id="impact-body"></div>`
}

function paintCommits() {
  if (!$('pick-from')) return
  const draw = (el, selected, which) => {
    el.innerHTML = state.commits
      .map(
        (c) => `<div class="commit-row">
          <button type="button" class="pick" data-sha="${esc(c.sha)}" data-which="${which}" aria-pressed="${selected === c.sha}">
            <div>${esc(c.subject)}</div><div class="when">${esc(c.date)} · ${esc(c.short)}</div>
          </button>
          <button type="button" class="once" data-once="${esc(c.sha)}">这一次</button>
        </div>`,
      )
      .join('')
  }
  draw($('pick-from'), state.scope.from, 'from')
  draw($('pick-to'), state.scope.to, 'to')
}

function paintImpact() {
  if (state.tab !== 'impact' || !$('impact-body')) return
  const s = state.scope
  for (const b of document.querySelectorAll('[data-preset]')) {
    b.setAttribute('aria-pressed', String(b.dataset.preset === s.preset))
  }
  for (const b of document.querySelectorAll('[data-repo]')) {
    b.setAttribute('aria-pressed', String(b.dataset.repo === s.repo))
  }
  for (const b of document.querySelectorAll('[data-impactview]')) {
    b.setAttribute('aria-pressed', String(b.dataset.impactview === s.view))
  }
  $('custom').hidden = s.preset !== 'range'
  $('lens-line').textContent = state.changes?.sentence || ''
  $('impact-body').innerHTML = renderImpact(state.arch, state.changes, state.sel, s.view)
}

/* ---------- progress tab ---------- */

function paintProgress() {
  const st = state.status
  const rows = st.phases
    .map(
      (p) => `<tr><td class="st ${esc(p.status)}">${esc(STATUS_LABEL[p.status] || p.status)}</td><td>${esc(p.title)}</td><td>${esc(p.summary)}</td></tr>`,
    )
    .join('')
  $('view').innerHTML = `<section class="layer">
    <div class="layer-head"><h2>渠道插件化开源</h2><span class="meta">${st.plan.found ? '计划已读' : '计划未读到'} · 已完成 ${st.counts.completed} / 进行中 ${st.counts.inProgress} / 未完成 ${st.counts.pending}</span></div>
    <table class="phases"><thead><tr><th>状态</th><th>阶段</th><th>内容</th></tr></thead><tbody>${rows}</tbody></table>
  </section>`
}

/* ---------- shell ---------- */

function paintTabs() {
  for (const b of document.querySelectorAll('[data-tab]')) {
    b.setAttribute('aria-selected', String(b.dataset.tab === state.tab))
  }
}

function renderTab() {
  paintTabs()
  showError('')
  if (!state.arch) return
  if (state.tab === 'assembly') {
    $('view').innerHTML = assemblyShell()
    paintAssembly()
  } else if (state.tab === 'impact') {
    $('view').innerHTML = impactShell()
    paintCommits()
    loadChanges()
  } else {
    paintProgress()
  }
}

function select(selection) {
  state.sel = selection
  if (state.tab === 'assembly') {
    remember(true)
    paintAssembly()
    return
  }
  state.tab = 'assembly'
  history.pushState(null, '', currentHash('assembly'))
  renderTab()
}

document.addEventListener('click', (event) => {
  const t = event.target
  const tab = t.closest('[data-tab]')
  if (tab) {
    const next = tab.dataset.tab
    if (next === state.tab) return
    state.tab = next
    history.pushState(null, '', currentHash(next))
    renderTab()
    return
  }
  const pick = t.closest('[data-select]')
  if (pick) {
    const sel = parseSel(pick.dataset.select)
    if (sel) select(sel)
    return
  }
  const pool = t.closest('[data-pool]')
  if (pool) {
    state.pool = pool.dataset.pool
    remember(false)
    paintAssembly()
    return
  }
  const asmView = t.closest('[data-asmview]')
  if (asmView) {
    state.view = asmView.dataset.asmview
    remember(false)
    paintAssembly()
    return
  }
  const impactView = t.closest('[data-impactview]')
  if (impactView) {
    state.scope.view = impactView.dataset.impactview
    remember(false)
    paintImpact()
    return
  }
  const preset = t.closest('[data-preset]')
  if (preset) {
    state.scope.preset = preset.dataset.preset
    if (state.scope.preset === 'range' && state.scope.repo === 'both') state.scope.repo = 'app'
    remember(false)
    loadChanges()
    return
  }
  const repo = t.closest('[data-repo]')
  if (repo) {
    state.scope.repo = repo.dataset.repo
    state.commits = []
    state.scope.from = ''
    state.scope.to = ''
    remember(false)
    loadChanges()
    return
  }
  const once = t.closest('[data-once]')
  if (once) {
    state.scope.from = once.dataset.once
    state.scope.to = once.dataset.once
    paintCommits()
    remember(false)
    loadChanges()
    return
  }
  const sha = t.closest('[data-sha]')
  if (sha) {
    state.scope[sha.dataset.which] = sha.dataset.sha
    paintCommits()
    return
  }
  if (t.closest('#apply-range') || t.closest('#refresh')) {
    remember(false)
    loadChanges()
  }
})

document.addEventListener('input', (event) => {
  if (event.target.id !== 'q') return
  state.q = event.target.value
  remember(false)
  paintAssembly()
})

window.addEventListener('hashchange', () => {
  applyHash()
  renderTab()
})

async function start() {
  applyHash()
  paintTabs()
  try {
    await loadBase()
    renderTab()
  } catch (err) {
    showError(err instanceof Error ? err.message : String(err))
  }
}

start()
