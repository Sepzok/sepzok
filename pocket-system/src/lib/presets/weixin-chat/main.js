/**
 * Official template: weixin-chat (口信)
 * CloudBase /v1/weixin-chat is the chat server.
 * API root: sepzok.cloud.getApiBase() only — never a typed URL.
 * storage: pocket-weixin-chat-
 */
const PREFIX = 'sepzap-weixin-chat-'
const OPENCLAW_ID = 'openclaw'
const APP_NAME = '口信'
const DEFAULT_NICK = '过客'
const FACE = '口'
const PICK_INPUT_FOCUS_CANCEL_MS = 1500
const KEYS = {
  session: PREFIX + 'session',
}

function byId(id) {
  return document.getElementById(id)
}

let toastTimer = null
function toast(msg, kind) {
  const el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  el.classList.toggle('is-on', Boolean(msg))
  el.classList.toggle('is-err', kind === 'error')
  if (toastTimer) clearTimeout(toastTimer)
  if (msg) {
    toastTimer = setTimeout(() => {
      el.classList.remove('is-on', 'is-err')
      el.hidden = true
    }, 2400)
  }
}

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch {
    toast('本地数据读取失败', 'error')
    return fallback
  }
}

function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    toast('本地保存失败，空间可能已满', 'error')
    return false
  }
}

function showBanner(msg) {
  const el = byId('banner')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
}

function apiBase() {
  if (typeof sepzok === 'undefined' || !sepzok.cloud || typeof sepzok.cloud.getApiBase !== 'function') {
    return ''
  }
  const raw = sepzok.cloud.getApiBase()
  return String(raw || '').replace(/\/$/, '')
}

function hasShare() {
  return typeof sepzok !== 'undefined' && sepzok.share && typeof sepzok.share.send === 'function'
}
function hasListPreview() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.listPreview &&
    typeof sepzok.listPreview.set === 'function'
  )
}

let session = loadJSON(KEYS.session, null)
let rooms = []
let activeTab = 'chats'
let chatQuery = ''
let peopleQuery = ''
/** @type {null | { roomId: string, title: string, inviteCode: string, inviteUrl: string, lastId: string, openclawBound: boolean, memberCount: number, members: Array<{userId: string, nickname: string}> }} */
let thread = null
let pollTimer = 0
let scanRaf = 0
let scanStream = null
let scanBusy = false
let ocBusy = false
let lastDayKey = ''

function persistSession() {
  saveJSON(KEYS.session, session)
}

let holdReadyUntil = 0
async function waitHoldIfNeeded(base) {
  if (Date.now() < holdReadyUntil) return
  let scale = false
  try {
    const cfgRes = await fetch(base + '/v1/auth/public-config')
    const cfg = await cfgRes.json()
    scale = Boolean(cfg && cfg.cloudRunScaleToZero === true)
  } catch {
    scale = false
  }
  if (!scale) {
    holdReadyUntil = Date.now() + 8 * 60 * 1000
    return
  }
  for (let i = 0; i < 4; i++) {
    try {
      const res = await fetch(base + '/v1/llm/ready')
      const text = await res.text()
      if (
        res.status !== 502 &&
        res.status !== 503 &&
        res.status !== 504 &&
        text.indexOf('503 Service Temporarily Unavailable') === -1
      ) {
        holdReadyUntil = Date.now() + 8 * 60 * 1000
        return
      }
    } catch {
      /* keep waiting */
    }
  }
  throw new Error('云端请求失败')
}

async function api(path, opts) {
  const base = apiBase()
  if (!base) throw new Error('现在连不上线上服务，请先在设置里登录')
  await waitHoldIfNeeded(base)
  const o = opts || {}
  const headers = { 'Content-Type': 'application/json' }
  const token = o.token || (session && session.userToken)
  if (token) headers.Authorization = 'Bearer ' + token
  const res = await fetch(base + path, {
    method: o.method || 'GET',
    headers: headers,
    body: o.body ? JSON.stringify(o.body) : undefined,
  })
  const text = await res.text()
  let data = {}
  try {
    data = text ? JSON.parse(text) : {}
  } catch {
    data = { message: text }
  }
  if (!res.ok) throw new Error(data.message || data.error || '云端请求失败')
  return data
}

