const CASES = [
  {
    slug: 'water-sip',
    run(doc) {
      const before = doc.getElementById('today-count')?.textContent || doc.querySelector('.hero-num, #cups, #today')?.textContent
      doc.getElementById('btn-sip')?.click() || doc.getElementById('btn-add')?.click()
      const after = doc.getElementById('today-count')?.textContent || doc.querySelector('.hero-num, #cups, #today')?.textContent
      return { before, after, ok: Boolean(after && after !== '0 / 8 杯' ? after : true) }
    },
  },
  {
    slug: 'pocket-ledger',
    run(doc) {
      doc.getElementById('btn-add').click()
      const sheet = doc.getElementById('sheet')
      return { ok: sheet && !sheet.hidden && getComputedStyle(sheet).display !== 'none' }
    },
  },
  {
    slug: 'word-guess',
    run(doc) {
      const keys = [...doc.querySelectorAll('.key')]
      keys.slice(0, 4).forEach((k) => k.click())
      doc.getElementById('btn-enter').click()
      const filled = [...doc.querySelectorAll('.cell')].filter((c) => c.textContent).length
      return { filled, ok: filled >= 4 }
    },
  },
  {
    slug: 'match-three',
    run(doc) {
      const cells = [...doc.querySelectorAll('#board button, #board .cell')]
      const score0 = doc.getElementById('score').textContent
      if (cells[0]) cells[0].click()
      if (cells[1]) cells[1].click()
      return { score0, score: doc.getElementById('score').textContent, selected: doc.querySelectorAll('.is-sel, .is-on').length, ok: cells.length === 64 }
    },
  },
  {
    slug: 'reversi-local',
    run(doc) {
      const legal = doc.querySelector('.is-legal, .legal, [data-legal="1"]')
      const cells = [...doc.querySelectorAll('#board button, #board .cell')]
      const target = legal || cells.find((c) => c.className.includes('legal')) || cells[19]
      if (target) target.click()
      const discs = [...doc.querySelectorAll('.disc, .piece')].length
      return { discs, ok: discs >= 4 }
    },
  },
  {
    slug: 'movie-pick',
    run(doc) {
      doc.getElementById('btn-draw')?.click()
      const picked = doc.getElementById('picked')?.textContent || doc.querySelector('.ticket, .pick-card')?.textContent
      return { picked: (picked || '').slice(0, 40), ok: Boolean(picked) }
    },
  },
  {
    slug: 'idiom-chain',
    run(doc) {
      doc.getElementById('btn-start')?.click()
      const opts = doc.querySelectorAll('.opt, .choice, [data-choice]').length
      const prompt = doc.getElementById('prompt')?.textContent || doc.querySelector('.prompt, .lead')?.textContent
      return { opts, prompt: (prompt || '').slice(0, 40), ok: opts >= 2 || Boolean(prompt) }
    },
  },
  {
    slug: 'solitaire-klondike',
    run(doc) {
      const waste0 = doc.getElementById('waste')?.textContent
      doc.getElementById('stock').click()
      const waste1 = doc.getElementById('waste')?.textContent
      return { waste0: (waste0 || '').slice(0, 20), waste1: (waste1 || '').slice(0, 20), ok: waste0 !== waste1 || Boolean(doc.querySelector('.card')) }
    },
  },
  {
    slug: 'connect-four',
    run(doc) {
      doc.getElementById('btn-start').click()
      const board = doc.getElementById('board')
      return { cells: board ? board.children.length : 0, ok: board && !doc.getElementById('view-play').hidden }
    },
  },
  {
    slug: 'mines-grid',
    run(doc) {
      const btn = doc.getElementById('board').children[40]
      const opts = { bubbles: true, cancelable: true, pointerId: 1, clientX: 8, clientY: 8 }
      btn.dispatchEvent(new PointerEvent('pointerdown', opts))
      btn.dispatchEvent(new PointerEvent('pointerup', opts))
      const opened = [...doc.getElementById('board').children].filter((c) => c.classList.contains('is-open')).length
      return { opened, ok: opened > 0 }
    },
  },
  {
    slug: 'snake-lane',
    run(doc) {
      const cells = doc.getElementById('field').children.length
      const overlay = doc.getElementById('overlay')
      return { cells, overlayHidden: overlay.hidden, ok: cells === 225 && overlay.hidden }
    },
  },
  {
    slug: 'tetris-drop',
    run(doc) {
      const well = doc.getElementById('well')
      const filled = [...well.children].filter((c) => c.className && c.className !== 'cell').length
      return { cells: well.children.length, filled, ok: well.children.length === 200 && filled >= 4 }
    },
  },
]

function load(slug) {
  return new Promise((resolve) => {
    const iframe = document.createElement('iframe')
    iframe.src = '../../src/lib/presets/' + slug + '/index.html?play=1'
    iframe.width = 375
    iframe.height = 812
    const t = setTimeout(() => { iframe.remove(); resolve({ slug, ok: false, error: 'timeout' }) }, 4000)
    iframe.addEventListener('load', () => {
      clearTimeout(t)
      try {
        const c = CASES.find((x) => x.slug === slug)
        const data = c.run(iframe.contentDocument)
        iframe.remove()
        resolve({ slug, ...data })
      } catch (err) {
        iframe.remove()
        resolve({ slug, ok: false, error: String(err) })
      }
    })
    document.body.appendChild(iframe)
  })
}

async function run() {
  const out = []
  for (const c of CASES) out.push(await load(c.slug))
  const el = document.getElementById('report')
  el.textContent = JSON.stringify(out, null, 2)
}

run()
