/**
 * 相册与拍照 — commercial demo: sepzok.media.pick
 * storage: sepzap-demo-media-pick-
 */
var PREFIX = 'sepzap-demo-media-pick-'
var KEYS = { log: PREFIX + 'log' }
var PICK_INPUT_FOCUS_CANCEL_MS = 1500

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

function hasSepzokMedia() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.media &&
    typeof sepzok.media.pick === 'function'
  )
}

function setSheet(open) {
  var el = byId('pick-sheet')
  if (el) el.hidden = !open
}

function formatBytes(n) {
  if (!n) return '—'
  if (n < 1024) return n + ' B'
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB'
  return (n / (1024 * 1024)).toFixed(2) + ' MB'
}

function estimateDataUrlBytes(dataUrl) {
  var i = String(dataUrl || '').indexOf('base64,')
  if (i < 0) return String(dataUrl || '').length
  var b64 = dataUrl.slice(i + 7).replace(/\s/g, '')
  return Math.floor((b64.length * 3) / 4)
}

function renderLog(list) {
  var ul = byId('log')
  var empty = byId('log-empty')
  ul.textContent = ''
  if (!list || !list.length) {
    ul.hidden = true
    empty.hidden = false
    return
  }
  ul.hidden = false
  empty.hidden = true
  list.slice().reverse().forEach(function (item) {
    var li = document.createElement('li')
    li.className = 'log-item'
    var s = document.createElement('strong')
    s.textContent = item.title
    var sp = document.createElement('span')
    sp.textContent = item.detail || ''
    li.appendChild(s)
    li.appendChild(sp)
    ul.appendChild(li)
  })
}

function showImages(images, source) {
  var first = images && images[0]
  var preview = byId('preview')
  var empty = byId('well-empty')
  var meta = byId('meta')
  if (!first || !first.dataUrl) {
    preview.hidden = true
    preview.removeAttribute('src')
    empty.hidden = false
    meta.textContent = '未选图'
    return
  }
  preview.src = first.dataUrl
  preview.hidden = false
  empty.hidden = true
  var bytes = estimateDataUrlBytes(first.dataUrl)
  meta.textContent =
    (source === 'camera' ? '拍照' : '相册') +
    ' · ' +
    images.length +
    ' 张 · ' +
    formatBytes(bytes) +
    (first.mime ? ' · ' + first.mime : '')
}

async function pickFallback(source, maxCount) {
  var inputEl = byId('pick-file')
  if (source === 'camera') {
    if (typeof window.requestHostPermission === 'function') {
      var cam = await window.requestHostPermission('camera')
      if (cam === 'denied') throw new Error('需允许使用相机')
    }
    inputEl.setAttribute('capture', 'environment')
    inputEl.removeAttribute('multiple')
  } else {
    inputEl.removeAttribute('capture')
    if (maxCount > 1) inputEl.setAttribute('multiple', '')
    else inputEl.removeAttribute('multiple')
  }
  inputEl.value = ''
  inputEl.setAttribute('accept', 'image/*')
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
  var limited = files.slice(0, maxCount)
  var images = []
  for (var i = 0; i < limited.length; i++) {
    var file = limited[i]
    var dataUrl = await new Promise(function (resolve, reject) {
      var reader = new FileReader()
      reader.onload = function () {
        if (typeof reader.result === 'string') resolve(reader.result)
        else reject(new Error('读取图片失败'))
      }
      reader.onerror = function () {
        reject(new Error('读取图片失败'))
      }
      reader.readAsDataURL(file)
    })
    images.push({
      dataUrl: dataUrl,
      mime: file.type || 'image/jpeg',
      name: file.name,
    })
  }
  return images
}

async function pickImages(source, maxCount) {
  toast('打开' + (source === 'camera' ? '相机' : '相册') + '…', 'busy')
  var images
  if (hasSepzokMedia()) {
    var result = await sepzok.media.pick({
      source: source,
      maxCount: maxCount,
      purpose: 'display',
    })
    images = (result && result.images) || []
  } else {
    images = await pickFallback(source, maxCount)
  }
  if (!images.length) {
    toast('没有选择图片', '')
    return
  }
  showImages(images, source)
  log.unshift({
    title: source === 'camera' ? '拍照' : maxCount > 1 ? '多选相册' : '相册',
    detail: images.length + ' 张 · ' + formatBytes(estimateDataUrlBytes(images[0].dataUrl)),
  })
  log = log.slice(0, 12)
  saveJSON(KEYS.log, log.map(function (item) {
    return { title: item.title, detail: item.detail }
  }))
  renderLog(log)
  toast('已选 ' + images.length + ' 张', 'ok')
}

var log = loadJSON(KEYS.log, [])
if (!Array.isArray(log)) log = []
renderLog(log)

var pill = byId('cap-pill')
if (!hasSepzokMedia()) {
  showBanner('当前环境无 sepzok.media。桌面预览会打开系统文件选择；安装版走相册与拍照插件。')
  pill.textContent = '预览选图'
  pill.classList.add('is-err')
} else {
  pill.textContent = '插件就绪'
  pill.classList.add('is-ok')
  if (sepzok.media.getCapabilities) {
    sepzok.media.getCapabilities().then(function (caps) {
      if (!caps) return
      pill.textContent = caps.camera && caps.album ? '相机+相册' : '选图就绪'
    }).catch(function () {})
  }
}

byId('btn-add').addEventListener('click', function () {
  setSheet(true)
})
byId('btn-album').addEventListener('click', function () {
  pickImages('album', 1).catch(function (err) {
    toast(err.message || String(err), 'error')
  })
})
byId('btn-multi').addEventListener('click', function () {
  pickImages('album', 9).catch(function (err) {
    toast(err.message || String(err), 'error')
  })
})
byId('btn-sheet-camera').addEventListener('click', function () {
  setSheet(false)
  pickImages('camera', 1).catch(function (err) {
    toast(err.message || String(err), 'error')
  })
})
byId('btn-sheet-album').addEventListener('click', function () {
  setSheet(false)
  pickImages('album', 1).catch(function (err) {
    toast(err.message || String(err), 'error')
  })
})
byId('btn-sheet-cancel').addEventListener('click', function () {
  setSheet(false)
})
byId('pick-sheet').addEventListener('click', function (e) {
  if (e.target === byId('pick-sheet')) setSheet(false)
})