function setStage() {
  const offline = !apiBase()
  const ready = Boolean(session && session.userToken)
  byId('offline-stage').hidden = !offline
  byId('main-stage').hidden = offline || Boolean(thread)
  byId('thread-stage').hidden = offline || !thread
  const add = byId('btn-add')
  if (add) add.disabled = !ready
}

function setTab(name) {
  activeTab = name
  byId('tab-chats').hidden = name !== 'chats'
  byId('tab-contacts').hidden = name !== 'contacts'
  byId('tab-me').hidden = name !== 'me'
  ;['chats', 'contacts', 'me'].forEach((key) => {
    byId('nav-' + key).classList.toggle('is-on', key === name)
  })
  const titles = { chats: APP_NAME, contacts: '往来', me: '我' }
  const unread = rooms.reduce((n, row) => n + (row.unread || 0), 0)
  const subs = {
    chats: unread ? unread + ' 条未读' : rooms.length ? rooms.length + ' 场' : '信匣',
    contacts: '一起聊过的人',
    me: '本机身份',
  }
  byId('bar-title').textContent = titles[name] || APP_NAME
  byId('bar-sub').textContent = subs[name] || ''
  byId('btn-add').hidden = name !== 'chats'
}

function face(name) {
  const ch = String(name || FACE).trim().slice(0, 1)
  return ch || FACE
}

function clock(at) {
  if (!at) return ''
  const d = new Date(at)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return hh + ':' + mm
}

function dayKey(at) {
  const d = new Date(at)
  return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate()
}

function listTime(at) {
  if (!at) return ''
  const d = new Date(at)
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const then = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const diff = start - then
  if (diff === 0) return clock(at)
  if (diff === 86400000) return '昨天'
  if (diff < 86400000 * 6) {
    return ['日', '一', '二', '三', '四', '五', '六'][d.getDay()]
  }
  return d.getMonth() + 1 + '/' + d.getDate()
}

function dayLabel(at) {
  if (!at) return ''
  const d = new Date(at)
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const then = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const diff = start - then
  if (diff === 0) return '今天 ' + clock(at)
  if (diff === 86400000) return '昨天'
  return d.getMonth() + 1 + '月' + d.getDate() + '日'
}

function updatePreview() {
  if (!hasListPreview()) return
  const unread = rooms.reduce((n, row) => n + (row.unread || 0), 0)
  const latest = rooms[0]
  sepzok.listPreview
    .set({
      text: latest
        ? (unread ? unread + ' 条未读 · ' : '') + (latest.title || '这场')
        : APP_NAME + '已开，信匣还是空的',
    })
    .catch(() => {})
}

function matchRoom(room, q) {
  if (!q) return true
  const hay = [room.title, room.lastText, room.inviteCode]
    .concat((room.members || []).map((m) => m.nickname))
    .join(' ')
    .toLowerCase()
  return hay.includes(q)
}

function renderChats() {
  const list = byId('chat-list')
  list.innerHTML = ''
  const q = chatQuery.trim().toLowerCase()
  const shown = rooms.filter((room) => matchRoom(room, q))
  byId('chats-empty').hidden = rooms.length > 0
  if (!shown.length && rooms.length) {
    const empty = document.createElement('li')
    empty.className = 'empty'
    empty.innerHTML = '<p class="empty-lead">信匣里没有这场</p>'
    list.appendChild(empty)
    return
  }
  shown.forEach((room) => {
    const li = document.createElement('li')
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'row' + (room.unread ? ' is-unread' : '')
    btn.addEventListener('click', () => openThread(room))
    const av = document.createElement('div')
    av.className = 'avatar' + (room.openclawBound ? ' is-oc' : '')
    av.textContent = room.openclawBound ? '电' : face(room.title)
    const main = document.createElement('div')
    main.className = 'row-main'
    const name = document.createElement('p')
    name.className = 'row-name'
    name.textContent = room.title || '这场'
    const prev = document.createElement('p')
    prev.className = 'row-preview'
    prev.textContent = room.openclawBound
      ? (room.lastText ? '电脑 · ' + room.lastText : '电脑 · 还没有消息')
      : room.lastText || '还没有消息'
    main.appendChild(name)
    main.appendChild(prev)
    const meta = document.createElement('div')
    meta.className = 'row-meta'
    const time = document.createElement('span')
    time.textContent = listTime(room.lastAt)
    meta.appendChild(time)
    if (room.unread) {
      const badge = document.createElement('span')
      badge.className = 'badge'
      badge.textContent = room.unread > 99 ? '99+' : String(room.unread)
      meta.appendChild(badge)
    }
    btn.appendChild(av)
    btn.appendChild(main)
    btn.appendChild(meta)
    li.appendChild(btn)
    list.appendChild(li)
  })
}

