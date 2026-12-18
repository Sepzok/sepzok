import type { CreateReplayFixture, CreateReplayPhase } from '../createReplayTypes.ts'

const LAYOUT_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <title>记花销</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <main id="app">
    <h1>记花销</h1>
    <p class="sum" id="sum">合计 0</p>
    <form id="add-form">
      <label>金额 <input id="amount" type="text" inputmode="decimal" autocomplete="off" /></label>
      <label>备注 <input id="note" type="text" autocomplete="off" /></label>
      <button type="submit">加上</button>
    </form>
    <ul id="list"></ul>
    <p id="empty" class="empty">还没有记录</p>
  </main>
  <script src="./main.js"></script>
</body>
</html>
`

const LAYOUT_CSS = `:root {
  --vvh: 100dvh;
  --paper: #f4f6fa;
  --ink: #14201a;
  --muted: #5c6b63;
  --line: #d8dee6;
  --accent: #0f8f5c;
}
* { box-sizing: border-box; }
html, body {
  margin: 0;
  min-height: var(--vvh, 100dvh);
  background: var(--paper);
  color: var(--ink);
  font-family: system-ui, "PingFang SC", sans-serif;
}
#app {
  padding: calc(20px + var(--safe-t, env(safe-area-inset-top, 0px))) 20px calc(24px + env(safe-area-inset-bottom));
  max-width: 28rem;
  margin: 0 auto;
}
h1 { font-size: 1.35rem; margin: 0 0 8px; }
.sum { margin: 0 0 16px; color: var(--muted); font-size: 1rem; }
form { display: grid; gap: 10px; margin-bottom: 16px; }
label { display: grid; gap: 4px; font-size: 0.9rem; }
input, button {
  appearance: none;
  border: 1px solid var(--line);
  border-radius: 8px;
  font: inherit;
  padding: 10px 12px;
  background: #fff;
  color: inherit;
}
button {
  background: var(--accent);
  color: #fff;
  border-color: transparent;
  min-height: 44px;
}
.empty { color: var(--muted); }
#list { list-style: none; padding: 0; margin: 0; }
`

const FILL_JS = `function byId(id) {
  return document.getElementById(id)
}
var KEY = 'pocket.expense.v1'
function loadRows() {
  try {
    var raw = localStorage.getItem(KEY)
    var rows = raw ? JSON.parse(raw) : []
    return Array.isArray(rows) ? rows : []
  } catch (err) {
    return []
  }
}
function saveRows(rows) {
  try {
    localStorage.setItem(KEY, JSON.stringify(rows))
  } catch (err) {}
}
function render(rows) {
  rows = Array.isArray(rows) ? rows : loadRows()
  var list = byId('list')
  var empty = byId('empty')
  var sumEl = byId('sum')
  if (!list || !empty || !sumEl) return
  list.innerHTML = ''
  var total = 0
  rows.forEach(function (row) {
    total += Number(row.amount) || 0
    var li = document.createElement('li')
    li.textContent = row.amount + (row.note ? ' · ' + row.note : '')
    list.appendChild(li)
  })
  empty.hidden = rows.length > 0
  sumEl.textContent = '合计 ' + total
}
function bind() {
  var form = byId('add-form')
  if (form) {
    form.addEventListener('submit', function (event) {
      event.preventDefault()
      var amountEl = byId('amount')
      var noteEl = byId('note')
      var amount = amountEl && 'value' in amountEl ? String(amountEl.value || '').trim() : ''
      var note = noteEl && 'value' in noteEl ? String(noteEl.value || '').trim() : ''
      if (!amount) return
      var rows = loadRows()
      rows.unshift({ amount: amount, note: note })
      saveRows(rows)
      if (amountEl && 'value' in amountEl) amountEl.value = ''
      if (noteEl && 'value' in noteEl) noteEl.value = ''
      render(rows)
    })
  }
  render()
}
bind()
`

const LAYOUT_CSS_ITERATE = LAYOUT_CSS.replace(
  'h1 { font-size: 1.35rem; margin: 0 0 8px; }',
  'h1 { font-size: 1.75rem; margin: 0 0 8px; }',
)

const FILL_ITERATE_CSS = LAYOUT_CSS_ITERATE.replace(
  '.sum { margin: 0 0 16px; color: var(--muted); font-size: 1rem; }',
  '.sum { margin: 0 0 16px; color: var(--muted); font-size: 1.65rem; }',
)

const EXPENSE_UI_TEST = `pocketTest.run(function () {
  var total = Number(document.getElementById('sum').textContent.replace('合计 ', ''))
  pocketTest.fill('#amount', '12')
  pocketTest.fill('#note', '午餐')
  pocketTest.click('#add-form button')
  pocketTest.expectText('#list li:first-child', '12 · 午餐')
  pocketTest.expectText('#sum', '合计 ' + (total + 12))
})
`

// Each edit follows a sealed edition. Submit the full checklist before writing
// and check the existing app's main flow before finishing the new edition.
function expenseEdit(label: string, path: string, contents: string): CreateReplayPhase {
  const plan = (status: 'doing' | 'done') => ({
    name: 'update_create_plan',
    arguments: {
      name: '记花销',
      icon: { id: 'wallet', color: '#f0f5f2', background: '#0f766e' },
      items: [
        { id: 'i1', label: '加一笔', status: 'done' },
        { id: 'i2', label: '看合计', status: 'done' },
        { id: 'i3', label, status },
      ],
    },
  })
  return {
    completions: [
      {
        tools: [
          { name: 'read_file', arguments: { path } },
          plan('doing'),
          { name: 'write_file', path, contents },
          plan('done'),
          { name: 'check_preview' },
          { name: 'run_tests', arguments: { suite: 'ui' } },
          { name: 'finish' },
        ],
      },
    ],
  }
}

export const CREATE_EXPENSE_FIXTURE: CreateReplayFixture = {
  id: 'expense-v1',
  entry: 'empty-brief',
  brief: {
    prompt: '记花销，能加一笔和看合计',
    form: 'app',
    surface: 'light',
  },
  noTools: {
    intent: { id: 'brief' },
    ideas: [
      { title: '记花销', goal: '能加一笔和看合计' },
      { title: '喝水记录', goal: '按杯记下今天喝了几杯' },
    ],
    brief: {
      recap: '对照后开始制作',
      followUps: [],
      minutes: 3,
    },
    // Diverse kernels so rewrite usually skips; e2e adoptSeed reads mix body.
    brainstorm: {
      parts: [
        '地铁',
        '单手',
        '嘈杂',
        '摸鱼',
        '便签',
        '排队',
        '雨天',
        '夜班',
        '锁屏',
        '倒计时',
        '拍照',
        '通勤',
        '耳机',
        '电梯',
        '阳台',
        '厨房',
        '走路',
        '会议',
        '等车',
        '便利店',
      ],
      mixes: [
        {
          mix: '地铁+单手',
          idea: '通勤挤车时单手点一下记下要买的东西',
        },
        {
          mix: '嘈杂+便签',
          idea: '吵闹场合用便签条记下待会儿要回的话',
        },
        {
          mix: '雨天+倒计时',
          idea: '等雨停时开个倒计时提醒出门',
        },
        {
          mix: '夜班+锁屏',
          idea: '夜班间隙在锁屏看还差几分钟休息',
        },
        {
          mix: '排队+拍照',
          idea: '排队时拍货架照，回家再对照补货',
        },
        {
          mix: '厨房+会议',
          idea: '开会前在厨房备料清单勾完再出门',
        },
        {
          mix: '电梯+走路',
          idea: '下电梯后按步数记今天走动了多少',
        },
        {
          mix: '等车+耳机',
          idea: '等车时用耳机听一段今日待办摘要',
        },
      ],
    },
  },
  plan: {
    completions: [
      {
        tools: [
          {
            name: 'update_create_plan',
            arguments: {
              plan: ['加一笔', '看合计'],
              name: '记花销',
              icon: { id: 'wallet', color: '#f0f5f2', background: '#0f766e' },
            },
          },
        ],
      },
    ],
  },
  layout: {
    completions: [
      {
        tools: [
          { name: 'read_file', arguments: { path: 'index.html' } },
          { name: 'read_file', arguments: { path: 'styles.css' } },
          { name: 'read_file', arguments: { path: 'main.js' } },
          { name: 'write_file', path: 'index.html', contents: LAYOUT_HTML },
          { name: 'write_file', path: 'styles.css', contents: LAYOUT_CSS },
          { name: 'write_file', path: 'main.js', contents: FILL_JS },
          { name: 'write_file', path: 'tests/ui.js', contents: EXPENSE_UI_TEST },
          {
            name: 'set_meta',
            arguments: {
              colorScheme: 'light',
              themeColor: '#f4f6fa',
            },
          },
          {
            name: 'update_create_plan',
            arguments: {
              name: '记花销',
              icon: { id: 'wallet', color: '#f0f5f2', background: '#0f766e' },
              items: [
                { id: 'i1', label: '加一笔', status: 'done' },
                { id: 'i2', label: '看合计', status: 'done' },
              ],
            },
          },
          { name: 'check_preview' },
          { name: 'run_tests', arguments: { suite: 'ui' } },
          { name: 'finish' },
        ],
      },
    ],
  },
  layoutIterate: expenseEdit('放大标题', 'styles.css', LAYOUT_CSS_ITERATE),
  fill: expenseEdit('保存每笔花销', 'main.js', FILL_JS),
  fillIterate: expenseEdit('放大合计金额', 'styles.css', FILL_ITERATE_CSS),
}

export const CREATE_REMIX_FIXTURE: CreateReplayFixture = {
  ...CREATE_EXPENSE_FIXTURE,
  id: 'remix-v1',
  entry: 'remix',
  remix: { exampleId: 'sepzok-ledger' },
}
