/**
 * 实时开镜 — builtin demo: sepzok.camera
 * 本机有相机用本机；否则宿主可走「我的设备」同意后拉帧。
 * storage: sepzap-demo-camera-preview-（本演示不写画面）
 */
var PREFIX = 'sepzap-demo-camera-preview-'
var facing = 'user'
var live = false
var unsub = null

function byId(id) {
  return document.getElementById(id)
}

var toastTimer = null
function toast(msg) {
  var el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  if (toastTimer) clearTimeout(toastTimer)
  if (msg) {
    toastTimer = setTimeout(function () {
      el.hidden = true
    }, 2800)
  }
}

function showBanner(msg) {
  var el = byId('api-banner')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
}

function hasSepzokCamera() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.camera &&
    typeof sepzok.camera.start === 'function' &&
    typeof sepzok.camera.subscribe === 'function' &&
    typeof sepzok.camera.stop === 'function'
  )
}

function setPill(kind, text) {
  var el = byId('cap-pill')
  if (!el) return
  el.classList.remove('is-on', 'is-off')
  if (kind === 'on') el.classList.add('is-on')
  if (kind === 'off') el.classList.add('is-off')
  el.textContent = text
}

function setMeta(text) {
  var el = byId('meta')
  if (el) el.textContent = text
}

function setLiveUi(on) {
  live = on
  var well = byId('well')
  var start = byId('btn-start')
  var stop = byId('btn-stop')
  if (well) well.classList.toggle('is-live', on)
  if (start) start.disabled = on
  if (stop) stop.disabled = !on
}

function syncFacingButtons() {
  ;['btn-facing-user', 'btn-facing-env'].forEach(function (id) {
    var btn = byId(id)
    if (!btn) return
    btn.classList.toggle('is-on', btn.getAttribute('data-facing') === facing)
  })
}

async function stopPreview() {
  if (typeof unsub === 'function') {
    try {
      unsub()
    } catch (e) {
      /* ignore */
    }
  }
  unsub = null
  if (hasSepzokCamera()) {
    try {
      await sepzok.camera.stop()
    } catch (e) {
      /* ignore */
    }
  }
  setLiveUi(false)
  setMeta('已结束预览')
  setPill('on', '已就绪')
}

async function startPreview() {
  if (!hasSepzokCamera()) {
    showBanner('当前没有实时开镜能力。请用安装版，或先连上已允许分享相机的我的设备。')
    setPill('off', '不可用')
    return
  }
  showBanner('')
  setPill('off', '开镜中')
  setMeta('正在开镜…')
  try {
    var started = await sepzok.camera.start({
      facing: facing,
      maxEdge: 720,
    })
    if (!started || started.ok === false) {
      var reason = (started && started.reason) || '无法开镜'
      setPill('off', '失败')
      setMeta(reason)
      toast(reason)
      return
    }
    var canvas = byId('preview')
    var ctx = canvas && canvas.getContext('2d')
    if (!ctx) {
      await stopPreview()
      toast('无法绘制预览')
      return
    }
    unsub = sepzok.camera.subscribe(function (frame) {
      var bitmap = frame && frame.bitmap
      if (!bitmap) return
      try {
        canvas.width = bitmap.width
        canvas.height = bitmap.height
        ctx.drawImage(bitmap, 0, 0)
      } finally {
        if (typeof bitmap.close === 'function') bitmap.close()
      }
    })
    setLiveUi(true)
    setPill('on', '预览中')
    setMeta(facing === 'environment' ? '后置画面' : '前置画面')
  } catch (err) {
    var msg = err instanceof Error ? err.message : String(err)
    setPill('off', '失败')
    setMeta(msg)
    toast(msg)
    await stopPreview()
  }
}

function boot() {
  syncFacingButtons()
  if (!hasSepzokCamera()) {
    setPill('off', '不可用')
    showBanner('当前没有实时开镜能力。请用安装版，或先连上已允许分享相机的我的设备。')
    setMeta('桥未注入')
  } else {
    setPill('on', '已就绪')
    setMeta('点「开始预览」')
  }
  byId('btn-start').addEventListener('click', function () {
    void startPreview()
  })
  byId('btn-stop').addEventListener('click', function () {
    void stopPreview()
  })
  ;['btn-facing-user', 'btn-facing-env'].forEach(function (id) {
    byId(id).addEventListener('click', function () {
      if (live) {
        toast('请先结束预览再切换镜头')
        return
      }
      facing = byId(id).getAttribute('data-facing') || 'user'
      syncFacingButtons()
    })
  })
  window.addEventListener('pagehide', function () {
    void stopPreview()
  })
}

boot()
