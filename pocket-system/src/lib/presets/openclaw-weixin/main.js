/**
 * Official template: openclaw-weixin
 * Cloud channel desk. Pairing talks iLink to CLOUD_PUBLIC_BASE_URL.
 * API root: pairing QR URL, else sepzok.cloud.getApiBase() — never a typed URL.
 * storage: pocket-openclaw-weixin-
 */
const PREFIX = 'pocket-openclaw-weixin-'
const KEYS = {
  session: PREFIX + 'session',
  messages: PREFIX + 'messages',
}

function byId(id) {
  return document.getElementById(id)
}

function loadJSON(key, fallback) {
  try {
    var raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch (e) {
    return fallback
  }
}

function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch (e) {
    toast('本地保存失败', 'error')
    return false
  }
}

function toast(msg, kind) {
  var el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  el.classList.remove('is-ok', 'is-err')
  if (kind === 'ok') el.classList.add('is-ok')
  if (kind === 'error') el.classList.add('is-err')
}

function showBanner(msg) {
  var el = byId('api-banner')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
}

function hostApiBase() {
  if (typeof sepzok === 'undefined' || !sepzok.cloud || typeof sepzok.cloud.getApiBase !== 'function') {
    return ''
  }
  return String(sepzok.cloud.getApiBase() || '').replace(/\/$/, '')
}

function resolveClaimBase(parsed) {
  var fromQr = (parsed && parsed.baseurl) || inferApiBase(parsed && parsed.img, '')
  return String(fromQr || hostApiBase() || '').replace(/\/$/, '')
}

var PICK_INPUT_FOCUS_CANCEL_MS = 1500
var scanRaf = 0
var scanStream = null
var scanBusy = false
var pendingImage = null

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
  var el = byId('scan-hint')
  if (el) el.textContent = msg || '对准电脑屏幕上的码'
}

function stopLiveScan() {
  if (scanRaf) {
    cancelAnimationFrame(scanRaf)
    scanRaf = 0
  }
  if (scanStream) {
    scanStream.getTracks().forEach(function (track) {
      track.stop()
    })
    scanStream = null
  }
  var video = byId('scan-video')
  if (video) video.srcObject = null
}

function closeScan() {
  stopLiveScan()
  scanBusy = false
  var overlay = byId('scan-overlay')
  if (overlay) overlay.hidden = true
}

async function ensureCamera() {
  if (typeof window.requestHostPermission === 'function') {
    var st = await window.requestHostPermission('camera')
    if (st === 'denied') throw new Error('需在系统设置中允许相机')
  }
}

async function decodeQr(source) {
  if (!hasBarcodeDetector()) throw new Error('这台设备认不出码，请把登录码贴进来')
  var codes = await new BarcodeDetector({ formats: ['qr_code'] }).detect(source)
  if (!codes || !codes[0] || !codes[0].rawValue) throw new Error('没有认出登录码')
  return String(codes[0].rawValue)
}

function applyScannedPayload(raw) {
  byId('qr-input').value = String(raw || '').trim()
  closeScan()
  claim()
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
    var hit = await sepzok.scan.consume()
    if (!hit || !hit.rawValue) return
    applyScannedPayload(hit.rawValue)
  } catch (err) {
    toast((err && err.message) || String(err), 'error')
  }
}

function loopDetect() {
  var video = byId('scan-video')
  if (!video || !scanStream || scanBusy) return
  if (video.readyState < 2) {
    scanRaf = requestAnimationFrame(loopDetect)
    return
  }
  decodeQr(video)
    .then(function (value) {
      if (scanBusy) return
      scanBusy = true
      applyScannedPayload(value)
    })
    .catch(function () {
      if (!scanStream) return
      scanRaf = requestAnimationFrame(loopDetect)
    })
}

