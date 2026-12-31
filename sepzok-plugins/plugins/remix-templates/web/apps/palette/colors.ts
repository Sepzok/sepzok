import type { T } from '../../base.ts'

export const colors = (t: T) => String.raw`
const $ = (id) => document.getElementById(id)
const icons = {
  layout: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M10 9v12"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  expand: '<path d="M9 4H4v5M15 4h5v5M4 15v5h5m6 0h5v-5"/>',
  pen: '<path d="M4 16 16 4q2-2 4 0t0 4L8 20l-5 1zM14 6l4 4"/>',
  more: '<circle cx="4.5" cy="12" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="19.5" cy="12" r="1" fill="currentColor"/>',
  undo: '<path d="M8 4 3 9l5 5M3 9h11a6 6 0 0 1 0 12h-3"/>',
  redo: '<path d="m16 4 5 5-5 5m5-5H10a6 6 0 0 0 0 12h3"/>',
  folder: '<path d="M3 6q0-2 2-2h5l2 3h7q2 0 2 2v9q0 2-2 2H5q-2 0-2-2zM3 10h18"/>',
  tune: '<path d="M3 7h9m6 0h3M3 17h3m6 0h9"/><circle cx="15" cy="7" r="3"/><circle cx="9" cy="17" r="3"/>',
  photo:
    '<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="9" cy="9" r="1.6"/><path d="m3 17 4-3 3 2 5-5 6 6"/>',
  contrast:
    '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 1 0 0 18z" fill="currentColor" stroke="none"/>',
  blend:
    '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M6 5v14m3-14v14m4-14v14m4-14v14" stroke-dasharray="1 3"/><path d="M6 5v14m3-14v14" stroke-width="2.5"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="3"/><path d="M4 16q-1 0-1-2V6q0-3 3-3h8q2 0 2 1"/>',
  enter: '<path d="M14 3h5q2 0 2 2v14q0 2-2 2h-5M3 12h12m-5-5 5 5-5 5"/>',
  heart: '<path d="M12 21 4 13C-2 6 6-1 12 6c6-7 14 0 8 7z"/>',
  shuffle: '<path d="M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2q3 0 5-3M14 9q2-3 4-3h3l-3-3M21 6l-3 3"/>',
  down: '<path d="m5 9 7 7 7-7"/>',
  close: '<path d="M5 5l14 14M19 5 5 19"/>',
  export: '<path d="M12 15V3M7 8l5-5 5 5M4 12v7q0 2 2 2h12q2 0 2-2v-7"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4"/>',
  check: '<path d="m4 12 5 5L20 6" stroke-width="2.4"/>',
  swap: '<path d="M3 8h18l-5-5M21 16H3l5 5"/>',
  del: '<path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  unlock: '<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4.5 4.5 0 0 1 9 0"/>',
}
const icon = (k) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + icons[k] + '</svg>'
document
  .querySelectorAll('[data-ico]')
  .forEach((e) => e.insertAdjacentHTML('afterbegin', icon(e.dataset.ico)))
const clamp = (v, min = 0, max = 1) => Math.max(min, Math.min(max, v))
const rgb = (s) =>
  s
    .slice(1)
    .match(/../g)
    .map((x) => parseInt(x, 16))
const hex = (a) =>
  '#' +
  Array.from(a, (x) =>
    Math.round(clamp(x, 0, 255))
      .toString(16)
      .padStart(2, '0'),
  )
    .join('')
    .toUpperCase()
const valid = (c) => typeof c === 'string' && /^#[A-Fa-f0-9]{6}$/.test(c)
function parseHex(s) {
  const v = s.trim().replace(/^#/, '').toUpperCase()
  if (/^[A-F0-9]{3}$/.test(v)) return '#' + [...v].map((x) => x + x).join('')
  return /^[A-F0-9]{6}$/.test(v) ? '#' + v : null
}
function hsv(c, prior = 0) {
  const [r, g, b] = rgb(c).map((n) => n / 255),
    v = Math.max(r, g, b),
    d = v - Math.min(r, g, b)
  const h = d
    ? ((v === r ? (g - b) / d : v === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360
    : prior
  return [h, v ? d / v : 0, v]
}
function fromHSV(h, s, v) {
  const t = (((h % 360) + 360) % 360) / 60
  return hex([5, 3, 1].map((n) => 255 * (v - v * s * clamp(Math.min((n + t) % 6, 4 - ((n + t) % 6))))))
}
function hsl(c, prior = 0) {
  const [h, s, v] = hsv(c, prior),
    l = v * (1 - s / 2)
  return [h, l > 0 && l < 1 ? (v - l) / Math.min(l, 1 - l) : 0, l]
}
function fromHSL(h, s, l) {
  const v = l + s * Math.min(l, 1 - l)
  return fromHSV(h, v ? 2 * (1 - l / v) : 0, v)
}
const linear = (x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)
function lum(c) {
  const [r, g, b] = rgb(c).map((x) => linear(x / 255))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ink = (c) => (lum(c) > 0.179 ? '#000000' : '#FFFFFF')
const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05)
const fmtHSL = (c) =>
  hsl(c)
    .map((v, i) => Math.round(i ? v * 100 : v) + (i ? '%' : ''))
    .join(', ')
const schemes = ['${t('精选配色', 'Curated')}', '${t('邻近色', 'Analogous')}', '${t('互补色', 'Opposite')}', '${t('单色', 'Mono')}', '${t('五等分', 'Pentad')}']
// Edit the five inks of each preset here. The two prints also have a dedicated shortcut.
const presets = [
  ['202342', '6556F5', 'B3A6FF', 'FFD08A', 'FF653F'],
  ['132E36', '016E69', '56C5A2', 'F3ECD4', 'FD9E44'],
  ['382941', '8C365D', 'DB5777', 'FCA28C', 'FFDBBE'],
  ['112740', '1755A1', '5088F0', '94D6F0', 'F4F7FB'],
  ['2B2323', '9A503F', 'D68653', 'E7C79D', 'F3E8D6'],
  ['241E29', '6A3A71', 'CE5D92', 'F39667', 'FFC857'],
  ['243842', '5A776F', 'A4B494', 'F8E9BC', 'FB6E56'],
  ['16191B', '383C43', '7F858C', 'D7D9DB', 'E6FA54'],
  ['342B46', '345396', '05A8AA', '9FD373', 'FFF5B8'],
  ['2A2735', '874C97', 'E793D6', 'FFCBDD', 'FFEBDF'],
  ['122F48', '147789', '538F91', 'FFDDA7', 'FA5837'],
  ['0B3B58', '309686', 'FFF0CD', 'F5B950', 'F34B26'],
].map((r) => r.map((c) => '#' + c))
`
