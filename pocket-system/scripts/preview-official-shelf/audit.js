const SLUGS = [
  'water-sip', 'habit-dots', 'countdown-board', 'packing-kit',
  'recipe-box', 'tip-split', 'focus-timer', 'plant-care', 'gift-notes',
  'color-cards', 'caption-strip', 'breath-box', 'grocery-run', 'movie-pick',
  'stretch-desk', 'snake-lane', 'word-guess', 'mines-grid', 'slide-fifteen',
  'connect-four', 'match-three', 'piano-tap', 'solitaire-klondike', 'tetris-drop',
  'idiom-chain', 'sudoku-nine', 'reversi-local',
]

function measure(doc, win) {
  const hiddenLeaks = [...doc.querySelectorAll('[hidden]')].filter((el) => {
    const d = win.getComputedStyle(el).display
    return d !== 'none'
  }).map((el) => el.id || el.className || el.tagName)

  const overflowX = doc.documentElement.scrollWidth > 375 + 2
  const smallBtns = [...doc.querySelectorAll('button')].filter((b) => {
    const r = b.getBoundingClientRect()
    return r.width > 0 && r.height > 0 && (r.height < 40 || r.width < 36)
  }).map((b) => (b.textContent || '').trim().slice(0, 12))

  const nativeSelect = doc.querySelectorAll('select').length
  const alerts = /alert\s*\(|confirm\s*\(|prompt\s*\(/.test(doc.documentElement.innerHTML) ? 1 : 0
  const cells = (doc.getElementById('field') || doc.getElementById('board') || doc.getElementById('well') || { children: [] }).children.length
  const bg = win.getComputedStyle(doc.body).backgroundColor
  return { hiddenLeaks, overflowX, smallBtns, nativeSelect, alerts, cells, bg, title: doc.title }
}

function loadOne(slug) {
  return new Promise((resolve) => {
    const iframe = document.createElement('iframe')
    iframe.src = '../../src/lib/presets/' + slug + '/index.html?audit=1'
    iframe.width = 375
    iframe.height = 812
    const timer = setTimeout(() => {
      iframe.remove()
      resolve({ slug, error: 'timeout' })
    }, 4000)
    iframe.addEventListener('load', () => {
      clearTimeout(timer)
      try {
        const doc = iframe.contentDocument
        const win = iframe.contentWindow
        const data = measure(doc, win)
        iframe.remove()
        resolve({ slug, ...data })
      } catch (err) {
        iframe.remove()
        resolve({ slug, error: String(err) })
      }
    })
    document.body.appendChild(iframe)
  })
}

async function run() {
  const rows = []
  for (const slug of SLUGS) rows.push(await loadOne(slug))
  const report = document.getElementById('report')
  const fails = rows.filter((r) => r.error || (r.hiddenLeaks && r.hiddenLeaks.length) || r.overflowX || r.nativeSelect || (r.smallBtns && r.smallBtns.length))
  const table = document.createElement('table')
  table.innerHTML = '<thead><tr><th>slug</th><th>title</th><th>hidden leak</th><th>overflowX</th><th>small btn</th><th>select</th><th>cells</th><th>err</th></tr></thead>'
  const tb = document.createElement('tbody')
  rows.forEach((r) => {
    const tr = document.createElement('tr')
    const leak = (r.hiddenLeaks || []).join(',')
    const small = (r.smallBtns || []).join(',')
    const bad = r.error || leak || r.overflowX || r.nativeSelect || small
    tr.innerHTML = [
      r.slug,
      r.title || '',
      leak || '—',
      r.overflowX ? 'YES' : '—',
      small || '—',
      r.nativeSelect || '—',
      r.cells ?? '—',
      r.error || '—',
    ].map((c, i) => '<td class="' + (bad && i > 1 && c !== '—' ? 'fail' : 'ok') + '">' + c + '</td>').join('')
    tb.appendChild(tr)
  })
  table.appendChild(tb)
  report.textContent = ''
  const p = document.createElement('p')
  p.textContent = '检验 ' + rows.length + ' · 可疑 ' + fails.length
  report.appendChild(p)
  report.appendChild(table)
}

run()
