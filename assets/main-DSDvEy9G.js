import{n as e}from"./rolldown-runtime-BWaJ3C7D.js";var t;function n(){return(n=e((()=>{t=`// Amounts are positive integer cents. Keep the entire sentence editable whenever
// any clause is ambiguous, instead of posting the parts we happened to recognise.
const categories = {
  Food: ['餐饮', 'Food'], Travel: ['交通', 'Travel'],
  Shopping: ['购物', 'Shopping'], Other: ['其他', 'Other'],
}
function category(note) {
  if (/coffee|breakfast|lunch|dinner|food|pizza|meal|fruit|grocer|早饭|午饭|晚饭|早餐|咖啡|午餐|晚餐|水果|买菜|奶茶/i.test(note)) return 'Food'
  if (/bus|taxi|uber|train|metro|subway|cab|地铁|打车|公交|车费|出租车/i.test(note)) return 'Travel'
  return /book|shirt|shop|购物|买/i.test(note) ? 'Shopping' : 'Other'
}

const units = '零一二三四五六七八九'
function chineseNumber(raw) {
  const s = raw.replace(/两/g, '二')
  const parts = /^(?:([一二三四五六七八九])百)?(?:([一二三四五六七八九]?)十([一二三四五六七八九]?)|([零]?)([一二三四五六七八九]?))$/.exec(s)
  if (!parts) return
  const [, hundreds, tens, ones, zero, last] = parts
  const h = hundreds ? units.indexOf(hundreds) * 100 : 0
  if (tens !== undefined) {
    if (h && !tens) return
    return h + units.indexOf(tens || '一') * 10 + units.indexOf(ones || '零')
  }
  if (h && Boolean(last) !== Boolean(zero) || !h && zero) return
  return h + units.indexOf(last || '零')
}
function centsOf(number) {
  if (/^\\d{1,6}(?:\\.\\d{1,2})?$/.test(number)) {
    const [whole, part = ''] = number.split('.')
    return Number(whole) * 100 + Number(part.padEnd(2, '0'))
  }
  return chineseNumber(number) * 100
}
const numbers = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ')
const tens = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ')
// A transcript like "lunch eleven1" must not turn into a one-dollar expense.
const mixedAmount = new RegExp('\\\\b(?:' + [...numbers, ...tens, 'hundred', 'thousand'].join('|') + ')[0-9０-９]', 'i')
function normalize(input) {
  return input.replace(/[０-９]/g, c => String(c.charCodeAt(0) - 65296))
    .replace(/\\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[ -](one|two|three|four|five|six|seven|eight|nine))?\\b/gi,
      (_, t, n) => String((tens.indexOf(t.toLowerCase()) + 2) * 10 + (n ? numbers.indexOf(n.toLowerCase()) : 0)))
    .replace(/\\b[a-z]+\\b/gi, word => numbers.includes(word.toLowerCase()) ? String(numbers.indexOf(word.toLowerCase())) : word)
}

const maxLength = 240
const maxRows = 12
const amountPattern = /([$¥￥]?)\\s*(\\d+(?:\\.\\d+)?|[零一二两三四五六七八九十百]+)(?:\\s*(美元|美金|块钱?|元|dollars?\\b|bucks?\\b|usd\\b|yuan\\b|cny\\b|rmb\\b))?/gi
function parseExpenses(input) {
  if (typeof input !== 'string' || input.length > maxLength || mixedAmount.test(input)) return
  const text = normalize(input.trim()).replace(/[.。！!]+$/, '').trim()
  if (!text || /[-−﹣+€£％%~～/]|负|退款|退回|收入|美分|港币|日币|日元|欧元|镑|千|万|亿|几|大约|左右|改成?|约|减|倒找|合计|总共|一共|不对|应该是|说错|更正|改为|不是|\\d[,，]\\d|\\.\\d+\\.\\d|\\b(refund(?:ed)?|earned|income|euros?|yen|eur|gbp|cad|aud|sgd|rupees?|pounds?|hundred|thousand|million|point|minus|negative|sorry|actually|no|about|around|total|change|instead|cents?)\\b/i.test(text)) return
  const rows = []
  let end = 0
  const pattern = new RegExp(amountPattern)
  let match
  while ((match = pattern.exec(text))) {
    const [, symbol, number, unit = ''] = match
    const clause = text.slice(end, match.index)
    if (rows.length && /^\\s*(?:杯|份|个|件|瓶|袋|斤|盒|包|张|人|趟|次)/.test(clause)) return
    const note = clause.replace(/^[\\s,，、;；。.]+/, '').replace(/^(?:and\\s+|然后|还有|再加|以及|和)/i, '')
      .replace(/[\\s,，、:：]+$/, '').trim()
    if (rows.length && /^(?:至|到|to)$/i.test(note)) return
    if (!note || note.length > 48 || /[.。，,、;；$¥￥块元角分点〇]|^(?:多|半(?!杯|价))|\\b(?:usd|dollars?|yuan|bucks?|cny|rmb)\\b/i.test(note)) return
    if (!/[a-z\\u3400-\\u9fff]/i.test(note) || rows.length >= maxRows) return
    const usd = /美元|美金|dollar|buck|usd/i.test(unit)
    const yuan = /块|^元|yuan|cny|rmb/i.test(unit)
    if (symbol === '$' && yuan || (symbol === '¥' || symbol === '￥') && usd) return
    const currency = usd || symbol === '$' ? 'USD' : yuan || symbol || /[\\u3400-\\u9fff]/.test(note) ? 'CNY' : 'USD'
    let cents = centsOf(number)
    end = match.index + match[0].length
    if (unit === '块' || unit === '元' || unit === '块钱') {
      const tail = /^([0-9零一二两三四五六七八九])(?:毛|角)?/.exec(text.slice(end))
      if (tail) {
        if (number.includes('.')) return
        cents += centsOf(tail[1]) / 10
        end += tail[0].length
        pattern.lastIndex = end
      }
    }
    if (!Number.isSafeInteger(cents) || cents <= 0 || cents > 99999999) return
    rows.push({ note, cents, currency, category: category(note) })
  }
  if (rows.length && !text.slice(end).trim()) return rows
}

// A spoken correction must uniquely match a draft row. Never edit saved records.
function correctDraft(input, draft) {
  const match = /^(?:把|change\\s+)?(.+?)(?:改[成为]?|\\s+to\\s+)(.+)$/i.exec(input.trim())
  if (!match) return
  const target = match[1].trim().toLowerCase()
  const hits = draft.filter(row => row.note.toLowerCase() === target)
  if (hits.length !== 1) return null
  const amount = match[2].trim()
  const explicit = /[$¥￥]|美元|美金|元|块|dollar|usd|buck|cny|yuan|rmb/i.test(amount)
  const parsed = parseExpenses('item ' + amount)
  if (parsed?.length !== 1 || parsed[0].note !== 'item') return null
  return draft.map(row => row !== hits[0] ? row : {
    ...row, cents: parsed[0].cents, currency: explicit ? parsed[0].currency : row.currency,
  })
}

const prefix = 'voice-ledger-v2:'
const batchLimit = 2000
function validRow(row) {
  return row && typeof row.note === 'string' && row.note.trim() && row.note.length <= 160 &&
    Object.prototype.hasOwnProperty.call(categories, row.category) && ['CNY', 'USD'].includes(row.currency) &&
    Number.isSafeInteger(row.cents) && row.cents > 0 && row.cents <= 99999999
}
function readBatches(storage) {
  const batches = []
  const old = storage.getItem('expenses-v1')
  if (old !== null) {
    const rows = JSON.parse(old)
    if (!Array.isArray(rows)) throw Error('Invalid ledger')
    for (const value of rows) {
      const row = { ...value, currency: 'USD' }
      if (!validRow(row) || typeof row.day !== 'string') throw Error('Invalid entry')
      batches.push({ day: row.day, time: 0, rows: [row] })
    }
    batches.reverse()
  }
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i)
    if (!key?.startsWith(prefix)) continue
    const batch = JSON.parse(storage.getItem(key))
    if (!batch || typeof batch.day !== 'string' || !Number.isSafeInteger(batch.time) ||
        !Array.isArray(batch.rows) || !batch.rows.length || batch.rows.length > maxRows ||
        !batch.rows.every(validRow)) throw Error('Invalid batch')
    batches.push({ ...batch, key })
  }
  return batches.sort((a, b) => b.time - a.time)
}
async function writeValue(key, value) {
  if (window.__sepzokStorageInjected || window.parent !== window) {
    await window.__sepzokLocalStorage.commit(key, value)
  // resource-review: write 仅独立页面在用户确认后每批写一次，重试复用同一编号，失败保留草稿。
  } else if (value !== null) localStorage.setItem(key, value)
  else localStorage.removeItem(key)
}

function sumsByCurrency(rows) {
  const sums = new Map()
  for (const row of rows) sums.set(row.currency, (sums.get(row.currency) || 0) + row.cents)
  return sums
}

// Speak integer minor units explicitly so the voice never has to infer a
// currency from a symbol or distinguish a decimal separator from punctuation.
function zhNumber(n, leading = true) {
  if (n < 10) return units[n]
  const scale = n >= 10000 ? 10000 : n >= 1000 ? 1000 : n >= 100 ? 100 : 10
  const head = leading && n < 20 ? '' : zhNumber(Math.floor(n / scale), leading)
  const rest = n % scale
  const suffix = rest ? (rest < scale / 10 ? '零' : '') + zhNumber(rest, false) : ''
  return head + ({10: '十', 100: '百', 1000: '千', 10000: '万'})[scale] + suffix
}
function enNumber(n) {
  if (n < 20) return numbers[n]
  if (n < 100) return tens[Math.floor(n / 10) - 2] + (n % 10 ? '-' + numbers[n % 10] : '')
  const scale = n >= 1000000 ? 1000000 : n >= 1000 ? 1000 : 100
  const suffix = scale === 100 ? ' hundred' : scale === 1000 ? ' thousand' : ' million'
  return enNumber(Math.floor(n / scale)) + suffix + (n % scale ? ' ' + enNumber(n % scale) : '')
}
function spokenAmount(cents, currency, zh) {
  const whole = Math.floor(cents / 100), part = cents % 100
  const usd = currency === 'USD'
  if (!zh) {
    const amount = whole && enNumber(whole) + (usd ? whole === 1 ? ' dollar' : ' dollars' : ' yuan')
    const fraction = part && enNumber(part) + (usd ? part === 1 ? ' cent' : ' cents' : ' fen')
    return [amount, fraction].filter(Boolean).join(' and ')
  }
  const amount = whole ? zhNumber(whole) + (usd ? '美元' : '元') : ''
  if (!part) return amount
  if (usd) return amount + zhNumber(part) + '美分'
  const jiao = part >= 10 ? units[Math.floor(part / 10)] + '角' : whole ? '零' : ''
  return amount + jiao + (part % 10 ? units[part % 10] + '分' : '')
}
function readoutParts(rows, zh) {
  const parts = []
  const end = zh ? '。' : '. '
  // speakLocal accepts at most 240 UTF-16 code units. Keep every amount
  // intact, even for old entries whose names could be up to 160 characters.
  const add = text => {
    const i = parts.length - 1
    if (i >= 0 && parts[i].length + text.length <= 240) parts[i] += text
    else parts.push(text)
  }
  for (const [currency, cents] of sumsByCurrency(rows)) {
    add((zh ? '合计' : 'Total, ') + spokenAmount(cents, currency, zh) + end)
  }
  for (const {note, cents, currency} of rows) {
    const name = note.trim() + (zh ? '，' : ', ')
    const amount = spokenAmount(cents, currency, zh) + end
    if (name.length + amount.length > 240) { add(name); add(amount) }
    else add(name + amount)
  }
  return parts.map(part => part.trim())
}

const byId = id => document.getElementById(id)
const line = byId('line'), speak = byId('speak'), save = byId('save'), undo = byId('undo')
const cancelInput = byId('cancelInput')
const speech = window.sepzok?.speech
const web = typeof speech?.dictate === 'function'
const native = !web && typeof speech?.record === 'function' && typeof speech?.recognize === 'function'
let zh = (document.documentElement.dataset.locale || navigator.language).startsWith('zh')
const t = (cn, en) => zh ? cn : en
const example = () => t('早饭八块，午饭二十三，打车十八，晚上买菜四十六', 'Coffee four dollars, lunch eleven dollars, bus two dollars')
const today = () => new Date().toDateString()
const label = name => categories[name][zh ? 0 : 1]
const money = (cents, currency) => (currency === 'CNY' ? '¥' : '$') + (cents / 100).toFixed(2)
function totals(rows, separator) {
  const sums = sumsByCurrency(rows)
  if (!sums.size) sums.set(zh ? 'CNY' : 'USD', 0)
  return Array.from(sums, ([currency, cents]) => money(cents, currency)).join(separator)
}
const node = (tag, text) => {
  const element = document.createElement(tag)
  if (text !== undefined) element.textContent = text
  return element
}
let batches = [], draft = [], limit = 20, busy = false, damaged = false
let pending, printedDay, blocked
const languageKey = 'voice-ledger-language'
try {
  batches = readBatches(localStorage)
  const locale = localStorage.getItem(languageKey)
  if (locale === 'zh' || locale === 'en') zh = locale === 'zh'
}
catch { damaged = true }

const read = byId('read'), readLabel = byId('readLabel'), readStatus = byId('readStatus')
// Route and availability are independent. A blocked language must never send
// a local recording to the legacy recognizer, even on a partial bridge.
const localSpeech = (typeof speech?.speakLocal === 'function' || typeof speech?.localAvailable === 'function')
function allowedLocal(kind, language = zh ? 'zh' : 'en') {
  if (!localSpeech || typeof speech.localAvailable !== 'function') return false
  if (kind === 'tts' && typeof speech.speakLocal !== 'function') return false
  try { return speech.localAvailable(kind, language) === true }
  catch { return false }
}
const canRecord = () => native && (!localSpeech || allowedLocal('asr'))
let reading, background = false
function readRows() {
  if (blocked || damaged || busy || pending || background || document.hidden || !allowedLocal('tts')) return
  if (draft.length) return draft.every(validRow) ? draft : undefined
  if (!line.value) return batches[0]?.rows
}
function releaseClip(token) {
  clearTimeout(token.timer)
  const audio = token.audio
  if (!audio) return
  token.audio = undefined
  audio.onended = audio.onerror = null
  audio.pause()
  audio.removeAttribute('src')
  audio.load()
}
function resetReadout(failed = false) {
  if (!localSpeech) return
  const token = reading
  reading = undefined
  if (token) releaseClip(token)
  read.removeAttribute('data-active')
  read.hidden = !readRows()
  readStatus.textContent = !failed ? '' : read.hidden
    ? t('朗读未完成，请核对明细。', 'Reading stopped before the end. Check the entries.')
    : t('未能朗读，请重试。', 'Couldn’t read aloud. Try again.')
  if (read.hidden) return
  const slot = byId(draft.length ? 'reviewHead' : 'savedRead')
  if (read.parentNode !== slot) {
    slot.append(read)
    if (draft.length) slot.after(readStatus)
    else slot.append(readStatus)
  }
  const count = batches[0]?.rows.length
  readLabel.textContent = failed ? t('重试朗读', 'Retry') : draft.length ? t('朗读明细', 'Read aloud') :
    t('朗读上次记账', count === 1 ? 'Read last expense' : 'Read last ' + count + ' expenses')
}
async function playClip(token, retry = false) {
  if (retry && !allowedLocal('tts', token.language)) return resetReadout(true)
  const audio = token.audio
  token.retry = false
  readLabel.textContent = t('停止朗读', 'Stop')
  try { await audio.play() }
  catch (error) {
    if (reading !== token || token.audio !== audio) return
    if (error.name !== 'NotAllowedError' || retry) return resetReadout(true)
    // Some WebViews require a fresh tap after synthesis. Keep only this
    // pending clip, subject to the same expiry and lifecycle as playback.
    token.retry = true
    readLabel.textContent = t('点击播放', 'Tap to play')
  }
}
async function nextClip(token) {
  if (reading !== token) return
  releaseClip(token)
  if (!token.parts.length) return resetReadout()
  if (!allowedLocal('tts', token.language)) return resetReadout(true)
  readLabel.textContent = t('取消朗读', 'Cancel')
  // resource-review: poll 单段合成和播放的超时保护，结束、编辑或离开时清除，不自动重试。
  token.timer = setTimeout(() => { if (reading === token) resetReadout(true) }, web ? 901000 : 180000)
  try {
    const result = await window.sepzok.speech.speakLocal({text: token.parts.shift(), language: token.language})
    if (reading !== token) return
    if (!allowedLocal('tts', token.language)) return resetReadout(true)
    if (!/^data:audio\\/[\\w.+-]+;base64,./i.test(result.dataUrl)) return resetReadout(true)
    const audio = token.audio = new Audio()
    audio.onerror = () => { if (reading === token && token.audio === audio) resetReadout(true) }
    audio.onended = () => {
      if (token.audio !== audio) return
      if (!web || !token.parts.length) return nextClip(token)
      // A new sandbox request needs a new gesture. Never replay the first part.
      releaseClip(token)
      token.more = true
      readLabel.textContent = t('继续朗读', 'Continue reading')
    }
    audio.src = result.dataUrl
    await playClip(token)
  } catch { if (reading === token) resetReadout(true) }
}
if (localSpeech) {
  read.onclick = () => {
    if (reading?.more) {
      reading.more = false
      return nextClip(reading)
    }
    if (reading?.retry) return playClip(reading, true)
    if (reading) return resetReadout()
    const rows = readRows()
    if (!rows) return resetReadout(true)
    readStatus.textContent = ''
    read.setAttribute('data-active', '')
    reading = {parts: readoutParts(rows, zh), language: zh ? 'zh' : 'en'}
    nextClip(reading)
  }
  document.addEventListener('visibilitychange', () => resetReadout())
  window.addEventListener('pagehide', () => resetReadout())
  window.addEventListener('pageshow', () => resetReadout())
  window.addEventListener('message', event => {
    const data = event.data
    if (event.source !== window.parent || data?.source !== 'sepzok-host' || data.type !== 'surface') return
    background = data.state === 'background'
    if (background || !reading) resetReadout()
  })
}

function historyView() {
  const list = byId('items')
  if (blocked) {
    byId('total').textContent = '—'
    list.replaceChildren()
    byId('more').hidden = undo.hidden = true
    return
  }
  printedDay = today()
  byId('date').textContent = new Date().toLocaleDateString(zh ? 'zh-CN' : 'en-US', { month: 'short', day: 'numeric' })
  const current = batches.filter(batch => batch.day === printedDay)
  byId('total').textContent = damaged ? '—' : totals(current.flatMap(batch => batch.rows), '\\n')
  undo.hidden = !batches[0]?.key || !!line.value || damaged
  const count = batches[0]?.rows.length
  undo.textContent = t('撤销上次记账', count === 1 ? 'Undo last entry' : 'Undo last ' + count)
  list.replaceChildren()
  let shown = 0
  byId('more').hidden = true
  for (const batch of batches) {
    if (shown >= limit) { byId('more').hidden = false; break }
    for (const row of batch.rows) {
      const item = node('li'), note = node('span', row.note)
      const day = batch.day === printedDay ? t('今天', 'Today') : new Date(batch.day).toLocaleDateString(zh ? 'zh-CN' : 'en-US')
      note.append(node('small', day + ' · ' + label(row.category)))
      item.append(note, node('strong', money(row.cents, row.currency)))
      list.append(item)
      shown++
    }
  }
  if (damaged) list.textContent = t('账本读取失败，请重新打开。', 'Unable to read this ledger. Reopen it to try again.')
  else if (!shown) list.textContent = t('确认记账后，明细会显示在这里。', 'Confirmed expenses will appear here.')
}

function controls() {
  resetReadout()
  const valid = draft.length > 0 && draft.every(validRow)
  const full = batches.length >= batchLimit
  const count = draft.length
  save.textContent = valid ? t('确认记入 ' + count + ' 笔', 'Add ' + count + (count === 1 ? ' expense' : ' expenses')) +
    ' · ' + totals(draft, ' + ') : t('请核对用途和金额', 'Check names and amounts')
  if (pending && !busy) {
    save.textContent = t('重试保存', 'Retry save') + ' · ' + totals(draft, ' + ')
  }
  save.disabled = !!blocked || busy || !valid || damaged || full
  undo.hidden = !batches[0]?.key || !!line.value || damaged
  for (const element of [undo, byId('language'), byId('sample'), line, ...byId('draft').querySelectorAll('input,select')]) {
    element.disabled = busy || !!pending || !!blocked
  }
  cancelInput.hidden = !voiceSession?.local || !!holding
  speak.hidden = !(web || holding || canRecord()) || !cancelInput.hidden
  speak.disabled = !!pending || !!blocked || busy && !holding
  byId('sample').hidden = !!line.value
  byId('review').hidden = !count
  if (blocked) { undo.hidden = true; notice(blocked) }
  else if (full && count) notice(t('账本已满，未保存。', 'Ledger full. No new entries were saved.'))
}
function notice(message = '') { byId('status').textContent = message }
function review() {
  const container = byId('draft')
  container.replaceChildren()
  draft.forEach((row, i) => {
    const wrap = node('div'), name = node('input'), kind = node('select'), amount = node('input')
    wrap.className = 'row'
    for (const key of Object.keys(categories)) {
      const option = node('option', label(key))
      option.value = key
      kind.append(option)
    }
    name.value = row.note
    kind.value = row.category
    amount.inputMode = 'decimal'
    amount.value = Number.isFinite(row.cents) ? (row.cents / 100).toFixed(2) : ''
    const field = node('div', row.currency === 'USD' ? '$' : '¥')
    field.className = 'amount'
    field.append(amount)
    const index = t('第' + (i + 1) + '笔', 'Entry ' + (i + 1) + ' ')
    name.setAttribute('aria-label', index + t('用途', 'name'))
    kind.setAttribute('aria-label', index + t('分类', 'category'))
    amount.setAttribute('aria-label', index + t('金额', 'amount') + ' ' + row.currency)
    name.maxLength = 48
    name.oninput = () => { row.note = name.value; controls() }
    kind.onchange = () => { row.category = kind.value; controls() }
    amount.oninput = () => {
      row.cents = /^\\d{1,6}(?:[.,]\\d{1,2})?$/.test(amount.value) ? centsOf(amount.value.replace(',', '.')) : NaN
      field.classList.toggle('invalid', !row.cents)
      controls()
    }
    name.onchange = amount.onchange = () => {
      if (draft.every(validRow)) line.value = describe(draft)
    }
    wrap.append(name, kind, field)
    container.append(wrap)
  })
  controls()
}
function parseLine() {
  draft = parseExpenses(line.value) || []
  notice(mixedAmount.test(line.value)
    ? t('请核对金额，用数字输入，例如 lunch 11。', 'Check the amount and enter it in digits, for example, lunch 11.')
    : !line.value.trim() || draft.length ? '' :
    t('请按“用途 + 金额”填写，每笔用逗号分开，一次最多 12 笔、240 字。', 'Use a name and amount for each expense. Separate up to 12 with commas, within 240 characters.'))
  review()
}
function render() {
  document.documentElement.lang = zh ? 'zh-CN' : 'en'
  byId('name').textContent = document.title = t('语音账本', 'Voice Ledger')
  byId('language').textContent = t('English', '中文')
  byId('today').textContent = t('今日支出', 'Spent today')
  byId('prompt').textContent = t('在这里输入支出', 'Type your expenses here')
  byId('sample').textContent = t('试试示例', 'Try example')
  byId('voice').textContent = web ? t('说出支出', 'Speak expenses') : t('按住说话', 'Hold to speak')
  cancelInput.textContent = t('正在识别，点击取消', 'Transcribing… Tap to cancel')
  line.placeholder = example()
  byId('check').textContent = t('核对明细', 'Review expenses')
  byId('history').textContent = t('最近支出', 'Recent expenses')
  byId('more').textContent = t('查看更多', 'Show more')
  historyView()
  review()
}
line.oninput = parseLine
byId('sample').onclick = () => { line.value = example(); parseLine() }
byId('language').onclick = async () => {
  if (busy) return
  zh = !zh
  busy = true
  notice()
  render()
  try { await writeValue(languageKey, zh ? 'zh' : 'en') }
  catch { notice(t('这次已切换语言，未能保存语言偏好。', 'Language changed for now. Preference could not be saved.')) }
  finally { busy = false; controls() }
}
byId('more').onclick = () => { limit += 20; historyView() }
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && printedDay !== today()) historyView()
})
function describe(rows) {
  return rows.map(row => row.note + ' ' + money(row.cents, row.currency)).join(t('，', ', '))
}

function invalidate(reason) {
  blocked = reason === 'unsupported'
    ? t('请更新浏览器后再保存，以免多个窗口互相覆盖。', 'Update your browser to save safely across tabs.')
    : t('另一个窗口更新了账本。请从应用库重新打开，核对后再记账。', 'Another window updated the ledger. Reopen it from your apps to check the latest entries.')
  historyView()
  controls()
}
window.addEventListener('message', event => {
  if (event.source === window.parent && event.data?.source === 'sepzap-storage' && event.data.type === 'changed') {
    invalidate('changed')
  }
})
window.addEventListener('storage', event => {
  if (event.key === null || event.key.startsWith(prefix) || event.key === 'expenses-v1') invalidate('changed')
})

async function commit(removing) {
  if (blocked || busy || damaged || (removing ? undo.hidden : save.disabled)) return
  busy = true
  controls()
  try {
    const last = batches[0]
    if (removing) {
      await writeValue(last.key, null)
      batches.shift()
      draft = last.rows
      line.value = describe(draft)
      notice(t('已撤销，可修改后重新记账。', 'Undone. Edit the draft to add it again.'))
    } else {
      // A lost acknowledgement can be retried without adding the same batch twice.
      if (!pending) pending = {
        key: prefix + crypto.getRandomValues(new Uint32Array(4)).join('-'),
        value: JSON.stringify({ day: today(), time: Date.now(), rows: draft }),
      }
      await writeValue(pending.key, pending.value)
      const batch = JSON.parse(pending.value)
      batches.unshift({ ...batch, key: pending.key })
      pending = undefined
      line.value = ''
      draft = []
      notice(t('已记入 ' + batch.rows.length + ' 笔。', 'Added ' + batch.rows.length + (batch.rows.length === 1 ? ' expense.' : ' expenses.')))
    }
    historyView()
    review()
  } catch (error) {
    if (error.message === 'changed' || error.message === 'unsupported') return invalidate(error.message)
    notice(t('未能确认保存结果，请重试或重新打开账本核对。', 'Save unconfirmed. Retry or reopen the ledger to check.'))
  } finally { busy = false; controls() }
}
save.onclick = () => commit(false)
undo.onclick = () => commit(true)

let holding, voiceSession
function retryVoice() {
  notice(t('未收到新内容，请再试一次或打字。', 'No new text. Try again or type your expenses.') +
    (line.value ? t('原草稿已保留。', ' Your previous draft is unchanged.') : ''))
}
function acceptVoice(text) {
  if (blocked) return
  if (typeof text !== 'string' || !text.trim() || text.length > maxLength) return retryVoice()
  if (draft.length) {
    if (!draft.every(validRow)) return retryVoice()
    const fixed = correctDraft(text, draft)
    if (fixed) {
      draft = fixed
      line.value = describe(draft)
      notice(t('已更新草稿，请核对。', 'Draft updated. Check the amounts.'))
      review()
    } else {
      notice(t('草稿已保留。可直接改金额，或说“打车改成十六”。', 'Draft kept. Edit an amount or say “Change bus to three”.'))
    }
    return
  }
  line.value = text.trim()
  parseLine()
}
function endVoice(token) {
  if (token !== voiceSession) return
  clearTimeout(token.timer)
  voiceSession = holding = undefined
  busy = false
  speak.classList.remove('recording')
  byId('voice').textContent = web ? t('说出支出', 'Speak expenses') : t('按住说话', 'Hold to speak')
  controls()
}
async function cancelRecording(rec) {
  try { await rec.cancel() }
  catch { notice(t('请确认录音已停止，再重新打开账本。', 'Check that recording has stopped, then reopen your ledger.')) }
}
function cancelVoice(reason) {
  const token = voiceSession
  if (!token) return
  endVoice(token)
  if (reason !== 'manual' && !blocked) retryVoice()
  if (token.rec) cancelRecording(token.rec)
}
cancelInput.onclick = () => {
  if (!voiceSession?.local || holding) return
  cancelVoice('manual')
  speak.focus({preventScroll: true})
}
function beginVoice(pointer) {
  const token = { pointer, local: native && localSpeech ? {localOnly: true, language: zh ? 'zh' : 'en'} : undefined }
  voiceSession = token
  busy = true
  if (native) holding = token
  notice()
  controls()
  // resource-review: poll 单次录音超时保护，失焦、隐藏或结束均取消，同一时间只处理一次输入。
  token.timer = setTimeout(cancelVoice, web ? (localSpeech ? 901000 : 121000) : 30000)
  return token
}
if (web) speak.onclick = async () => {
  if (busy) return
  const token = beginVoice()
  try {
    const result = await speech.dictate()
    if (voiceSession === token) acceptVoice(result.text)
  } catch {
    if (voiceSession !== token) return
    retryVoice()
    token.resumeTyping = true
  } finally {
    endVoice(token)
    if (token.resumeTyping && !document.hidden && !line.disabled) line.focus()
  }
}
async function press(pointer) {
  if (busy) return
  if (!canRecord()) { speak.hidden = true; return }
  const token = beginVoice(pointer)
  byId('voice').textContent = t('正在打开麦克风…', 'Starting microphone…')
  try {
    const rec = await window.sepzok.speech.record()
    if (token !== holding) { await cancelRecording(rec); return }
    token.rec = rec
    speak.classList.add('recording')
    byId('voice').textContent = t('松开结束', 'Release to finish')
  } catch { if (voiceSession === token) { retryVoice(); endVoice(token) } }
}
async function release(pointer) {
  if (!holding || holding.pointer !== pointer) return
  if (!holding.rec) { cancelVoice(); return }
  const token = holding
  holding = undefined
  const rec = token.rec
  clearTimeout(token.timer)
  // resource-review: poll 单次识别的截止时间，离开页面或完成后清除，超时忽略迟到结果，不自动重试。
  token.timer = setTimeout(cancelVoice, token.local ? 180000 : 60000)
  controls()
  if (!cancelInput.hidden && typeof pointer === 'string') cancelInput.focus({preventScroll: true})
  byId('voice').textContent = t('正在识别…', 'Transcribing…')
  try {
    const wav = await rec.stop()
    token.rec = undefined
    if (token !== voiceSession) return
    if (token.local && !allowedLocal('asr', token.local.language)) return retryVoice()
    if (!wav.audioBase64) throw Error('Empty recording')
    const result = await window.sepzok.speech.recognize({
      ...token.local,
      audioBase64: wav.audioBase64, format: wav.format || 'wav', sampleRate: wav.sampleRate || 16000,
    })
    if (voiceSession === token) {
      if (token.local && !allowedLocal('asr', token.local.language)) return retryVoice()
      acceptVoice(result.text)
    }
  } catch {
    if (voiceSession === token) {
      if (token.rec) cancelRecording(token.rec)
      retryVoice()
    }
  } finally { endVoice(token) }
}
if (native) {
  speak.oncontextmenu = event => event.preventDefault()
  speak.onpointerdown = event => {
    if (busy || event.button !== 0 || !event.isPrimary) return
    event.preventDefault()
    try { speak.setPointerCapture(event.pointerId) } catch { retryVoice(); return }
    press(event.pointerId)
  }
  speak.onpointerup = event => release(event.pointerId)
  speak.onlostpointercapture = speak.onpointercancel = event => {
    if (holding?.pointer === event.pointerId) cancelVoice()
  }
  speak.onkeydown = event => {
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault()
      if (!event.repeat) press(event.key)
    }
  }
  speak.onkeyup = event => release(event.key)
  window.addEventListener('blur', () => { if (holding) cancelVoice() })
}
document.addEventListener('visibilitychange', () => { if (document.hidden) cancelVoice() })
window.addEventListener('pagehide', cancelVoice)
render()
`})))()}n();export{t as default};