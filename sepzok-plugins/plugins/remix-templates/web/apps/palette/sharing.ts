import type { T } from '../../base.ts'

export const sharing = (t: T) => String.raw`
// Harmony, import and export
function suggest(rule, base, index) {
  const n = state.colors.length,
    a = state.active,
    [h, s, l] = hsl(base)
  const curated = presets[index]
  const result = Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1),
      j = i - a
    if (!rule) {
      const pos = t * 4,
        p = Math.floor(pos)
      return p === pos
        ? curated[p]
        : hex(rgb(curated[p]).map((x, k) => x + (rgb(curated[p + 1])[k] - x) * (pos - p)))
    }
    if (!j) return base
    if (rule === 2) return fromHSL(h + (i % 2 === a % 2 ? 0 : 180), s, clamp(l + j * 0.135, 0.06, 0.94))
    return fromHSL(
      h + j * [0, 30, 0, 0, 72][rule],
      s,
      clamp(l + j * (rule === 3 || !s ? 0.16 : 0.055), 0.03, 0.97),
    )
  })
  return result.map((c, i) => (state.locks & (1 << i) ? state.colors[i] : c))
}
$('shuffle').onclick = () => {
  let index = state.index,
    colors
  for (let i = 0; i < presets.length; i++) {
    index = (index + 1) % presets.length
    colors = suggest(state.rule, presets[index][1], index)
    if (colors.join() !== state.colors.join()) break
  }
  change({ colors, index })
}
$('rule').onclick = () => {
  sheet('${t('配色规则', 'Harmony')}', '<p id="ruleText">${t('以选中色为主色，换色时保留已锁定的颜色。', 'The selected color sets the harmony. Locked colors stay in place.')}</p>')
  schemes.forEach((name, i) => {
    const b = document.createElement('button')
    b.className = 'ruleItem'
    b.innerHTML = '<span>' + name + '</span>' + (state.rule === i ? icon('check') : '<i></i>')
    const colors = suggest(i, selected(), state.index)
    b.firstChild.after(bar(colors))
    b.onclick = () => {
      change({ colors, rule: i })
      close()
    }
    $('body').append(b)
  })
  const label = document.createElement('h3')
  label.textContent = '${t('插画原色', 'Illustration palettes')}'
  $('body').append(label)
  for (const [index, name] of [
    [10, '${t('海风来信', 'Sea Breeze')}'],
    [11, '${t('月下锦鲤', 'Moonlit Koi')}'],
  ]) {
    const b = document.createElement('button')
    b.className = 'ruleItem'
    const colors = suggest(0, selected(), index)
    const caption = document.createElement('span')
    caption.textContent = name
    b.append(caption, bar(colors))
    if (state.index === index && state.rule === 0 && colors.join() === state.colors.join())
      b.insertAdjacentHTML('beforeend', icon('check'))
    b.onclick = () => {
      change({ colors, index, rule: 0 })
      close()
    }
    $('body').append(b)
  }
}
function parseText(text) {
  const out = []
  const matches = text.match(/(?:rgb|hsl)\([^)]*\)|#[a-f0-9]+\b|\b[a-f0-9]{6}\b/gi) || []
  for (const m of matches) {
    const c = parseHex(m)
    if (c) {
      out.push(c)
      continue
    }
    const parsed = m.match(/^(rgb|hsl)\(\s*([^)]*)\)$/i)
    if (!parsed) continue
    const parts = parsed[2].trim().split(/[,\s]+/)
    if (parts.length !== 3 || !parts.every((x) => /^-?(?:\d+\.?\d*|\.\d+)(?:%|deg)?$/i.test(x))) continue
    const ns = parts.map(parseFloat)
    if (!ns.every(Number.isFinite)) continue
    if (parsed[1].toLowerCase() === 'rgb') {
      if (parts.some((x) => /deg$/i.test(x))) continue
      const v = ns.map((x, i) => (parts[i].endsWith('%') ? (x * 255) / 100 : x))
      if (v.every((x) => x >= 0 && x <= 255)) out.push(hex(v))
    } else if (
      !parts[0].endsWith('%') &&
      parts[1].endsWith('%') &&
      parts[2].endsWith('%') &&
      ns.slice(1).every((x) => x >= 0 && x <= 100)
    )
      out.push(fromHSL(ns[0], ns[1] / 100, ns[2] / 100))
  }
  return out
}
function importer(text = '') {
  sheet(
    '${t('导入色值', 'Import')}',
    '<p class="hint">${t('粘贴 HEX、RGB、HSL 或 CSS。单色替换选中色，2 至 8 色替换整组。', 'Paste HEX, RGB, HSL or CSS. One color replaces the selection. Use 2–8 for a new palette.')}</p><textarea spellcheck="false" id="incoming" rows="4" aria-label="${t('输入色值', 'Color values')}" placeholder="#202342 #6556F5 #FFD08A"></textarea><div id="readout"></div><p class="error" id="issue"></p><button id="accept" class="dark">${t('导入', 'Import')}</button>',
  )
  const input = $('incoming')
  input.value = text
  function read() {
    const colors = parseText(input.value)
    $('readout').replaceChildren()
    $('issue').textContent =
      colors.length > 8 ? '${t('一次最多导入 8 个颜色', 'Import up to 8 colors at a time')}' : input.value && !colors.length ? '${t('未识别到有效色值', 'No valid colors found')}' : ''
    $('accept').disabled = colors.length < 1 || colors.length > 8
    if (!$('accept').disabled) {
      $('readout').append(bar(colors))
      $('accept').textContent = colors.length === 1 ? '${t('替换选中色', 'Replace selection')}' : '${t('导入 ', 'Import ')}' + colors.length + '${t(' 个颜色', ' colors')}'
    }
    return colors
  }
  input.oninput = read
  read()
  $('accept').onclick = () => {
    const colors = read()
    if (colors.length === 1) setAt(state.active, colors[0])
    else if (colors.length >= 2 && colors.length <= 8)
      change({ ...newBoard(colors), words: state.words ?? {} })
    close()
  }
  input.focus()
}
$('import').onclick = () => importer()
let saving = false
async function download(canvas, filename) {
  if (saving) return
  saving = true
  try {
    const name = filename + '.png',
      dataUrl = canvas.toDataURL('image/png')
    if (!dataUrl.startsWith('data:image/png')) throw Error('PNG encoding failed')
    if (window.self === window.top) {
      const link = document.createElement('a')
      link.href = dataUrl
      link.download = name
      link.click()
      say('${t('已开始下载', 'Download started')}')
    } else {
      say('${t('正在保存…', 'Saving…')}')
      const result = await window.sepzok.files.save({ name, mimeType: 'image/png', dataUrl })
      if (!result?.ok) throw Error('Save failed')
      say(result.where === 'browser' ? '${t('已开始下载', 'Download started')}' : '${t('图片已保存', 'Image saved')}')
    }
  } catch {
    say('${t('保存失败，请重试', 'Could not save. Try again.')}')
  } finally {
    saving = false
  }
}
function paletteCard() {
  const canvas = document.createElement('canvas'),
    c = canvas.getContext('2d'),
    n = state.colors.length
  canvas.width = 1650
  canvas.height = 160 + n * 180
  c.fillStyle = '#FFFFFF'
  c.fillRect(0, 0, canvas.width, canvas.height)
  c.font = 'bold 48px system-ui'
  c.fillStyle = '#151722'
  c.fillText('${t('灵感配色', 'Palette')}', 56, 86)
  c.font = '28px monospace'
  c.textAlign = 'right'
  c.fillText('HEX   /   RGB   /   HSL', 1594, 83)
  c.textAlign = 'left'
  state.colors.forEach((co, i) => {
    const y = 130 + i * 180
    c.fillStyle = co
    c.fillRect(50, y, 1550, 180)
    c.fillStyle = ink(co)
    c.font = 'bold 60px monospace'
    c.fillText(co, 100, y + 108)
    c.font = '38px monospace'
    c.fillText('rgb(' + rgb(co).join(', ') + ')', 505, y + 103)
    c.fillText('hsl(' + fmtHSL(co) + ')', 1045, y + 103)
  })
  download(canvas, '${t('配色卡', 'Palette card')}')
}
$('export').onclick = () => {
  sheet(
    '${t('导出配色', 'Export palette')}',
    '<div id="exportColors"></div><div id="formats"></div><textarea id="output" readonly aria-label="${t('导出内容', 'Export values')}" rows="6"></textarea><button id="copyAll" class="dark">' +
      icon('copy') +
      '${t('复制全部', 'Copy all')}</button><button id="card" class="outline">' +
      icon('download') +
      '${t('保存色卡 PNG', 'Save palette PNG')}</button>',
  )
  const a = state.colors
  $('exportColors').append(bar(a))
  const formats = {
    HEX: a.join(' '),
    RGB: a.map((c) => 'rgb(' + rgb(c).join(', ') + ')').join('\n'),
    HSL: a.map((c) => 'hsl(' + fmtHSL(c) + ')').join('\n'),
    CSS: ':root {\n' + a.map((c, i) => '  --color-' + (i + 1) + ': ' + c + ';').join('\n') + '\n}',
    JSON: JSON.stringify(a, null, 2),
  }
  Object.keys(formats).forEach((name) => {
    const b = document.createElement('button')
    b.textContent = name
    b.onclick = () => {
      for (const btn of $('formats').children) btn.setAttribute('aria-pressed', btn === b)
      $('output').value = formats[name]
    }
    $('formats').append(b)
  })
  $('formats').firstChild.click()
  $('copyAll').onclick = () => copyValue($('output').value)
  $('card').onclick = paletteCard
}
function matchesCurrent(entry) {
  return samePalette(entry.board, state) && (mode !== 'preview' || entry.scene === layoutIndex || entry.scene == null)
}
function samePalette(a, b) {
  return (
    a.colors.join() === b.colors.join() &&
    a.locks === b.locks &&
    a.angle === b.angle &&
    a.stops.join() === b.stops.join() &&
    a.fg === b.fg &&
    a.bg === b.bg &&
    a.rule === b.rule &&
    editableRoles(a).join() === editableRoles(b).join() &&
    JSON.stringify(a.words ?? {}) === JSON.stringify(b.words ?? {})
  )
}
$('save').onclick = () => {
  if (saved.some(matchesCurrent)) {
    library()
    return
  }
  sheet(
    '${t('收藏配色', 'Save palette')}',
    '<div id="savedPreview"></div><input id="project" aria-label="${t('名称', 'Name')}" type="text" maxlength="40" placeholder="${t('项目名称', 'Project name')}"><button id="store" class="dark">${t('收藏', 'Save')}</button>',
  )
  $('savedPreview').append(bar(state.colors))
  const label = mode === 'preview' ? words(layoutIndex)[0] : '${t('配色 ', 'Palette ')}' + (saved.length + 1)
  $('project').value = label
  $('project').onfocus = () => $('project').select()
  $('project').onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing) $('store').click()
  }
  $('store').onclick = () => {
    if (
      store([
        {
          name: $('project').value.trim() || label,
          board: state,
          scene: mode === 'preview' ? layoutIndex : null,
        },
        ...saved,
      ])
    ) {
      close()
      update()
    }
  }
}
function library() {
  sheet('${t('收藏夹', 'Library')}', saved.length ? '' : '<p class="muted">${t('还没有收藏。调好后点「收藏」，下次可以接着改。', 'Your library is empty. Tap Save to keep a palette for later.')}</p>')
  saved.forEach((s, i) => {
    const row = document.createElement('div')
    row.className = 'entry'
    const open = document.createElement('button'),
      del = document.createElement('button')
    const withLayout = Number.isInteger(s.scene) && !!layouts[s.scene]
    open.textContent = withLayout ? s.name + ' · ' + layouts[s.scene][0] : s.name
    open.append(bar(s.board.colors))
    open.onclick = () => {
      close()
      if (withLayout) layoutIndex = s.scene
      if (!change({ roles: null, words: {}, ...s.board })) store()
      showPanel(withLayout ? 'preview' : 'tune')
    }
    del.innerHTML = icon('del')
    del.setAttribute('aria-label', '${t('删除', 'Delete ')}' + s.name)
    del.onclick = () => {
      del.textContent = '${t('确认', 'Delete?')}'
      del.style.color = '#ad2135'
      del.setAttribute('aria-label', '${t('确认删除', 'Confirm deletion')}')
      del.onclick = () => {
        if (store(saved.filter((_, j) => j !== i))) {
          library()
          update()
        }
      }
    }
    row.append(open, del)
    $('body').append(row)
  })
}
$('library').onclick = library
`
