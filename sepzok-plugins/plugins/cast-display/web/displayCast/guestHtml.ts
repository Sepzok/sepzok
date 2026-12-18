import { displayFaviconLink } from './displayFavicon.mjs'
import {
  DISPLAY_GUEST_OCCUPIED_IDLE_MS,
  DISPLAY_GUEST_OCCUPIED_POLL_MS,
  DISPLAY_GUEST_PENDING_IDLE_MS,
  DISPLAY_GUEST_POLL_MS,
  DISPLAY_GUEST_WAIT_IDLE_MS,
  displayGuestOccupiedStateKey,
  displayGuestPollPlan,
} from './displayGuestIdle.mjs'
import { getGuestSpeechHostJs } from './guestSpeechHost.mjs'
import { getBuildGuestSrcdocJs, GUEST_IFRAME_SANDBOX } from './guestSrcdoc.ts'
import { escapeHtml } from '../../../../src/lib/htmlEscape.ts'
import { STANDALONE_SURFACE_DEPTH_CSS } from './standaloneSurfaceDepthCss.ts'

const STYLES = `
:root {
  --paper: oklch(96% 0.012 95);
  --ink: oklch(24% 0.03 70);
  --muted: oklch(48% 0.02 80);
  --line: oklch(86% 0.016 90);
  --focus: oklch(32% 0.04 70);
  --font: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --display: "Songti SC", "Palatino Linotype", serif;
${STANDALONE_SURFACE_DEPTH_CSS}
}
*, *::before, *::after { box-sizing: border-box; }
html, body { margin: 0; min-height: 100%; background: var(--paper); color: var(--ink); font-family: var(--font); }
button { font: inherit; color: inherit; appearance: none; -webkit-appearance: none; border: 0; background: none; cursor: pointer; }
button:disabled { opacity: 0.45; cursor: default; }
button:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
.app { min-height: 100dvh; display: flex; flex-direction: column; }
.stage { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 28px 20px 40px; text-align: center; gap: 16px; }
h1 { font-family: var(--display); font-size: 1.6rem; margin: 0; font-weight: 650; }
.lead { margin: 0; color: var(--muted); max-width: 28rem; line-height: 1.5; }
.qr { width: min(240px, 70vw); height: auto; background: var(--surface-raised); padding: 10px; border: 1px solid var(--edge-line); box-shadow: var(--depth-card); }
.code { font-variant-numeric: tabular-nums; letter-spacing: 0.12em; font-size: 1.25rem; }
.match { font-variant-numeric: tabular-nums; font-size: 3rem; letter-spacing: 0.16em; font-weight: 700; }
.row { display: flex; flex-wrap: wrap; gap: 12px; justify-content: center; align-items: center; }
input { font: inherit; color: inherit; }
.desk { min-height: 44px; padding: 0 12px; border: 1px solid var(--edge-line-strong); background: var(--surface-raised); box-shadow: var(--depth-inset); letter-spacing: 0.16em; text-align: center; width: min(16rem, 100%); }
.btn { min-height: 44px; padding: 0 18px; border: 1px solid var(--ink); background: var(--ink); color: var(--paper); box-shadow: var(--depth-control); }
.btn.ghost { background: var(--surface-raised); color: var(--ink); border-color: var(--edge-line); box-shadow: var(--depth-control); }
.pending { width: min(420px, 100%); display: grid; gap: 12px; }
.card { border: 1px solid var(--edge-line); background: var(--surface-raised); box-shadow: var(--depth-card); padding: 16px; display: grid; gap: 10px; justify-items: center; }
/* safe-area-exempt: .frame 投屏客页全屏铺底 */
.frame { position: fixed; inset: 0; border: 0; width: 100%; height: 100%; background: #fff; }
.bar { position: fixed; top: 0; right: 0; z-index: 2; padding: max(10px, var(--safe-top, env(safe-area-inset-top, 0px))) 10px 10px; display: flex; gap: 8px; flex-wrap: wrap; }
.speech-bar { position: fixed; top: 0; left: 0; z-index: 2; padding: max(10px, var(--safe-top, env(safe-area-inset-top, 0px))) 10px 10px; }
.dock { position: fixed; bottom: 0; left: 0; right: 0; z-index: 2; padding: 10px 10px max(10px, var(--safe-bottom, env(safe-area-inset-bottom, 0px))); display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; }
.xfer-progress { position: fixed; left: 50%; bottom: 72px; transform: translateX(-50%); width: min(28rem, calc(100% - 32px)); z-index: 3; display: grid; gap: 10px; padding: 12px 14px; background: var(--surface-raised); border: 1px solid var(--edge-line); box-shadow: var(--depth-float); text-align: left; }
.xfer-track { height: 8px; border: 1px solid var(--edge-line-soft); background: rgba(15, 23, 42, 0.035); box-shadow: var(--depth-inset); overflow: hidden; }
.xfer-fill { height: 100%; background: var(--ink); width: 0; }
.hidden { display: none !important; }
.url { word-break: break-all; font-size: 0.85rem; color: var(--muted); max-width: 28rem; }
`