async function startLiveScan() {
  if (hasHostScanQr()) {
    var hostResult = await sepzok.media.scanQr()
    if (hostResult && hostResult.rawValue) {
      applyScannedPayload(hostResult.rawValue)
    }
    return
  }
  stopLiveScan()
  await ensureCamera()
  var overlay = byId('scan-overlay')
  if (overlay) overlay.hidden = false
  setScanHint('对准电脑屏幕上的码')
  // Light-app iframe must not getUserMedia — host scanQr already tried above.
  setScanHint('请用拍照或相册选码（轻应用不走 iframe 开镜）')
}

async function pickHostImage(mode) {
  if (hasSepzokMedia()) {
    var picked = await sepzok.media.pick({
      source: mode === 'camera' ? 'camera' : 'album',
      maxCount: 1,
      purpose: 'display',
    })
    var image = picked && picked.images && picked.images[0]
    return image || null
  }
  return pickFallbackFile(mode)
}

async function pickFallbackFile(mode) {
  var inputEl = byId('scan-file')
  if (mode === 'camera') {
    await ensureCamera()
    inputEl.setAttribute('capture', 'environment')
  } else {
    if (typeof window.requestHostPermission === 'function') {
      var st = await window.requestHostPermission('media_images')
      if (st === 'denied') throw new Error('需允许访问照片')
    }
    inputEl.removeAttribute('capture')
  }
  inputEl.value = ''
  inputEl.setAttribute('accept', 'image/*')
  inputEl.removeAttribute('multiple')
  var files = await new Promise(function (resolve, reject) {
    var settled = false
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
      window.setTimeout(function () {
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
  var dataUrl = await new Promise(function (resolve, reject) {
    var reader = new FileReader()
    reader.onload = function () {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('读取图片失败'))
    }
    reader.onerror = function () {
      reject(new Error('读取图片失败'))
    }
    reader.readAsDataURL(files[0])
  })
  return { dataUrl: dataUrl, mime: files[0].type || 'image/jpeg', name: files[0].name }
}

async function imageFromDataUrl(dataUrl) {
  var img = new Image()
  await new Promise(function (resolve, reject) {
    img.onload = resolve
    img.onerror = function () {
      reject(new Error('图片打开失败'))
    }
    img.src = dataUrl
  })
  return img
}

async function pickScanImage(mode) {
  var picked = await pickHostImage(mode)
  if (!picked || !picked.dataUrl) return
  var img = await imageFromDataUrl(picked.dataUrl)
  var value = await decodeQr(img)
  applyScannedPayload(value)
}

function showAttachPreview() {
  var wrap = byId('attach-preview')
  var img = byId('attach-img')
  if (!wrap || !img) return
  if (!pendingImage || !pendingImage.dataUrl) {
    wrap.hidden = true
    img.removeAttribute('src')
    return
  }
  img.src = pendingImage.dataUrl
  wrap.hidden = false
}

function setPickSheet(open) {
  var el = byId('pick-sheet')
  if (el) el.hidden = !open
}

async function attachChatImage(mode) {
  var picked = await pickHostImage(mode)
  if (!picked || !picked.dataUrl) return
  pendingImage = {
    dataUrl: picked.dataUrl,
    mime: picked.mime,
    name: picked.name,
  }
  showAttachPreview()
}

function api(base, path, opts) {
  var headers = { 'Content-Type': 'application/json' }
  if (opts && opts.token) headers.Authorization = 'Bearer ' + opts.token
  return fetch(base.replace(/\/$/, '') + path, {
    method: (opts && opts.method) || 'GET',
    headers: headers,
    body: opts && opts.body ? JSON.stringify(opts.body) : undefined,
  }).then(function (res) {
    return res.text().then(function (text) {
      var data
      try {
        data = text ? JSON.parse(text) : {}
      } catch (e) {
        data = { message: text }
      }
      if (!res.ok) {
        throw new Error(data.message || data.errmsg || data.error || '请求失败 ' + res.status)
      }
      return data
    })
  })
}

var session = loadJSON(KEYS.session, null)
var messages = loadJSON(KEYS.messages, [])
var pollTimer = null

function setPill(text, kind) {
  var el = byId('conn-pill')
  if (!el) return
  el.textContent = text
  el.classList.toggle('is-ok', kind === 'ok')
  el.classList.toggle('is-err', kind === 'error')
}

function renderMessages() {
  var box = byId('messages')
  var empty = byId('empty')
  if (!box) return
  box.textContent = ''
  messages.forEach(function (m) {
    var div = document.createElement('div')
    div.className = 'bubble ' + (m.role === 'user' ? 'user' : 'bot')
    if (m.image) {
      var img = document.createElement('img')
      img.src = m.image
      img.alt = ''
      div.appendChild(img)
    }
    if (m.text) {
      var text = document.createElement('span')
      text.textContent = m.text
      div.appendChild(text)
    }
    box.appendChild(div)
  })
  if (empty) empty.hidden = messages.length > 0
  box.scrollTop = box.scrollHeight
}

function showChat(connected) {
  byId('pair-stage').hidden = connected
  byId('chat-stage').hidden = !connected
  setPill(connected ? '已连上' : '未连接', connected ? 'ok' : '')
}

function persist() {
  saveJSON(KEYS.session, session)
  var slim = messages.map(function (m) {
    if (!m.image) return m
    return { role: m.role, text: m.text || '[图片]' }
  })
  saveJSON(KEYS.messages, slim)
}

function hasConnections() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.connections &&
    typeof sepzok.connections.publish === 'function'
  )
}

function publishPairedConnection() {
  if (!hasConnections() || !session || !session.userToken) return
  sepzok.connections
    .publish({
      kind: 'openclaw',
      id: 'openclaw',
      label: '电脑助手',
      payload: {
        apiBase: session.apiBase || '',
        userToken: session.userToken || '',
        qrcode: session.qrcode || '',
      },
    })
    .catch(function () {})
}

function revokePairedConnection() {
  if (!hasConnections() || typeof sepzok.connections.revoke !== 'function') return
  sepzok.connections.revoke('openclaw').catch(function () {})
}

function recoverQrcodeThenPublish() {
  if (!session || !session.userToken || !session.apiBase) return
  if (session.qrcode) {
    publishPairedConnection()
    return
  }
  api(session.apiBase, '/v1/openclaw-weixin/session', { token: session.userToken })
    .then(function (data) {
      if (data && data.qrcode) {
        session.qrcode = data.qrcode
        persist()
      }
      publishPairedConnection()
    })
    .catch(function () {
      publishPairedConnection()
    })
}

function stopPoll() {
  if (pollTimer) {
    clearTimeout(pollTimer)
    pollTimer = null
  }
}

function schedulePoll() {
  stopPoll()
  if (!session || !session.userToken || !session.apiBase) return
  pollTimer = setTimeout(function () {
    api(session.apiBase, '/v1/openclaw-weixin/poll', {
      method: 'POST',
      token: session.userToken,
      body: { cursor: session.cursor || 0 },
    })
      .then(function (data) {
        var msgs = (data && data.msgs) || []
        msgs.forEach(function (m) {
          if (m && m.text) messages.push({ role: 'bot', text: m.text })
        })
        if (typeof data.cursor === 'number') session.cursor = data.cursor
        persist()
        renderMessages()
        schedulePoll()
      })
      .catch(function (err) {
        showBanner(err.message || String(err))
        setPill('收信失败', 'error')
        pollTimer = setTimeout(schedulePoll, 4000)
      })
  }, 400)
}

function claim() {
  var raw = byId('qr-input').value
  var parsed
  try {
    parsed = parseQrInput(raw)
  } catch (err) {
    toast(err.message || String(err), 'error')
    return
  }
  var base = resolveClaimBase(parsed)
  if (!base) {
    showBanner('现在连不上线上服务。打开随造的设置，登录之后再回来。完整登录码里若带了地址，扫那个也可以。')
    return
  }
  showBanner('')
  toast('正在连接…')
  api(base, '/v1/openclaw-weixin/claim', { method: 'POST', body: { qrcode: parsed.qrcode } })
    .then(function (data) {
      session = {
        apiBase: base,
        userToken: data.userToken,
        userId: data.userId,
        botId: data.botId,
        qrcode: parsed.qrcode,
        cursor: 0,
      }
      persist()
      publishPairedConnection()
      toast('已连上', 'ok')
      showChat(true)
      renderMessages()
      schedulePoll()
    })
    .catch(function (err) {
      toast(err.message || String(err), 'error')
    })
}

function send() {
  if (!session || !session.userToken) return
  var text = byId('prompt').value.trim()
  var image = pendingImage
  if (!text && !image) return
  byId('prompt').value = ''
  pendingImage = null
  showAttachPreview()
  var outbound = text || '[图片]'
  messages.push({
    role: 'user',
    text: outbound,
    image: image ? image.dataUrl : undefined,
  })
  persist()
  renderMessages()
  api(session.apiBase, '/v1/openclaw-weixin/send', {
    method: 'POST',
    token: session.userToken,
    body: { text: outbound },
  }).catch(function (err) {
    toast(err.message || String(err), 'error')
  })
}

function disconnect() {
  var current = session
  stopPoll()
  if (current && current.userToken && current.apiBase) {
    api(current.apiBase, '/v1/openclaw-weixin/disconnect', {
      method: 'POST',
      token: current.userToken,
    }).catch(function () {})
  }
  session = null
  messages = []
  persist()
  revokePairedConnection()
  showChat(false)
  setPill('未连接')
  toast('已断开', 'ok')
}

function installKeyboardAssist() {
  if (window.__sepzokLayoutAssistInjected) return
  window.__sepzokLayoutAssistInjected = true
  var root = document.documentElement
  function apply() {
    var vv = window.visualViewport
    if (!vv) {
      root.style.setProperty('--vvh', window.innerHeight + 'px')
      return
    }
    root.style.setProperty('--vvh', vv.height + 'px')
  }
  apply()
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', apply)
    window.visualViewport.addEventListener('scroll', apply)
  }
}

