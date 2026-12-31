export type T = (zh: string, en: string) => string
export interface Page {
  html: string
  css?: string
  js: string
  test: string
}

export const baseCss = `
* {
  box-sizing: border-box;
}
body {
  margin: 0;
  font:
    16px/1.45 system-ui,
    sans-serif;
  background: var(--paper);
  color: #182437;
  font-variant-numeric: tabular-nums;
}
main {
  max-width: 520px;
  margin: auto;
  padding: calc(24px + env(safe-area-inset-top)) 18px calc(36px + env(safe-area-inset-bottom));
}
header,
.row,
.between {
  display: flex;
  align-items: center;
  gap: 10px;
}
header,
.between {
  justify-content: space-between;
}
header {
  margin: 0 0 20px;
  color: var(--accent);
}
header svg {
  width: 40px;
  height: 14px;
}
h1,
h2,
p {
  margin: 0;
  overflow-wrap: anywhere;
}
h1 {
  font-size: 26px;
  letter-spacing: -0.035em;
}
h2 {
  font-size: 19px;
}
section,
.stack,
form {
  display: grid;
  gap: 12px;
  min-width: 0;
}
section {
  background: #fff;
  border-radius: 24px;
  padding: 18px;
  box-shadow: 0 8px 32px #13224009;
}
main > * + * {
  margin-top: 16px;
}
.row > * {
  flex: 1;
  min-width: 0;
}
button,
input,
select,
textarea {
  font: inherit;
  color: inherit;
  min-width: 0;
  border: 0;
  border-radius: 14px;
  padding: 11px;
  min-height: 46px;
}
button {
  background: var(--paper);
  color: var(--accent);
  font-weight: 650;
  cursor: pointer;
  touch-action: manipulation;
  overflow-wrap: anywhere;
}
button:active {
  transform: scale(0.97);
}
button:disabled {
  opacity: 0.5;
}
.primary,
.hero,
button[aria-pressed='true'] {
  background: var(--accent);
  color: white;
}
.primary {
  width: 100%;
  min-height: 52px;
}
input,
textarea,
select {
  display: block;
  width: 100%;
  background: #f1f4f8;
  color: #172339;
  border: 1px solid #dce2eb;
}
label,
small,
.muted {
  font-size: 14px;
  color: #536073;
  overflow-wrap: anywhere;
}
label input,
label select {
  margin-top: 5px;
}
input[type='range'] {
  accent-color: var(--accent);
  padding: 0;
}
.hero {
  padding: 22px;
}
.hero small {
  color: inherit;
}
.big {
  font-size: clamp(34px, 11vw, 58px);
  font-weight: 750;
  letter-spacing: -0.045em;
  line-height: 1.15;
  overflow-wrap: anywhere;
}
.center {
  text-align: center;
}
.bar {
  height: 12px;
  border-radius: 10px;
  background: #dce4eb;
  overflow: hidden;
}
.hero .bar {
  background: #ffffff47;
}
.hero .bar i {
  background: #ffe29b;
}
.bar i {
  display: block;
  height: 100%;
  background: var(--accent);
  border-radius: inherit;
}
.item {
  padding: 10px 0;
  border-bottom: 1px solid #e8ecf0;
  overflow-wrap: anywhere;
}
.item > span {
  min-width: 0;
}
.item button {
  flex-shrink: 0;
}
[hidden] {
  display: none !important;
}
#notice:not(:empty) {
  padding: 10px;
  background: #ffe4df;
  color: #902d18;
  border-radius: 10px;
}
:focus-visible {
  outline: 3px solid #437ffc;
  outline-offset: 2px;
}
/* The Studio preview can be narrower than a phone. */
@media (max-width: 319px) {
  main { padding-inline: 8px; }
  section, .hero { padding: 9px; border-radius: 16px; }
  section, form, .stack { grid-template-columns: minmax(0, 1fr); }
  .row, .between { gap: 5px; }
  .between { flex-wrap: wrap; }
  button, input, select, textarea { padding-inline: 4px; font-size: 14px; }
  h1 { font-size: 22px; }
  h2 { font-size: 16px; }
}
@media (prefers-reduced-motion: reduce) {
  * {
    transition: none !important;
    animation: none !important;
  }
}
`

// Included as editable source in each independent app. All user text goes through textContent or esc.
export const baseJs = String.raw`
const $ = (id) => document.getElementById(id)
const t = (zh, en) => (document.documentElement.lang === 'en' ? en : zh)
const esc = (v) =>
  String(v)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const day = (offset = 0, timestamp = Date.now()) => {
  const d = new Date(timestamp)
  d.setDate(d.getDate() + offset)
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
function notice(msg) {
  $('notice').textContent = msg
}
function save(data) {
  try {
    localStorage.setItem(key, JSON.stringify(data))
    notice('')
    return true
  } catch {
    notice(t('未能保存，请检查存储空间后重试', 'Could not save. Check storage and retry.'))
    return false
  }
}
function load(initial) {
  try {
    const raw = localStorage.getItem(key)
    return raw === null ? initial : JSON.parse(raw)
  } catch (err) {
    notice(t('无法读取保存的记录', 'Unable to read saved entries'))
    throw err
  }
}
function bar(n) {
  return '<div class="bar"><i style="width:' + Math.min(100, Math.max(0, n)) + '%"></i></div>'
}
function daily(data) {
  return Object.fromEntries(Object.entries(data).sort().slice(-366))
}
function on(id, fn) {
  $(id).onclick = fn
}
function submit(id, fn) {
  $(id).onsubmit = (e) => {
    e.preventDefault()
    fn()
  }
}
`