function listPeople() {
  const mine = session && session.user ? session.user.userId : ''
  const map = new Map()
  rooms.forEach((room) => {
    ;(room.members || []).forEach((m) => {
      if (!m.userId || m.userId === mine || m.userId === OPENCLAW_ID || map.has(m.userId)) return
      map.set(m.userId, { ...m, room })
    })
  })
  return [...map.values()]
}

function renderContacts() {
  const people = listPeople()
  const q = peopleQuery.trim().toLowerCase()
  const shown = people.filter((person) =>
    !q || String(person.nickname || '').toLowerCase().includes(q),
  )
  const list = byId('contact-list')
  list.innerHTML = ''
  byId('contacts-empty').hidden = people.length > 0
  if (!shown.length && people.length) {
    const empty = document.createElement('li')
    empty.className = 'empty'
    empty.innerHTML = '<p class="empty-lead">往来里没有这个人</p>'
    list.appendChild(empty)
    return
  }
  shown.forEach((person) => {
    const li = document.createElement('li')
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'row'
    btn.addEventListener('click', () => openThread(person.room))
    const av = document.createElement('div')
    av.className = 'avatar'
    av.textContent = face(person.nickname)
    const main = document.createElement('div')
    main.className = 'row-main'
    const name = document.createElement('p')
    name.className = 'row-name'
    name.textContent = person.nickname || DEFAULT_NICK
    const prev = document.createElement('p')
    prev.className = 'row-preview'
    prev.textContent = person.room.title || '这场'
    main.appendChild(name)
    main.appendChild(prev)
    btn.appendChild(av)
    btn.appendChild(main)
    li.appendChild(btn)
    list.appendChild(li)
  })
}

function fillMe() {
  const nick = (session && session.user && session.user.nickname) || DEFAULT_NICK
  const id = (session && session.user && session.user.userId) || ''
  byId('me-avatar').textContent = face(nick)
  byId('me-name').textContent = nick
  byId('me-id').textContent = id ? '身份 ' + id.slice(0, 8) : ''
  byId('me-stat').textContent = rooms.length ? '信匣 ' + rooms.length + ' 场' : '信匣还是空的'
  byId('me-nick').value = nick
}

function isLocalMessageId(id) {
  return String(id || '').indexOf('local-') === 0
}

function localSendId() {
  return 'local-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8)
}

function pendingSelfRows() {
  return Array.from(document.querySelectorAll('.bubble-row.is-pending.is-self'))
}

function bubbleText(row) {
  const el = row && row.querySelector('.bubble')
  return el ? el.textContent : ''
}

function takePendingSelf(text) {
  const want = String(text || '')
  return pendingSelfRows().find((row) => bubbleText(row) === want) || null
}

function rememberLastId(id) {
  if (thread && id && !isLocalMessageId(id)) thread.lastId = id
}

function settlePendingRow(row, msg) {
  if (!row) {
    if (document.getElementById('m-' + msg.id)) {
      rememberLastId(msg.id)
      return
    }
    appendBubbles([msg], false)
    return
  }
  const existing = document.getElementById('m-' + msg.id)
  if (existing && existing !== row) {
    row.remove()
    rememberLastId(msg.id)
    return
  }
  row.id = 'm-' + msg.id
  row.classList.remove('is-pending')
  const when = row.querySelector('.when')
  if (when) when.textContent = clock(msg.at)
  rememberLastId(msg.id)
}

function absorbPendingSelf(messages) {
  const mine = session && session.user ? session.user.userId : ''
  const rest = []
  messages.forEach((msg) => {
    if (msg.userId === mine) {
      const pending = takePendingSelf(msg.text)
      if (pending) {
        settlePendingRow(pending, msg)
        return
      }
    }
    rest.push(msg)
  })
  return rest
}