const RUNNER_JS = `
${getBuildGuestSrcdocJs()}
${getGuestSpeechHostJs()}
function createSessionStore(prefix) {
  var snap = {}
  function load() { try { snap = JSON.parse(sessionStorage.getItem(prefix) || '{}') || {} } catch (e) { snap = {} } }
  function save() { try { sessionStorage.setItem(prefix, JSON.stringify(snap)) } catch (e) {} }
  load()
  window.addEventListener('message', function (ev) {
    var d = ev.data
    if (!d || d.source !== 'sepzok-display-app') return
    if (d.type === 'ready') ev.source.postMessage({ source: 'sepzok-display-store', type: 'snapshot', snapshot: snap }, '*')
    else if (d.type === 'set') { snap[d.key] = d.value; save() }
    else if (d.type === 'remove') { delete snap[d.key]; save() }
    else if (d.type === 'clear') { snap = {}; save() }
  })
  return {
    replace: function (next) {
      snap = next && typeof next === 'object' ? Object.assign({}, next) : {}
      save()
    }
  }
}
`

export function renderDisplayLandingHtml(opts: { apiBase: string }): string {
  const boot = JSON.stringify({ apiBase: String(opts.apiBase || '').replace(/\/$/, '') })
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>投到大屏</title>
  ${displayFaviconLink()}
  <style>${STYLES}</style>
</head>
<body>
  <div class="app"><div class="stage">
    <h1>投到大屏</h1>
    <p class="lead" id="lead">输入手机上的核对码。</p>
    <input class="desk" id="desk" inputmode="numeric" autocomplete="one-time-code" maxlength="8" />
    <button class="btn" type="button" id="go">打开大屏</button>
  </div></div>
  <script>
  var BOOT = ${boot}
  function go(code) { location.replace((BOOT.apiBase || '') + '/v1/display/r/' + encodeURIComponent(code)) }
  async function main() {
    var input = document.getElementById('desk')
    var btn = document.getElementById('go')
    var lead = document.getElementById('lead')
    btn.addEventListener('click', async function () {
      var code = String(input.value || '').replace(/\\s/g, '')
      if (!code) { lead.textContent = '请输入核对码'; return }
      btn.disabled = true
      try {
        var res = await fetch((BOOT.apiBase || '') + '/v1/display/desk', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ deskCode: code })
        })
        var data = await res.json()
        if (!res.ok || !data.code || data.ownerToken || data.claimNonce) {
          throw new Error(data.message || '核对码不正确')
        }
        go(data.code)
      } catch (err) {
        lead.textContent = String(err.message || err)
        btn.disabled = false
      }
    })
  }
  main()
  </script>
