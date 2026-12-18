/**
 * Official template: weixin-desk
 * CloudBase /v1/weixin-desk is the shop server.
 * API root: sepzok.cloud.getApiBase() only — never a typed URL.
 * storage: pocket-weixin-desk-
 */
const PREFIX = 'pocket-weixin-desk-'
const KEYS = {
  owner: PREFIX + 'owner',
}

function byId(id) {
  return document.getElementById(id)
}

function uid() {
  return crypto.randomUUID
    ? crypto.randomUUID().slice(0, 8)
    : String(Date.now()).slice(-6) + Math.random().toString(36).slice(2, 4)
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

function hideStages() {
  byId('offline-stage').hidden = true
  byId('setup-stage').hidden = true
  byId('desk-stage').hidden = true
}

function showOffline(msg) {
  const lead = byId('offline-lead')
  if (lead && msg) lead.textContent = msg
  hideStages()
  byId('offline-stage').hidden = false
}

function showSetup() {
  hideStages()
  byId('setup-stage').hidden = false
}

function isOwnerInvalid(err) {
  if (!err || typeof err !== 'object') return false
  const code = String(err.code || '')
  const status = Number(err.status)
  return code === 'owner_required' || status === 401
}

function shopNextStep(err) {
  if (err && err.code === 'shop_selfhost_only') {
    return '店招在已认领的 peer 上，请先登录线上服务'
  }
  return err && err.message ? err.message : ''
}

function failRequest(message, extra) {
  const err = new Error(message)
  if (extra && extra.code) err.code = extra.code
  if (extra && extra.status) err.status = extra.status
  return err
}

async function api(path, opts) {
  const base = apiBase()
  if (!base) throw failRequest('现在连不上线上服务，请先在设置里登录')
  const o = opts || {}
  const headers = { 'Content-Type': 'application/json' }
  if (o.token) headers.Authorization = 'Bearer ' + o.token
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
  if (!res.ok) {
    throw failRequest(data.message || data.error || '云端请求失败', {
      code: data.code || data.error,
      status: res.status,
    })
  }
  return data
}

function hasShare() {
  return typeof sepzok !== 'undefined' && sepzok.share && typeof sepzok.share.send === 'function'
}
function hasAi() {
  return typeof sepzok !== 'undefined' && sepzok.ai && typeof sepzok.ai.chat === 'function'
}
function hasRemind() {
  return typeof sepzok !== 'undefined' && sepzok.remind
}
function hasListPreview() {
  return typeof sepzok !== 'undefined' && sepzok.listPreview && typeof sepzok.listPreview.set === 'function'
}

let owner = loadJSON(KEYS.owner, null)
let shop = null
let inbox = []
let pollTimer = 0
let knownIds = new Set()
let editingItemId = ''
let activeThread = null

function persistOwner() {
  saveJSON(KEYS.owner, owner)
}

function clearOwner() {
  owner = null
  shop = null
  inbox = []
  knownIds = new Set()
  try {
    localStorage.removeItem(KEYS.owner)
  } catch {
    /* keep going */
  }
}

function setDesk(on) {
  if (on) {
    hideStages()
    byId('desk-stage').hidden = false
    return
  }
  showSetup()
}

function setView(name) {
  const shopOn = name === 'shop'
  byId('view-shop').hidden = !shopOn
  byId('view-inbox').hidden = shopOn
  byId('tab-shop').classList.toggle('is-active', shopOn)
  byId('tab-inbox').classList.toggle('is-active', !shopOn)
}

function fillShopFields() {
  if (!shop) return
  byId('desk-title').textContent = shop.name || '店招'
  byId('desk-url').textContent = owner && owner.guestUrl ? owner.guestUrl : ''
  byId('shop-name').value = shop.name || ''
  byId('shop-intro').value = shop.intro || ''
  byId('shop-hours').value = shop.hours || ''
  byId('shop-pay').value = shop.payNote || ''
  byId('shop-welcome').value = shop.welcome || ''
  renderItems()
}

function renderItems() {
  const list = byId('item-list')
  list.innerHTML = ''
  const items = (shop && shop.items) || []
  items.forEach((item) => {
    const li = document.createElement('li')
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'item'
    btn.innerHTML =
      '<span><span class="item-name"></span><span class="item-meta"></span></span>'
    btn.querySelector('.item-name').textContent = item.name + (item.priceNote ? ' · ' + item.priceNote : '')
    btn.querySelector('.item-meta').textContent = item.note || '点按改'
    btn.addEventListener('click', () => openItem(item))
    const del = document.createElement('button')
    del.type = 'button'
    del.className = 'btn btn-ghost btn-sm'
    del.textContent = '拿下'
    del.addEventListener('click', (ev) => {
      ev.stopPropagation()
      shop.items = (shop.items || []).filter((row) => row.id !== item.id)
      renderItems()
    })
    li.appendChild(btn)
    li.appendChild(del)
    list.appendChild(li)
  })
}

function openItem(item) {
  editingItemId = item ? item.id : ''
  byId('item-title').textContent = item ? '改一条' : '加一条'
  byId('item-name').value = item ? item.name : ''
  byId('item-price').value = item ? item.priceNote : ''
  byId('item-note').value = item ? item.note : ''
  openSheet('item-sheet')
}

function openSheet(id) {
  byId('scrim').hidden = false
  byId(id).hidden = false
  document.body.classList.add('modal-open')
}

function closeSheets() {
  byId('scrim').hidden = true
  byId('item-sheet').hidden = true
  byId('thread-sheet').hidden = true
  document.body.classList.remove('modal-open')
  activeThread = null
}

function renderInbox() {
  const list = byId('inbox-list')
  const empty = byId('inbox-empty')
  const count = byId('inbox-count')
  list.innerHTML = ''
  const open = inbox.filter((row) => row.status !== 'done')
  count.textContent = open.length ? String(open.length) : ''
  empty.hidden = inbox.length > 0
  inbox.forEach((row) => {
    const li = document.createElement('li')
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'inbox-row'
    const title = document.createElement('span')
    title.className = 'inbox-name'
    title.textContent = (row.guestName || '客人') + (row.itemName ? ' · ' + row.itemName : '')
    const meta = document.createElement('span')
    meta.className = 'inbox-meta'
    meta.textContent = (row.status === 'done' ? '已办完 · ' : '') + (row.message || '')
    const wrap = document.createElement('span')
    wrap.appendChild(title)
    wrap.appendChild(meta)
    btn.appendChild(wrap)
    btn.addEventListener('click', () => openThread(row))
    li.appendChild(btn)
    list.appendChild(li)
  })
  if (hasListPreview()) {
    const latest = inbox[0]
    sepzok.listPreview
      .set({
        text: latest
          ? (open.length ? open.length + ' 件未办 · ' : '') + (latest.guestName || '客人')
          : '店招已开，还没有来件',
      })
      .catch(() => {})
  }
}

function openThread(row) {
  activeThread = row
  byId('thread-title').textContent = (row.guestName || '客人') + (row.contact ? ' · ' + row.contact : '')
  const box = byId('thread-body')
  box.innerHTML = ''
  const first = document.createElement('div')
  first.className = 'bubble'
  first.textContent = (row.itemName ? '【' + row.itemName + '】 ' : '') + (row.message || '')
  box.appendChild(first)
  ;(row.replies || []).forEach((r) => {
    const el = document.createElement('div')
    el.className = 'bubble' + (r.from === 'owner' ? ' is-owner' : '')
    el.textContent = (r.from === 'owner' ? '我：' : '客人：') + r.text
    box.appendChild(el)
  })
  byId('reply-text').value = ''
  openSheet('thread-sheet')
}

async function refreshInbox(opts) {
  if (!owner || !owner.ownerToken) return
  const silent = opts && opts.silent
  try {
    const data = await api('/v1/weixin-desk/owner/inbox', { token: owner.ownerToken })
    const next = Array.isArray(data.inbox) ? data.inbox : []
    const fresh = next.filter((row) => row.status !== 'done' && !knownIds.has(row.id))
    inbox = next
    next.forEach((row) => knownIds.add(row.id))
    renderInbox()
    if (fresh.length && hasRemind()) {
      try {
        const perm = await sepzok.remind.getPermission()
        if (perm === 'granted') {
          await sepzok.remind.schedule({
            in: 800,
            title: shop && shop.name ? shop.name : '店招',
            body: fresh[0].guestName + ' 留了一句',
            tag: 'weixin-desk-inbox',
            mode: 'persist',
          })
        }
      } catch {
        /* remind is optional */
      }
    }
  } catch (err) {
    if (!silent) toast(err.message || '来件刷新失败', 'error')
  }
}

function schedulePoll() {
  if (pollTimer) clearTimeout(pollTimer)
  pollTimer = setTimeout(async () => {
    await refreshInbox({ silent: true })
    schedulePoll()
  }, 8000)
}

async function openShop(name) {
  const label = String(name || '').trim() || '未命名店招'
  const btn = byId('btn-open')
  if (btn) btn.disabled = true
  try {
    const data = await api('/v1/weixin-desk/shops', {
      method: 'POST',
      body: { name: label },
    })
    owner = {
      slug: data.slug,
      ownerToken: data.ownerToken,
      guestUrl: data.guestUrl,
    }
    shop = data.shop
    persistOwner()
    knownIds = new Set()
    setDesk(true)
    fillShopFields()
    await refreshInbox()
    schedulePoll()
    showBanner('')
    toast('店招已开')
    return true
  } catch (err) {
    const msg = shopNextStep(err) || '开店失败'
    toast(msg, 'error')
    showBanner(msg)
    showSetup()
    return false
  } finally {
    if (btn) btn.disabled = false
  }
}

async function restoreOwner() {
  if (!owner || !owner.ownerToken) return 'none'
  try {
    const data = await api('/v1/weixin-desk/owner/shop', { token: owner.ownerToken })
    owner.guestUrl = data.guestUrl || owner.guestUrl
    shop = data.shop
    persistOwner()
    inbox = Array.isArray(shop.inbox) ? shop.inbox : []
    inbox.forEach((row) => knownIds.add(row.id))
    setDesk(true)
    fillShopFields()
    renderInbox()
    schedulePoll()
    showBanner('')
    return 'ok'
  } catch (err) {
    if (isOwnerInvalid(err)) {
      clearOwner()
      return 'invalid'
    }
    return 'offline'
  }
}

async function boot() {
  if (!apiBase()) {
    showOffline('')
    return
  }
  const restored = await restoreOwner()
  if (restored === 'ok') return
  if (restored === 'offline') {
    showOffline('店招尚未连接云。原店招还在，连接后再打开。')
    return
  }
  showSetup()
}

async function saveShop() {
  if (!owner || !owner.ownerToken) return
  const btn = byId('btn-save-shop')
  btn.disabled = true
  try {
    const data = await api('/v1/weixin-desk/owner/shop', {
      method: 'PUT',
      token: owner.ownerToken,
      body: {
        name: byId('shop-name').value.trim(),
        intro: byId('shop-intro').value.trim(),
        hours: byId('shop-hours').value.trim(),
        payNote: byId('shop-pay').value.trim(),
        welcome: byId('shop-welcome').value.trim(),
        items: shop.items || [],
      },
    })
    shop = data.shop
    owner.guestUrl = data.guestUrl || owner.guestUrl
    persistOwner()
    fillShopFields()
    toast('已写上店招')
  } catch (err) {
    toast(shopNextStep(err) || '写入失败', 'error')
  } finally {
    btn.disabled = false
  }
}

async function shareDesk() {
  if (!owner || !owner.guestUrl) {
    toast('还没有客人链接', 'error')
    return
  }
  const text = (shop && shop.name ? shop.name : '店招') + ' · 打开就能留言'
  if (hasShare()) {
    try {
      const can = await sepzok.share.canSend()
      if (!can) throw new Error('当前环境无法分享')
      await sepzok.share.send({ title: shop && shop.name, text: text, url: owner.guestUrl })
      return
    } catch (err) {
      toast(err.message || '分享发送失败', 'error')
    }
  }
  try {
    await writeClipboard(owner.guestUrl)
    toast('已复制客人链接')
  } catch {
    toast('复制失败，请长按地址栏', 'error')
  }
}

async function writeClipboard(text) {
  if (typeof sepzok !== 'undefined' && sepzok.clipboard && typeof sepzok.clipboard.write === 'function') {
    await sepzok.clipboard.write({ text: text })
    return
  }
  await navigator.clipboard.writeText(text)
}

async function copyLink() {
  if (!owner || !owner.guestUrl) {
    toast('还没有客人链接', 'error')
    return
  }
  try {
    await writeClipboard(owner.guestUrl)
    toast('已复制客人链接')
  } catch {
    toast('复制失败', 'error')
  }
}

async function sendReply() {
  if (!owner || !activeThread) return
  const text = byId('reply-text').value.trim()
  if (!text) {
    toast('先写回复', 'error')
    return
  }
  try {
    const data = await api('/v1/weixin-desk/owner/reply', {
      method: 'POST',
      token: owner.ownerToken,
      body: { requestId: activeThread.id, text: text },
    })
    activeThread = data.thread
    inbox = inbox.map((row) => (row.id === data.thread.id ? data.thread : row))
    renderInbox()
    openThread(data.thread)
    toast('已送出')
  } catch (err) {
    toast(err.message || '发送失败', 'error')
  }
}

async function markDone() {
  if (!owner || !activeThread) return
  try {
    const data = await api('/v1/weixin-desk/owner/status', {
      method: 'POST',
      token: owner.ownerToken,
      body: { requestId: activeThread.id, status: 'done' },
    })
    inbox = inbox.map((row) => (row.id === data.thread.id ? data.thread : row))
    renderInbox()
    closeSheets()
    toast('已办完')
  } catch (err) {
    toast(err.message || '标记失败', 'error')
  }
}

async function draftReply() {
  if (!hasAi()) {
    toast('当前环境无对话能力，请自己写', 'error')
    return
  }
  if (!activeThread) return
  const btn = byId('btn-ai-draft')
  btn.disabled = true
  btn.textContent = '起草中'
  try {
    const history = (activeThread.replies || [])
      .map((r) => (r.from === 'owner' ? '店主：' : '客人：') + r.text)
      .join('\n')
    const result = await sepzok.ai.chat({
      messages: [
        {
          role: 'system',
          content:
            '你替店主回一条短讯。语气像当面说话，不要营销腔，不要表情符号。付款只提转账或到店付。只输出回复正文。',
        },
        {
          role: 'user',
          content:
            '店招：' +
            ((shop && shop.name) || '') +
            '\n见面先说：' +
            ((shop && shop.welcome) || '') +
            '\n客人：' +
            (activeThread.message || '') +
            (history ? '\n' + history : ''),
        },
      ],
    })
    const text = (result && (result.text || result.content)) || ''
    if (!text) throw new Error('没有起草结果')
    byId('reply-text').value = String(text).trim()
  } catch (err) {
    toast(err.message || '起草失败', 'error')
  } finally {
    btn.disabled = false
    btn.textContent = '起草'
  }
}

byId('btn-open').addEventListener('click', () => {
  const name = byId('setup-name').value.trim() || '未命名店招'
  void openShop(name)
})
byId('btn-save-shop').addEventListener('click', saveShop)
byId('btn-share').addEventListener('click', shareDesk)
byId('btn-copy').addEventListener('click', copyLink)
byId('btn-add-item').addEventListener('click', () => openItem(null))
byId('btn-item-close').addEventListener('click', closeSheets)
byId('btn-thread-close').addEventListener('click', closeSheets)
byId('scrim').addEventListener('click', closeSheets)
byId('btn-item-save').addEventListener('click', () => {
  const name = byId('item-name').value.trim()
  if (!name) {
    toast('先写名称', 'error')
    return
  }
  if (!shop.items) shop.items = []
  const row = {
    id: editingItemId || uid(),
    name: name,
    priceNote: byId('item-price').value.trim(),
    note: byId('item-note').value.trim(),
  }
  const idx = shop.items.findIndex((item) => item.id === row.id)
  if (idx >= 0) shop.items[idx] = row
  else shop.items.push(row)
  renderItems()
  closeSheets()
})
byId('btn-reply').addEventListener('click', sendReply)
byId('btn-done').addEventListener('click', markDone)
byId('btn-ai-draft').addEventListener('click', draftReply)
byId('tab-shop').addEventListener('click', () => setView('shop'))
byId('tab-inbox').addEventListener('click', () => {
  setView('inbox')
  refreshInbox()
})
boot()