function appendBubbles(messages, replace) {
  const box = byId('bubbles')
  if (replace) {
    box.innerHTML = ''
    lastDayKey = ''
  }
  const mine = session && session.user ? session.user.userId : ''
  const incoming = replace ? messages : absorbPendingSelf(messages)
  if (!incoming.length && !box.children.length) {
    const empty = document.createElement('p')
    empty.className = 'empty-lead'
    empty.style.textAlign = 'center'
    empty.textContent = thread && thread.openclawBound
      ? '还没有消息。先写一句给电脑上的助手，或把邀请发出去一起聊。'
      : '还没有消息。先写一句，或把邀请发出去。'
    box.appendChild(empty)
    return
  }
  if (box.querySelector('.empty-lead') && incoming.length) {
    box.innerHTML = ''
    lastDayKey = ''
  }
  incoming.forEach((msg) => {
    if (document.getElementById('m-' + msg.id)) return
    const key = dayKey(msg.at)
    if (key && key !== lastDayKey) {
      const chip = document.createElement('p')
      chip.className = 'day-chip'
      chip.textContent = dayLabel(msg.at)
      box.appendChild(chip)
      lastDayKey = key
    }
    const row = document.createElement('div')
    row.className = 'bubble-row ' + (msg.userId === mine ? 'is-self' : 'is-peer')
    if (msg.pending) row.classList.add('is-pending')
    row.id = 'm-' + msg.id
    const who = document.createElement('div')
    who.className = 'who'
    who.textContent = msg.userId === mine ? '我' : msg.nickname
    const bubble = document.createElement('div')
    bubble.className = 'bubble'
    bubble.textContent = msg.text
    const when = document.createElement('div')
    when.className = 'when'
    when.textContent = clock(msg.at)
    row.appendChild(who)
    row.appendChild(bubble)
    row.appendChild(when)
    box.appendChild(row)
    rememberLastId(msg.id)
  })
  box.scrollTop = box.scrollHeight
}

function threadSub(room) {
  const n = room.memberCount || (thread && thread.memberCount) || 1
  const code = (thread && thread.inviteCode) || room.inviteCode || ''
  return (room.openclawBound ? '电脑 · ' : '') + n + ' 人 · ' + code
}

function fillRoomSheet() {
  if (!thread) return
  byId('room-title').textContent = thread.title || '这场'
  byId('room-lead').textContent = thread.openclawBound
    ? '这场接了电脑上的助手。发出邀请，别人就能一起聊。'
    : '把邀请发出去，对方用浏览器就能进。'
  byId('room-code').textContent = (thread.inviteCode || '').toUpperCase()
  const box = byId('room-people')
  box.innerHTML = ''
  ;(thread.members || []).forEach((person) => {
    const li = document.createElement('li')
    const av = document.createElement('div')
    av.className = 'avatar' + (person.userId === OPENCLAW_ID ? ' is-oc' : '')
    av.textContent = person.userId === OPENCLAW_ID ? '电' : face(person.nickname)
    const name = document.createElement('span')
    name.textContent = person.nickname || DEFAULT_NICK
    li.appendChild(av)
    li.appendChild(name)
    box.appendChild(li)
  })
}

async function refreshRooms() {
  const data = await api('/v1/weixin-chat/rooms')
  rooms = data.rooms || []
  renderChats()
  renderContacts()
  fillMe()
  if (!thread) setTab(activeTab)
  updatePreview()
}

async function openThread(room) {
  const detail = await api('/v1/weixin-chat/rooms/' + encodeURIComponent(room.roomId))
  thread = {
    roomId: detail.room.roomId,
    title: detail.room.title,
    inviteCode: detail.room.inviteCode,
    inviteUrl: detail.inviteUrl,
    lastId: '',
    openclawBound: Boolean(detail.room.openclawBound),
    memberCount: detail.room.memberCount || 1,
    members: detail.room.members || [],
  }
  byId('thread-title').textContent = thread.title
  byId('thread-sub').textContent = threadSub(detail.room)
  setStage()
  const first = await api(
    '/v1/weixin-chat/rooms/' + encodeURIComponent(thread.roomId) + '/messages',
  )
  appendBubbles(first.messages || [], true)
  startPoll()
  const composer = byId('composer')
  composer.focus()
  growComposer()
}

function closeThread() {
  thread = null
  stopPoll()
  openRoomSheet(false)
  setStage()
  refreshRooms().catch((err) => toast(err.message || '刷新失败', 'error'))
}

