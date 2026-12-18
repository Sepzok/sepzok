/**
 * 常亮和震动 — sepzok.device.keepAwake / vibrate
 * storage: sepzap-demo-device-wake-
 */
var PREFIX = 'sepzap-demo-device-wake-'
var KEYS = { last: PREFIX + 'last' }

function byId(id) { return document.getElementById(id) }
function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch (e) { return false }
}
var toastTimer = null
function toast(msg, kind) {
  var el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  el.classList.remove('is-ok', 'is-err', 'is-busy')
  if (kind === 'ok') el.classList.add('is-ok')
  else if (kind === 'error') el.classList.add('is-err')
  else if (kind === 'busy') el.classList.add('is-busy')
  if (toastTimer) clearTimeout(toastTimer)
  if (msg) toastTimer = setTimeout(function () { el.hidden = true }, 2800)
}
function showBanner(msg) {
  var el = byId('api-banner')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
}
function hasDevice() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.device &&
    typeof sepzok.device.getCapabilities === 'function'
  )
}

var pill = byId('cap-pill')
var awake = false

if (!hasDevice()) {
  showBanner('网页上看不到常亮和震动，用安装版打开。')
  pill.textContent = '未就绪'
  pill.classList.add('is-err')
} else {
  sepzok.device.getCapabilities().then(function (caps) {
    if (!caps || (!caps.wakeLock && !caps.vibrate)) {
      showBanner('网页上看不到常亮和震动，用安装版打开。')
      pill.textContent = '网页不可用'
      pill.classList.add('is-err')
      return
    }
    showBanner('')
    pill.textContent = '可试'
    pill.classList.add('is-ok')
  }).catch(function () {
    showBanner('网页上看不到常亮和震动，用安装版打开。')
    pill.textContent = '未就绪'
    pill.classList.add('is-err')
  })
}

function writeOut(text) {
  byId('out').textContent = text
  saveJSON(KEYS.last, { text: text, at: Date.now() })
}

byId('btn-start').addEventListener('click', function () {
  if (!hasDevice()) {
    writeOut('网页上看不到常亮和震动，用安装版打开。')
    toast('当前不可用', 'error')
    return
  }
  sepzok.device.getCapabilities().then(function (caps) {
    var jobs = []
    if (caps && caps.vibrate) jobs.push(sepzok.device.vibrate(12))
    if (caps && caps.wakeLock) jobs.push(sepzok.device.keepAwake())
    if (!jobs.length) {
      writeOut('网页上看不到常亮和震动，用安装版打开。')
      toast('当前不可用', 'error')
      return
    }
    return Promise.all(jobs).then(function () {
      awake = Boolean(caps.wakeLock)
      writeOut(awake ? '这一局已开始，屏幕会保持亮着。' : '已震一下。这台设备不能常亮。')
      toast(awake ? '已开始' : '已震一下', 'ok')
    })
  }).catch(function (err) {
    writeOut((err && err.message) || '这一局开启失败')
    toast('开启失败', 'error')
  })
})

byId('btn-hit').addEventListener('click', function () {
  if (!hasDevice()) {
    toast('当前无法震动', 'error')
    return
  }
  sepzok.device.vibrate([10, 30, 18]).then(function (result) {
    if (result && result.ok === false) {
      writeOut('网页上看不到震动，用安装版打开。')
      toast('无法震动', 'error')
      return
    }
    writeOut('撞了一下。')
    toast('已震动', 'ok')
  }).catch(function (err) {
    toast((err && err.message) || '震动失败', 'error')
  })
})

byId('btn-end').addEventListener('click', function () {
  if (!hasDevice() || typeof sepzok.device.releaseAwake !== 'function') {
    toast('当前无法关闭常亮', 'error')
    return
  }
  sepzok.device.releaseAwake().then(function () {
    awake = false
    writeOut('这一局结束，屏幕可以熄了。')
    toast('已结束', 'ok')
  }).catch(function (err) {
    toast((err && err.message) || '停止失败', 'error')
  })
})