installKeyboardAssist()
byId('btn-scan').addEventListener('click', function () {
  startLiveScan().catch(function (err) {
    toast(err.message || String(err), 'error')
  })
})
byId('btn-scan-close').addEventListener('click', closeScan)
byId('btn-scan-photo').addEventListener('click', function () {
  pickScanImage('camera').catch(function (err) {
    toast(err.message || String(err), 'error')
  })
})
byId('btn-scan-album').addEventListener('click', function () {
  pickScanImage('album').catch(function (err) {
    toast(err.message || String(err), 'error')
  })
})
byId('btn-claim').addEventListener('click', claim)
byId('btn-clear-pair').addEventListener('click', function () {
  byId('qr-input').value = ''
})
byId('btn-photo').addEventListener('click', function () {
  setPickSheet(true)
})
byId('btn-sheet-camera').addEventListener('click', function () {
  setPickSheet(false)
  attachChatImage('camera').catch(function (err) {
    toast(err.message || String(err), 'error')
  })
})
byId('btn-sheet-album').addEventListener('click', function () {
  setPickSheet(false)
  attachChatImage('album').catch(function (err) {
    toast(err.message || String(err), 'error')
  })
})
byId('btn-sheet-cancel').addEventListener('click', function () {
  setPickSheet(false)
})
byId('pick-sheet').addEventListener('click', function (e) {
  if (e.target === byId('pick-sheet')) setPickSheet(false)
})
byId('btn-attach-clear').addEventListener('click', function () {
  pendingImage = null
  showAttachPreview()
})
byId('btn-send').addEventListener('click', send)
byId('btn-disconnect').addEventListener('click', disconnect)
document.addEventListener('visibilitychange', function () {
  if (document.hidden) stopLiveScan()
})
if (session && session.userToken && session.apiBase) {
  showChat(true)
  renderMessages()
  schedulePoll()
  recoverQrcodeThenPublish()
} else {
  showChat(false)
  if (!hostApiBase()) {
    showBanner('要先登录随造的线上服务，才能跟电脑上的助手连上。扫完整登录码也可以。')
  }
}
consumeHostScan()