async function pullThread() {
  if (!thread) return
  const q = thread.lastId ? '?since=' + encodeURIComponent(thread.lastId) : ''
  const data = await api(
    '/v1/weixin-chat/rooms/' + encodeURIComponent(thread.roomId) + '/messages' + q,
  )
  if (data.room && data.room.title) {
    thread.title = data.room.title
    thread.openclawBound = Boolean(data.room.openclawBound)
    thread.memberCount = data.room.memberCount || thread.memberCount
    if (data.room.members) thread.members = data.room.members
    byId('thread-title').textContent = data.room.title
    byId('thread-sub').textContent = threadSub(data.room)
  }
  appendBubbles(data.messages || [], false)
}

function startPoll() {
  stopPoll()
  pollTimer = setInterval(() => {
    const job = thread ? pullThread() : refreshRooms()
    job.catch(() => {})
  }, thread ? 2500 : 6000)
}

function stopPoll() {
  if (pollTimer) clearInterval(pollTimer)
  pollTimer = 0
}

function anySheetOpen() {
  return !byId('add-sheet').hidden || !byId('room-sheet').hidden
}

function hasConnections() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.connections &&
    typeof sepzok.connections.list === 'function'
  )
}

async function refreshOcReuse() {
  const wrap = byId('oc-reuse-wrap')
  if (!wrap) return
  if (!hasConnections()) {
    wrap.hidden = true
    return
  }
  try {
    const data = await sepzok.connections.list({ kind: 'openclaw' })
    wrap.hidden = !data || !data.items || !data.items.length
  } catch {
    wrap.hidden = true
  }
}

function openSheet(on) {
  if (!on) closeScan()
  byId('add-sheet').hidden = !on
  if (on) {
    byId('room-sheet').hidden = true
    refreshOcReuse()
  }
  byId('scrim').hidden = !on && byId('room-sheet').hidden
  document.body.classList.toggle('modal-open', anySheetOpen() || !byId('scan-overlay').hidden)
}

function openRoomSheet(on) {
  byId('room-sheet').hidden = !on
  if (on) {
    fillRoomSheet()
    byId('add-sheet').hidden = true
  }
  byId('scrim').hidden = !on && byId('add-sheet').hidden
  document.body.classList.toggle('modal-open', anySheetOpen() || !byId('scan-overlay').hidden)
}

async function enterAs(nickname) {
  showBanner('')
  const data = await api('/v1/weixin-chat/profiles', {
    method: 'POST',
    body: { nickname: nickname || DEFAULT_NICK },
  })
  if (!data || !data.userToken) throw new Error('获取身份失败，请稍后再开')
  session = { userToken: data.userToken, user: data.user }
  persistSession()
  fillMe()
  setStage()
  setTab('chats')
  await refreshRooms()
  startPoll()
}

async function createRoom() {
  try {
    const title = byId('new-title').value.trim()
    const data = await api('/v1/weixin-chat/rooms', {
      method: 'POST',
      body: title ? { title } : {},
    })
    openSheet(false)
    byId('new-title').value = ''
    await refreshRooms()
    await openThread(data.room)
  } catch (err) {
    toast(err.message || '开不了这场', 'error')
  }
}

async function openBoundOpenclawRoom(body) {
  if (ocBusy) return
  ocBusy = true
  try {
    const title = byId('new-title').value.trim()
    const data = await api('/v1/weixin-chat/rooms', {
      method: 'POST',
      body: {
        title: title || '电脑会话',
        ...body,
      },
    })
    openSheet(false)
    closeScan()
    byId('new-title').value = ''
    byId('oc-qr').value = ''
    await refreshRooms()
    await openThread(data.room)
  } catch (err) {
    toast(err.message || '接不上电脑上的助手', 'error')
  } finally {
    ocBusy = false
  }
}

async function reuseOpenclawConnection() {
  if (!hasConnections()) {
    toast('还没有可接着用的连接', 'error')
    return
  }
  try {
    const listed = await sepzok.connections.list({ kind: 'openclaw' })
    const item = listed && listed.items && listed.items[0]
    if (!item) {
      toast('还没有可接着用的连接', 'error')
      return
    }
    const row = await sepzok.connections.get(item.id)
    const payload = (row && row.payload) || {}
    if (payload.qrcode) {
      await openBoundOpenclawRoom({ openclawQrcode: payload.qrcode })
      return
    }
    if (payload.userToken) {
      await openBoundOpenclawRoom({ openclawUserToken: payload.userToken })
      return
    }
    toast('还没有可接着用的连接', 'error')
  } catch (err) {
    toast(err.message || '接不上电脑上的助手', 'error')
  }
}