</body>
</html>`
}

export function renderDisplayGuestHtml(opts: {
  apiBase: string
  code: string
  claimUrl: string
  cloudApiBase: string | null
}): string {
  const boot = JSON.stringify({
    apiBase: String(opts.apiBase || '').replace(/\/$/, ''),
    code: opts.code,
    claimUrl: opts.claimUrl || '',
    cloudApiBase: opts.cloudApiBase || null,
  })
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="light" />
  <title>投到大屏</title>
  ${displayFaviconLink()}
  <style>${STYLES}</style>
</head>
<body>
  <div class="app" id="app">
    <section class="stage" id="wait">
      <h1>投到大屏</h1>
      <p class="lead">用随造扫码。扫码只是申请，还要在这台电脑上核对四位数字并点允许。</p>
      <img class="qr" id="qr" alt="" />
      <p class="code" id="nonce"></p>
      <p class="url" id="claimUrl"></p>
    </section>
    <section class="stage hidden" id="idle">
      <h1>投到大屏</h1>
      <p class="lead">已经暂停等待。</p>
      <button class="btn" type="button" id="resumeWait">继续等待</button>
    </section>
    <section class="stage hidden" id="pending">
      <h1>有人要投屏</h1>
      <p class="lead">看自己手机上的四位数字，点对应那一行。</p>
      <div class="pending" id="pendingList"></div>
    </section>
    <section class="stage hidden" id="hold">
      <h1>等对方选出应用</h1>
      <p class="lead">已经允许。应用马上会出现在这台大屏上。</p>
    </section>
    <iframe class="frame hidden" id="frame" sandbox="${GUEST_IFRAME_SANDBOX}" title="投屏应用"></iframe>
    <div class="speech-bar" id="speechBar">
      <button class="btn ghost" type="button" id="speechToggle">设备内语音</button>
    </div>
    <div class="bar hidden" id="endBar">
      <button class="btn ghost" type="button" id="busyHint">投屏进行中</button>
      <button class="btn hidden" type="button" id="resumeCast">继续</button>
    </div>
    <div class="dock hidden" id="dock">
      <input class="hidden" id="pcFile" type="file" />
      <button class="btn ghost" type="button" id="sendFile">传给手机</button>
    </div>
    <div class="xfer-progress hidden" id="xferProgress" role="progressbar" aria-valuemin="0" aria-valuemax="100">
      <p class="lead" id="xferProgressLead"></p>
      <div class="xfer-track"><div class="xfer-fill" id="xferProgressFill"></div></div>
    </div>
  </div>
  <script>
  var BOOT = ${boot}
  ${RUNNER_JS}
  var displayStore = createSessionStore('pocket-display-store:' + BOOT.code)
  function $(id) { return document.getElementById(id) }
  function setXferProgress(ratio, label) {
    var box = $('xferProgress')
    if (!box) return
    var pct = Math.round(Math.max(0, Math.min(1, Number(ratio) || 0)) * 100)
    box.classList.remove('hidden')
    box.setAttribute('aria-valuenow', String(pct))
    var text = String(label || '正在接收 {percent}%').replace('{percent}', String(pct))
    box.setAttribute('aria-label', text)
    $('xferProgressLead').textContent = text
    $('xferProgressFill').style.width = pct + '%'
  }
  function hideXferProgress() {
    var box = $('xferProgress')
    if (box) box.classList.add('hidden')
  }
  function xferRatioFromState(xfer) {
    if (!xfer) return 0
    if (xfer.status === 'ready') return 1
    var total = Number(xfer.totalBytes) || 0
    var got = Number(xfer.receivedBytes) || 0
    return total > 0 ? Math.min(1, got / total) : 0
  }
  function headers(extra) {
    return Object.assign({ 'Content-Type': 'application/json' }, extra || {})
  }
  function api(path, opts) {
    var next = Object.assign({ credentials: 'same-origin' }, opts || {})
    return fetch((BOOT.apiBase || '') + path, next)
  }
  var castGen = 0
  var ticking = false
  var lastXfer = ''
  var lastCastBlob = ''
  var lastLivePkg = null
  var speechOn = false
  var speechBusy = false
  var speechGen = 0
  function setSpeechLabel(extra) {
    var btn = $('speechToggle')
    if (!btn) return
    if (extra) { btn.textContent = extra; return }
    if (speechBusy) btn.textContent = '正在准备语音'
    else if (speechOn) btn.textContent = '关闭设备内语音'
    else btn.textContent = '设备内语音'
  }
  function persistSpeech(on) {
    try {
      if (on) localStorage.setItem('sepzok-display-speech', '1')
      else localStorage.removeItem('sepzok-display-speech')
    } catch (e) {}
  }
  function applyLivePkg(pkg) {
    lastLivePkg = pkg
    var html = buildGuestSrcdoc(pkg, BOOT.cloudApiBase, { speech: speechOn })
    if (lastCastBlob) { try { URL.revokeObjectURL(lastCastBlob) } catch (e) {} }
    lastCastBlob = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }))
    var frame = $('frame')
    try { frame.removeAttribute('srcdoc') } catch (e) {}
    frame.src = lastCastBlob
    ;['wait','pending','hold','idle'].forEach(function (k) { $(k).classList.add('hidden') })
    frame.classList.remove('hidden')
    $('endBar').classList.remove('hidden')
    $('dock').classList.remove('hidden')
  }
  function turnSpeechOn() {
    if (speechBusy || speechOn) return
    if (!window.__sepzokDisplaySpeech || typeof window.__sepzokDisplaySpeech.prepare !== 'function') {
      setSpeechLabel('语音没准备好')
      return
    }
    var gen = ++speechGen
    speechBusy = true
    setSpeechLabel()
    window.__sepzokDisplaySpeech.prepare(function (ratio) {
      if (gen !== speechGen) return
      setSpeechLabel('正在准备语音 ' + Math.round((Number(ratio) || 0) * 100) + '%')
    }).then(function () {
      if (gen !== speechGen) return
      speechOn = true
      speechBusy = false
      persistSpeech(true)
      setSpeechLabel()
      if (lastLivePkg) applyLivePkg(lastLivePkg)
    }).catch(function (err) {
      if (gen !== speechGen) return
      speechBusy = false
      speechOn = false
      persistSpeech(false)
      var name = err && err.name ? String(err.name) : ''
      var msg = err && err.message ? String(err.message) : ''
      if (name === 'AbortError' || msg === '已取消') {
        setSpeechLabel()
        return
      }
      setSpeechLabel('语音没准备好')
      showPushError(err)
    })
  }
  function turnSpeechOff() {
    speechGen += 1
    speechOn = false
    speechBusy = false
    persistSpeech(false)
    if (window.__sepzokDisplaySpeech && window.__sepzokDisplaySpeech.teardown) {
      window.__sepzokDisplaySpeech.teardown()
    }
    setSpeechLabel()
    if (lastLivePkg) applyLivePkg(lastLivePkg)
  }
  function wipeCast() {
    castGen += 1
    lastXfer = ''
    lastLivePkg = null
    displayStore.replace({})
    try { sessionStorage.removeItem('pocket-display-store:' + BOOT.code) } catch (e) {}
    if (lastCastBlob) {
      try { URL.revokeObjectURL(lastCastBlob) } catch (e) {}
      lastCastBlob = ''
    }
    hideXferProgress()
    var frame = $('frame')
    if (!frame) return
    try { frame.srcdoc = '' } catch (e) {}
    try { frame.removeAttribute('srcdoc') } catch (e) {}
    try { frame.src = 'about:blank' } catch (e) {}
  }
  function show(id) {
    wipeCast()
    ;['wait','pending','hold','idle'].forEach(function (k) { $(k).classList.toggle('hidden', k !== id) })
    $('frame').classList.add('hidden')
    $('endBar').classList.add('hidden')
    $('dock').classList.add('hidden')
  }
  function revealHold() {
    var frame = $('frame')
    var src = frame.getAttribute('src') || ''
    var live = !frame.classList.contains('hidden') && ((src && src !== 'about:blank') || frame.getAttribute('srcdoc'))
    if (live) return
    ;['wait','pending','idle'].forEach(function (k) { $(k).classList.add('hidden') })
    $('hold').classList.remove('hidden')
  }
  async function loadState() {
    var res = await api('/v1/display/r/' + encodeURIComponent(BOOT.code) + '/state', { headers: headers() })
    if (!res.ok) throw new Error('投屏已经结束')
    return res.json()
  }
  async function approve(requestId) {
    await api('/v1/display/r/' + encodeURIComponent(BOOT.code) + '/approve', {
      method: 'POST', headers: headers(), body: JSON.stringify({ requestId: requestId })
    })
  }
  async function deny(requestId) {
    await api('/v1/display/r/' + encodeURIComponent(BOOT.code) + '/deny', {
      method: 'POST', headers: headers(), body: JSON.stringify({ requestId: requestId })
    })
  }
  function renderPending(list) {
    var box = $('pendingList')
    box.innerHTML = ''
    ;(list || []).forEach(function (row) {
      var card = document.createElement('div')
      card.className = 'card'
      var n = document.createElement('div')
      n.className = 'match'
      n.textContent = row.matchCode
      var actions = document.createElement('div')
      actions.className = 'row'
      if (row.requestId) {
        var ok = document.createElement('button')
        ok.className = 'btn'
        ok.type = 'button'
        ok.textContent = '允许'
        ok.addEventListener('click', function () {
          approve(row.requestId).catch(function (e) {
            $('wait').querySelector('.lead').textContent = String(e.message || e)
          })
        })
        var no = document.createElement('button')
        no.className = 'btn ghost'
        no.type = 'button'
        no.textContent = '拒绝'
        no.addEventListener('click', function () {
          deny(row.requestId).catch(function (e) {
            $('wait').querySelector('.lead').textContent = String(e.message || e)
          })
        })
        actions.appendChild(ok)
        actions.appendChild(no)
      } else {
        var p = document.createElement('p')
        p.className = 'lead'
        p.textContent = '请在打开大屏的这台电脑上点允许'
        actions.appendChild(p)
      }
      card.appendChild(n)
      card.appendChild(actions)
      box.appendChild(card)
    })
  }
  async function fetchPackageText(ticket) {
    var res = await api('/v1/display/r/' + encodeURIComponent(BOOT.code) + '/package?ticket=' + encodeURIComponent(ticket || ''), {
      headers: headers()
    })
    var data = await res.json()
    if (!res.ok) throw new Error(data.message || '拉包失败')
    if (typeof data.packageText === 'string' && data.packageText) return data.packageText
    var total = Number(data.total) || 0
    if (total < 1) throw new Error('还没有应用包')
    var parts = []
    for (var i = 0; i < total; i++) {
      var rowRes = await api('/v1/display/r/' + encodeURIComponent(BOOT.code) + '/package?ticket=' + encodeURIComponent(ticket || '') + '&index=' + i, {
        headers: headers()
      })
      var row = await rowRes.json()
      if (!rowRes.ok) throw new Error(row.message || '拉包失败')
      parts.push(String(row.data || ''))
      setXferProgress((i + 1) / total, '正在接收 {percent}%')
    }
    return parts.join('')
  }
  async function runPackage(ticket) {
    var gen = castGen
    setXferProgress(0, '正在接收 {percent}%')
    var packageText = await fetchPackageText(ticket)
    if (gen !== castGen) return
    var live = await loadState()
    if (gen !== castGen || live.status !== 'occupied' || !live.hasPackage || live.packageTicket !== ticket) return
    var pkg = JSON.parse(packageText)
    var storage = {}
    if (pkg.displayStorage && typeof pkg.displayStorage === 'object' && !Array.isArray(pkg.displayStorage)) {
      Object.keys(pkg.displayStorage).forEach(function (key) {
        if (typeof pkg.displayStorage[key] === 'string') storage[key] = pkg.displayStorage[key]
      })
    }
    displayStore.replace(storage)
    applyLivePkg(pkg)
    hideXferProgress()
  }
  function bytesToB64(bytes) {
    var out = []
    var step = 0x8000
    for (var i = 0; i < bytes.length; i += step) {
      out.push(String.fromCharCode.apply(null, bytes.subarray(i, i + step)))
    }
    return btoa(out.join(''))
  }
  function b64ToBytes(raw) {
    var bin = atob(String(raw || ''))
    var bytes = new Uint8Array(bin.length)
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    return bytes
  }
  async function fetchXferEntries(xfer) {
    var rows = []
    var total = Math.max(1, (xfer.files || []).length)
    for (var i = 0; i < (xfer.files || []).length; i++) {
      setXferProgress(i / total, '正在接收 {percent}%')
      var meta = xfer.files[i]
      var res = await api('/v1/display/r/' + encodeURIComponent(BOOT.code) + '/xfer/file?uploadId=' + encodeURIComponent(xfer.uploadId) + '&path=' + encodeURIComponent(meta.path) + '&ticket=' + encodeURIComponent(xfer.ticket || ''), { headers: headers() })
      var data = await res.json()
      if (!res.ok) throw new Error(data.message || '拉文件失败')
      rows.push({ path: meta.path, encoding: meta.encoding === 'base64' ? 'base64' : 'utf8', data: String(data.data || '') })
      setXferProgress((i + 1) / total, '正在接收 {percent}%')
    }
    return rows
  }
  function entriesToTextFiles(rows) {
    var files = {}
    rows.forEach(function (row) {
      if (row.path === '__sepzok/display-storage.json') return
      files[row.path] = row.encoding === 'base64' ? new TextDecoder().decode(b64ToBytes(row.data)) : row.data
    })
    return files
  }
  async function ackXfer(xfer) {
    await api('/v1/display/r/' + encodeURIComponent(BOOT.code) + '/xfer/ack', {
      method: 'POST', headers: headers(), body: JSON.stringify({ uploadId: xfer.uploadId })
    })
  }
  async function runCastXfer(xfer) {
    var gen = castGen
    var rows = await fetchXferEntries(xfer)
    if (gen !== castGen) return
    var files = entriesToTextFiles(rows)
    var storage = {}
    rows.forEach(function (row) {
      if (row.path !== '__sepzok/display-storage.json') return
      try {
        var parsed = JSON.parse(row.encoding === 'base64' ? new TextDecoder().decode(b64ToBytes(row.data)) : row.data)
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) storage = parsed
      } catch (e) {}
    })
    applyLivePkg({ app: { files: files, entry: files['index.html'] ? 'index.html' : Object.keys(files)[0] }, displayStorage: storage })
    await ackXfer(xfer)
    hideXferProgress()
  }
  async function takeFileXfer(xfer) {
    var rows = await fetchXferEntries(xfer)
    rows.forEach(function (row) {
      var payload = row.encoding === 'base64' ? b64ToBytes(row.data) : row.data
      var a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([payload], { type: 'application/octet-stream' }))
      a.download = row.path.split('/').pop() || xfer.name || 'file'
      a.click()
    })
    await ackXfer(xfer)
    hideXferProgress()
  }
  async function handleXfer(xfer) {
    if (!xfer || xfer.status !== 'ready' || xfer.direction !== 'to-pc') return
    var key = xfer.uploadId + ':' + xfer.kind
    if (key === lastXfer) return
    lastXfer = key
    try {
      if (xfer.kind === 'cast') await runCastXfer(xfer)
      else if (xfer.kind === 'file') await takeFileXfer(xfer)
    } catch (e) {
      lastXfer = ''
      hideXferProgress()
      showPushError(e)
    }
  }
  async function pushXfer(kind, name, files, appId, extra) {
    extra = extra || {}
    var encodings = extra.encodings || {}
    var sizes = extra.sizes || {}
    var metas = Object.keys(files).map(function (path) {
      var encoding = encodings[path] === 'base64' ? 'base64' : 'utf8'
      var bytes = sizes[path] != null ? sizes[path] : (encoding === 'base64' ? Math.floor(files[path].length * 3 / 4) : new TextEncoder().encode(files[path]).length)
      return { path: path, bytes: bytes, encoding: encoding }
    })
    var begin = await api('/v1/display/r/' + encodeURIComponent(BOOT.code) + '/xfer/begin', {
      method: 'POST', headers: headers(), body: JSON.stringify({
        kind: kind, direction: 'to-phone', name: name, appId: appId || '', files: metas
      })
    })
    var data = await begin.json()
    if (!begin.ok) throw new Error(data.message || '传输出不去')
    var uploadId = data.uploadId
    var chunk = 16000
    var paths = Object.keys(files)
    var jobs = 0
    for (var c = 0; c < paths.length; c++) jobs += Math.max(1, Math.ceil(files[paths[c]].length / chunk))
    var sent = 0
    setXferProgress(0, '正在发给手机 {percent}%')
    for (var i = 0; i < paths.length; i++) {
      var path = paths[i]
      var text = files[path]
      var total = Math.max(1, Math.ceil(text.length / chunk))
      for (var index = 0; index < total; index++) {
        await api('/v1/display/r/' + encodeURIComponent(BOOT.code) + '/xfer/chunk', {
          method: 'POST', headers: headers(), body: JSON.stringify({
            uploadId: uploadId, path: path, index: index, total: total,
            data: text.slice(index * chunk, (index + 1) * chunk)
          })
        })
        sent += 1
        setXferProgress(sent / Math.max(1, jobs), '正在发给手机 {percent}%')
      }
    }
    var done = await api('/v1/display/r/' + encodeURIComponent(BOOT.code) + '/xfer/commit', {
      method: 'POST', headers: headers(), body: JSON.stringify({ uploadId: uploadId })
    })
    if (!done.ok) throw new Error('传输没完成')
    hideXferProgress()
  }
  function showPushError(e) {
    var msg = String(e.message || e)
    var hint = $('busyHint')
    if (hint) hint.textContent = msg
    var hold = $('hold').querySelector('.lead')
    if (hold) hold.textContent = msg
  }
  $('speechToggle').addEventListener('click', function () {
    if (speechOn || speechBusy) turnSpeechOff()
    else turnSpeechOn()
  })
  try {
    if (localStorage.getItem('sepzok-display-speech') === '1') turnSpeechOn()
  } catch (e) {}
  $('sendFile').addEventListener('click', function () { $('pcFile').click() })
  $('pcFile').addEventListener('change', function () {
    var file = $('pcFile').files && $('pcFile').files[0]
    if (!file) return
    file.arrayBuffer().then(function (buf) {
      var bytes = new Uint8Array(buf)
      var files = {}
      files[file.name] = bytesToB64(bytes)
      var encodings = {}
      encodings[file.name] = 'base64'
      var sizes = {}
      sizes[file.name] = bytes.length
      return pushXfer('file', file.name, files, '', { encodings: encodings, sizes: sizes })
    }).catch(function (e) { hideXferProgress(); showPushError(e) })
  })
  var lastTicket = ''
  var DISPLAY_GUEST_POLL_MS = ${DISPLAY_GUEST_POLL_MS}
  var DISPLAY_GUEST_WAIT_IDLE_MS = ${DISPLAY_GUEST_WAIT_IDLE_MS}
  var DISPLAY_GUEST_PENDING_IDLE_MS = ${DISPLAY_GUEST_PENDING_IDLE_MS}
  var DISPLAY_GUEST_OCCUPIED_POLL_MS = ${DISPLAY_GUEST_OCCUPIED_POLL_MS}
  var DISPLAY_GUEST_OCCUPIED_IDLE_MS = ${DISPLAY_GUEST_OCCUPIED_IDLE_MS}
  ${displayGuestPollPlan.toString()}
  ${displayGuestOccupiedStateKey.toString()}
  var lastStatus = ''
  var unchangedKey = ''
  var unchangedSince = 0
  var pollInterval = DISPLAY_GUEST_POLL_MS
  var pollTimer = 0
  var holdIdle = false
  function stopPoll() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = 0 }
  }
  function hideOccupiedContinue() {
    var button = $('resumeCast')
    if (button) button.classList.add('hidden')
  }
  function showOccupiedContinue() {
    hideOccupiedContinue()
    $('resumeCast').classList.remove('hidden')
    $('endBar').classList.remove('hidden')
  }
  function pauseWait() {
    holdIdle = true
    stopPoll()
    hideOccupiedContinue()
    show('idle')
  }
  function armInterval(ms) {
    if (pollTimer && pollInterval === ms) return
    pollInterval = ms
    if (pollTimer) clearInterval(pollTimer)
    pollTimer = setInterval(tick, pollInterval)
  }
  function startPoll() {
    holdIdle = false
    hideOccupiedContinue()
    unchangedKey = ''
    unchangedSince = 0
    lastStatus = ''
    stopPoll()
    pollInterval = DISPLAY_GUEST_POLL_MS
    pollTimer = setInterval(tick, pollInterval)
    tick()
  }
  function noteState(key) {
    if (key !== unchangedKey) {
      unchangedKey = key
      unchangedSince = Date.now()
    }
    if (!unchangedSince) unchangedSince = Date.now()
  }
  function applyPlan(plan) {
    if (plan.pause) {
      pollInterval = plan.intervalMs
      hideOccupiedContinue()
      stopPoll()
      return
    }
    if (plan.stop) {
      pollInterval = plan.intervalMs
      holdIdle = true
      stopPoll()
      if (lastStatus === 'occupied') showOccupiedContinue()
      else pauseWait()
      return
    }
    holdIdle = false
    hideOccupiedContinue()
    armInterval(plan.intervalMs)
  }
  function occupiedStateKey(st) {
    var xfer = st.xfer || {}
    return displayGuestOccupiedStateKey(st)
      + '|' + String(xfer.status || '')
      + '|' + String(xfer.direction || '')
      + '|' + String(xfer.uploadId || '')
      + '|' + String(Number(xfer.receivedBytes) || 0)
  }
  $('qr').addEventListener('error', function () { $('qr').classList.add('hidden') })
  $('resumeWait').addEventListener('click', function () { startPoll() })
  $('resumeCast').addEventListener('click', function () { startPoll() })
  async function tick() {
    if (ticking) return
    if (document.hidden && lastStatus === 'occupied' && !holdIdle) {
      stopPoll()
      return
    }
    ticking = true
    try {
      var st = await loadState()
      lastStatus = st.status || ''
      if (st.claimNonce) {
        $('nonce').textContent = st.claimNonce
        $('qr').classList.remove('hidden')
        $('qr').src = (BOOT.apiBase || '') + '/v1/display/r/' + encodeURIComponent(BOOT.code) + '/qr.svg'
      }
      $('claimUrl').textContent = BOOT.claimUrl
      var stateKey = st.status === 'occupied'
        ? occupiedStateKey(st)
        : String(st.status || '')
      noteState(stateKey)
      var plan = displayGuestPollPlan({
        status: st.status,
        pageHidden: document.hidden === true,
        unchangedMs: Date.now() - unchangedSince
      })
      if (st.status === 'waiting') {
        lastTicket = ''
        if (plan.stop) { pauseWait(); return }
        show('wait')
      } else if (st.status === 'pending') {
        lastTicket = ''
        if (plan.stop) { pauseWait(); return }
        show('pending')
        renderPending(st.pending)
      } else if (st.status === 'occupied') {
        $('dock').classList.remove('hidden')
        $('endBar').classList.remove('hidden')
        if (st.xfer && st.xfer.status === 'uploading' && st.xfer.direction === 'to-pc') {
          revealHold()
          setXferProgress(xferRatioFromState(st.xfer), '正在接收 {percent}%')
        } else if (st.xfer && st.xfer.status === 'ready' && st.xfer.direction === 'to-pc') {
          await handleXfer(st.xfer)
        } else if (st.packageProgress && !st.hasPackage) {
          revealHold()
          setXferProgress(Number(st.packageProgress.ratio) || 0, '正在接收 {percent}%')
        } else if (st.hasPackage && st.packageTicket && st.packageTicket !== lastTicket) {
          lastTicket = st.packageTicket
          await runPackage(st.packageTicket)
        } else if (!st.hasPackage && !st.xfer) {
          lastTicket = ''
          hideXferProgress()
          if (!$('frame').getAttribute('src') || $('frame').classList.contains('hidden')) show('hold')
        }
      }
      applyPlan(plan)
    } catch (err) {
      lastTicket = ''
      lastStatus = 'waiting'
      noteState('waiting')
      var errorPlan = displayGuestPollPlan({
        status: 'waiting',
        pageHidden: false,
        unchangedMs: Date.now() - unchangedSince
      })
      if (errorPlan.stop) { pauseWait(); return }
      show('wait')
      $('wait').querySelector('.lead').textContent = String(err.message || err)
      applyPlan(errorPlan)
    } finally {
      ticking = false
    }
  }
  startPoll()
  document.addEventListener('visibilitychange', function () {
    if (holdIdle) return
    if (document.hidden) {
      if (lastStatus === 'occupied') stopPoll()
      return
    }
    if (!pollTimer) {
      pollTimer = setInterval(tick, pollInterval)
      tick()
    }
  })
  window.addEventListener('pagehide', function () { stopPoll(); wipeCast() })
  </script>
</body>
</html>`
}

export function renderDisplayClaimHtml(opts: {
  code: string
  occupied: boolean
}): string {
  const occupied = Boolean(opts.occupied)
  const code = escapeHtml(opts.code)
  const title = occupied ? '已经有人在用' : '用随造打开'
  const lead = occupied
    ? '这块大屏已经有人在投。等对方结束后再扫新码。'
    : '打开随造扫这个码。扫码只是申请，还要电脑点允许。'
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  ${displayFaviconLink()}
  <style>${STYLES}</style>
</head>
<body>
  <div class="app">
    <div class="stage">
      <h1>${title}</h1>
      <p class="lead">${lead}</p>
      <p class="code">${code}</p>
    </div>
  </div>
</body>
</html>`
}

export function lanGuestPages(): {
  landingHtml: string
  guestHtml: string
  claimHtml: string
} {
  return {
    landingHtml: renderDisplayLandingHtml({ apiBase: '' }),
    guestHtml: renderDisplayGuestHtml({
      apiBase: '',
      code: '__CODE__',
      claimUrl: '__CLAIM_URL__',
      cloudApiBase: null,
    }),
    claimHtml: renderDisplayClaimHtml({ code: '__CODE__', occupied: false }),
  }
}
