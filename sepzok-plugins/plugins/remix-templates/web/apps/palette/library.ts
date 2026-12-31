import type { T } from '../../base.ts'

export const library = (t: T) => String.raw`
// The storage key is unchanged. The current format is { draft, scene, saved: [{name, board, scene}] }.
// Color indices are zero-based. Locks form a bit mask. White and black are -1 and -2.
const newBoard = (colors, index = 0) => ({
  colors,
  active: Math.min(1, colors.length - 1),
  locks: 0,
  index,
  rule: 0,
  fg: 0,
  bg: colors.length - 1,
  stops: colors.map((_, i) => i),
  angle: 120,
  roles: null,
  words: {},
})
let layoutIndex = 0
let state = newBoard(presets[0]),
  saved = [],
  mode = 'tune',
  memoryOK = true,
  undo = [],
  redo = [],
  picker,
  toastTimer,
  returnTo
function say(s) {
  const surface = $('detail').open ? $('detail') : document.body
  surface.append($('toast'))
  clearTimeout(toastTimer)
  $('toast').textContent = s
  toastTimer = setTimeout(() => ($('toast').textContent = ''), 2300)
}
function validBoard(s) {
  if (!s || !Array.isArray(s.colors) || s.colors.length < 2 || s.colors.length > 8 || !s.colors.every(valid))
    return false
  const ok = (i) => Number.isInteger(i) && i >= 0 && i < s.colors.length
  return (
    ok(s.active) &&
    [s.fg, s.bg].every((i) => ok(i) || i === -1 || i === -2) &&
    s.fg !== s.bg &&
    Array.isArray(s.stops) &&
    s.stops.length >= 2 &&
    s.stops.every(ok) &&
    new Set(s.stops).size === s.stops.length &&
    Number.isInteger(s.locks) &&
    s.locks >= 0 &&
    s.locks < 1 << s.colors.length &&
    Number.isInteger(s.index) &&
    presets[s.index] &&
    Number.isInteger(s.rule) &&
    schemes[s.rule] &&
    Number.isInteger(s.angle) &&
    s.angle >= 0 &&
    s.angle <= 360
  )
}
function legacyColors(hex, step) {
  const [r, g, b] = hex
    .slice(1)
    .match(/../g)
    .map((c) => parseInt(c, 16) / 255)
  const high = Math.max(r, g, b),
    low = Math.min(r, g, b),
    range = high - low
  const light = (high + low) / 2,
    sat = range ? range / (1 - Math.abs(2 * light - 1)) : 0
  const hue = range
    ? 60 * (high === r ? (g - b) / range : high === g ? (b - r) / range + 2 : (r - g) / range + 4)
    : 0
  return [-2, -1, 0, 1, 2].map((i) => {
    if (i === 0) return hex
    const h = hue + step * i,
      l = Math.min(0.97, Math.max(0.03, light + i * (step && sat ? 0.055 : 0.16)))
    function channel(n) {
      const k = (n + (h + 360) / 30) % 12
      const value = l - sat * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))
      return Math.round(value * 255)
        .toString(16)
        .padStart(2, '0')
    }
    return '#' + [0, 8, 4].map(channel).join('')
  })
}
// A record keeps the complete palette, role assignments, captions, and bookmarked scene.
// v1 stores [base hex, hue step] pairs. Keep the original rounding for every swatch.
function legacyEntry([base, rule, title, inks, locks]) {
  if (!valid(base)) throw Error('Invalid palette')
  const choice = { mix: 0, 30: 1, 72: 4, 0: 3 }[String(rule)]
  if (!Number.isInteger(choice)) throw Error('Invalid harmony')
  const art = Array.isArray(inks)
  if (!art) {
    if (rule === 'mix') throw Error('Missing colors')
    inks = legacyColors(base, Number(rule))
  }
  if (inks.length !== 5 || !inks.every(valid)) throw Error('Invalid colors')
  const board = newBoard(inks.map((c) => c.toUpperCase()))
  board.active = 2
  board.locks = locks ?? 0
  board.rule = choice
  if (!validBoard(board)) throw Error('Invalid palette')
  if (!art) return { name: board.colors[2] + ' · ' + schemes[choice], board, scene: null }
  if (typeof title !== 'string') throw Error('Invalid title')
  board.roles = [0, 2, 1, 4, 3, -1]
  board.words[8] = [title, 'COASTAL SERIES']
  return { name: title, board, scene: 8 }
}
function restore() {
  try {
    const raw = localStorage.getItem(key)
    if (raw === null) return
    const data = JSON.parse(raw)
    if (Array.isArray(data)) {
      saved = data.map(legacyEntry)
      if (saved.length) {
        state = saved[0].board
        layoutIndex = saved[0].scene ?? 0
      }
      return
    }
    if (
      !validBoard(data?.draft) ||
      !Array.isArray(data.saved) ||
      !data.saved.every((x) => typeof x?.name === 'string' && validBoard(x.board))
    )
      throw Error('Invalid saved palettes')
    state = data.draft
    saved = data.saved
    if (Number.isInteger(data.scene) && layouts[data.scene]) layoutIndex = data.scene
  } catch {
    memoryOK = false
  }
}
function store(next = saved) {
  if (!memoryOK) {
    say('${t('本机存储不可用，请导出配色', 'Storage unavailable. Export your palette.')}')
    return false
  }
  try {
    localStorage.setItem(key, JSON.stringify({ draft: state, scene: layoutIndex, saved: next }))
    saved = next
    return true
  } catch {
    say('${t('未能保存，请检查本机存储空间', 'Could not save. Check device storage.')}')
    return false
  }
}
`