async function createOpenclawRoom(raw) {
  if (ocBusy) return
  let parsed
  try {
    parsed = parseQrInput(raw)
  } catch (err) {
    toast(err.message || '看不出这是登录码', 'error')
    return
  }
  await openBoundOpenclawRoom({ openclawQrcode: parsed.qrcode })
}

function hasSepzokMedia() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.media &&
    typeof sepzok.media.pick === 'function'
  )
}

function hasHostScanQr() {
  return hasSepzokMedia() && typeof sepzok.media.scanQr === 'function'
}

function hasBarcodeDetector() {
  return typeof BarcodeDetector === 'function'
}

function setScanHint(msg) {
  const el = byId('scan-hint')
  if (el) el.textContent = msg || '对准电脑屏幕上的码'
}

function stopLiveScan() {
  if (scanRaf) {
    cancelAnimationFrame(scanRaf)
    scanRaf = 0
  }
  if (scanStream) {
    scanStream.getTracks().forEach((track) => {
      track.stop()
    })
    scanStream = null
  }
  const video = byId('scan-video')
  if (video) video.srcObject = null
}

function closeScan() {
  stopLiveScan()
  scanBusy = false
  const overlay = byId('scan-overlay')
  if (overlay) overlay.hidden = true
  document.body.classList.toggle('modal-open', anySheetOpen())
}

async function ensureCamera() {
  if (typeof window.requestHostPermission === 'function') {
    const st = await window.requestHostPermission('camera')
    if (st === 'denied') throw new Error('需在系统设置中允许相机')
  }
}

async function decodeQr(source) {
  if (!hasBarcodeDetector()) throw new Error('这台设备认不出码，请把登录码贴进来')
  const codes = await new BarcodeDetector({ formats: ['qr_code'] }).detect(source)
  if (!codes || !codes[0] || !codes[0].rawValue) throw new Error('没有认出登录码')
  return String(codes[0].rawValue)
}

function applyScannedPayload(raw) {
  byId('oc-qr').value = String(raw || '').trim()
  closeScan()
  createOpenclawRoom(raw)
}

function inviteCodeFromScan(raw) {
  const m = String(raw || '').match(/\/v1\/weixin-chat\/g\/([A-Za-z0-9]+)/i)
  return m ? m[1].toLowerCase() : ''
}

async function consumeHostScan() {
  if (
    typeof sepzok === 'undefined' ||
    !sepzok.scan ||
    typeof sepzok.scan.consume !== 'function'
  ) {
    return
  }
  try {
    const hit = await sepzok.scan.consume()
    if (!hit || !hit.rawValue) return
    const raw = String(hit.rawValue)
    const invite = inviteCodeFromScan(raw)
    if (invite) {
      byId('join-code').value = invite
      await joinRoom()
      return
    }
    applyScannedPayload(raw)
  } catch (err) {
    toast((err && err.message) || '扫不了码', 'error')
  }
}

function loopDetect() {
  const video = byId('scan-video')
  if (!video || !scanStream || scanBusy) return
  if (video.readyState < 2) {
    scanRaf = requestAnimationFrame(loopDetect)
    return
  }
  decodeQr(video)
    .then((value) => {
      if (scanBusy) return
      scanBusy = true
      applyScannedPayload(value)
    })
    .catch(() => {
      if (!scanStream) return
      scanRaf = requestAnimationFrame(loopDetect)
    })
}

async function startLiveScan() {
  if (hasHostScanQr()) {
    const hostResult = await sepzok.media.scanQr()
    if (hostResult && hostResult.rawValue) {
      applyScannedPayload(hostResult.rawValue)
    }
    return
  }
  stopLiveScan()
  await ensureCamera()
  const overlay = byId('scan-overlay')
  if (overlay) overlay.hidden = false
  document.body.classList.add('modal-open')
  setScanHint('对准电脑屏幕上的码')
  // Light-app iframe must not getUserMedia — host scanQr already tried above.
  setScanHint('请用拍照或相册选码（轻应用不走 iframe 开镜）')
}

async function pickFallbackFile(mode) {
  const inputEl = byId('scan-file')
  if (mode === 'camera') {
    await ensureCamera()
    inputEl.setAttribute('capture', 'environment')
  } else {
    if (typeof window.requestHostPermission === 'function') {
      const st = await window.requestHostPermission('media_images')
      if (st === 'denied') throw new Error('需允许访问照片')
    }
    inputEl.removeAttribute('capture')
  }
  inputEl.value = ''
  inputEl.setAttribute('accept', 'image/*')
  inputEl.removeAttribute('multiple')
  const files = await new Promise((resolve, reject) => {
    let settled = false
    function finish(list) {
      if (settled) return
      settled = true
      inputEl.removeEventListener('change', onChange)
      window.removeEventListener('focus', onFocus)
      resolve(list)
    }
    function onChange() {
      finish(inputEl.files ? Array.from(inputEl.files) : [])
    }
    function onFocus() {
      window.setTimeout(() => {
        if (!settled) finish([])
      }, PICK_INPUT_FOCUS_CANCEL_MS)
    }
    inputEl.addEventListener('change', onChange, { once: true })
    window.addEventListener('focus', onFocus, { once: true })
    try {
      inputEl.click()
    } catch (err) {
      settled = true
      inputEl.removeEventListener('change', onChange)
      window.removeEventListener('focus', onFocus)
      reject(err)
    }
  })
  if (!files.length) return null
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('读取图片失败'))
    }
    reader.onerror = () => {
      reject(new Error('读取图片失败'))
    }
    reader.readAsDataURL(files[0])
  })
  return { dataUrl }
}

async function pickScanImage(mode) {
  let picked = null
  if (hasSepzokMedia()) {
    const result = await sepzok.media.pick({
      purpose: 'display',
      source: mode === 'camera' ? 'camera' : 'album',
      maxCount: 1,
    })
    picked = result && result.images && result.images[0]
  } else {
    picked = await pickFallbackFile(mode)
  }
  if (!picked || !picked.dataUrl) return
  const img = new Image()
  await new Promise((resolve, reject) => {
    img.onload = resolve
    img.onerror = () => reject(new Error('图片打开失败'))
    img.src = picked.dataUrl
  })
  const value = await decodeQr(img)
  applyScannedPayload(value)
}

async function joinRoom() {
  try {
    const inviteCode = byId('join-code').value.trim().toLowerCase()
    const data = await api('/v1/weixin-chat/rooms/join', {
      method: 'POST',
      body: { inviteCode },
    })
    openSheet(false)
    byId('join-code').value = ''
    await refreshRooms()
    await openThread(data.room)
  } catch (err) {
    toast(err.message || '加不进去', 'error')
  }
}

function growComposer() {
  const el = byId('composer')
  if (!el) return
  el.style.height = 'auto'
  el.style.height = Math.min(el.scrollHeight, 120) + 'px'
}

async function send() {
  if (!thread) return
  const input = byId('composer')
  const text = input.value.trim()
  if (!text) return
  input.value = ''
  growComposer()
  const mine = session && session.user ? session.user.userId : ''
  const pending = {
    id: localSendId(),
    userId: mine,
    nickname: (session && session.user && session.user.nickname) || DEFAULT_NICK,
    text,
    at: Date.now(),
    pending: true,
  }
  appendBubbles([pending], false)
  input.focus()
  try {
    const data = await api(
      '/v1/weixin-chat/rooms/' + encodeURIComponent(thread.roomId) + '/messages',
      { method: 'POST', body: { text } },
    )
    const row = document.getElementById('m-' + pending.id)
    if (data.message) settlePendingRow(row, data.message)
    else if (row) row.remove()
  } catch (err) {
    const row = document.getElementById('m-' + pending.id)
    if (row) row.remove()
    if (!input.value.trim()) input.value = text
    growComposer()
    toast(err.message || '发送失败', 'error')
    input.focus()
  }
}

async function copyText(value, ok) {
  try {
    if (typeof sepzok !== 'undefined' && sepzok.clipboard && typeof sepzok.clipboard.write === 'function') {
      await sepzok.clipboard.write({ text: value })
    } else {
      await navigator.clipboard.writeText(value)
    }
    toast(ok)
  } catch {
    toast(value)
  }
}

async function shareInvite(copyFallback) {
  if (!thread) return
  const url = thread.inviteUrl
  const title = thread.title || APP_NAME
  if (hasShare()) {
    try {
      await sepzok.share.send({
        title,
        url,
        text: thread.openclawBound
          ? '打开就能进这场口信，一起跟电脑上的助手聊'
          : '打开就能进这场口信',
      })
      return
    } catch (err) {
      if (!copyFallback) toast(err.message || '分享取消', 'error')
    }
  }
  await copyText(url, '已复制邀请链接')
}

async function saveNick() {
  const nickname = byId('me-nick').value.trim()
  try {
    const data = await api('/v1/weixin-chat/me', {
      method: 'PUT',
      body: { nickname },
    })
    session.user = data.user
    persistSession()
    fillMe()
    toast('称呼已改')
  } catch (err) {
    toast(err.message || '改不了', 'error')
  }
}

async function copyMyId() {
  const id = session && session.user && session.user.userId
  if (!id) {
    toast('还没有身份', 'error')
    return
  }
  await copyText(id, '已复制身份')
}

async function resume() {
  setStage()
  if (!apiBase()) {
    session = null
    setStage()
    return
  }
  if (!session || !session.userToken) {
    try {
      await enterAs(DEFAULT_NICK)
    } catch (err) {
      session = null
      persistSession()
      setStage()
      const lead = byId('offline-lead')
      if (lead) lead.textContent = err.message || '现在进不去，请稍后再开。'
      byId('offline-stage').hidden = false
      byId('main-stage').hidden = true
      byId('thread-stage').hidden = true
    }
    return
  }
  try {
    const data = await api('/v1/weixin-chat/me')
    session.user = data.user
    persistSession()
    fillMe()
    setStage()
    setTab('chats')
    await refreshRooms()
    startPoll()
  } catch {
    try {
      await enterAs((session && session.user && session.user.nickname) || DEFAULT_NICK)
    } catch (err) {
      session = null
      persistSession()
      setStage()
      showBanner(err.message || '进不去，请稍后再开。')
    }
  }
}

byId('btn-add').addEventListener('click', () => openSheet(true))
byId('btn-add-close').addEventListener('click', () => openSheet(false))
byId('btn-room-close').addEventListener('click', () => openRoomSheet(false))
byId('scrim').addEventListener('click', () => {
  openSheet(false)
  openRoomSheet(false)
})
byId('btn-create').addEventListener('click', createRoom)
byId('btn-oc-reuse').addEventListener('click', () => {
  reuseOpenclawConnection()
})
byId('btn-oc-scan').addEventListener('click', () => {
  startLiveScan().catch((err) => toast(err.message || '扫不了码', 'error'))
})
byId('btn-oc-claim').addEventListener('click', () => {
  createOpenclawRoom(byId('oc-qr').value)
})
byId('btn-scan-close').addEventListener('click', closeScan)
byId('btn-scan-photo').addEventListener('click', () => {
  pickScanImage('camera').catch((err) => toast(err.message || '识不了码', 'error'))
})
byId('btn-scan-album').addEventListener('click', () => {
  pickScanImage('album').catch((err) => toast(err.message || '识不了码', 'error'))
})
byId('btn-join').addEventListener('click', joinRoom)
byId('btn-back').addEventListener('click', closeThread)
byId('btn-send').addEventListener('click', send)
byId('btn-invite').addEventListener('click', () => openRoomSheet(true))
byId('btn-share').addEventListener('click', () => shareInvite(true))
byId('btn-copy-code').addEventListener('click', () => {
  if (!thread) return
  copyText(thread.inviteCode, '已复制邀请码')
})
byId('btn-copy-link').addEventListener('click', () => {
  if (!thread) return
  copyText(thread.inviteUrl, '已复制邀请链接')
})
byId('btn-save-nick').addEventListener('click', saveNick)
byId('btn-copy-id').addEventListener('click', copyMyId)
byId('chat-seek').addEventListener('input', (e) => {
  chatQuery = e.target.value
  renderChats()
})
byId('people-seek').addEventListener('input', (e) => {
  peopleQuery = e.target.value
  renderContacts()
})
byId('composer').addEventListener('input', growComposer)
byId('composer').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    send()
  }
})
;['chats', 'contacts', 'me'].forEach((key) => {
  byId('nav-' + key).addEventListener('click', () => setTab(key))
})

resume()
  .then(() => consumeHostScan())
  .catch((err) => {
  const lead = byId('offline-lead')
  if (lead) lead.textContent = (err && err.message) || '现在进不去，请稍后再开。'
  byId('offline-stage').hidden = false
  byId('main-stage').hidden = true
  byId('thread-stage').hidden = true
})
