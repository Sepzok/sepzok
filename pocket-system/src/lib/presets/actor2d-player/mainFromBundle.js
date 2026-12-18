;(function () {
  var canvas = document.getElementById('stage')
  var statusEl = document.getElementById('status')
  var errorEl = document.getElementById('error')
  var hitEl = document.getElementById('hit')
  var motionLabel = document.getElementById('motionLabel')
  var btnMotion = document.getElementById('btnMotion')
  var actor = null
  var motionIdx = 0
  var motionNames = []
  var hitTimer = 0

  function motionLabelText(name) {
    if (!actor || !name) return name || ''
    var def = actor.getMotionDef && actor.getMotionDef(name)
    if (def && def.label) return def.label
    return name
  }

  function fail(msg) {
    if (errorEl) {
      errorEl.hidden = false
      errorEl.textContent = msg
    }
    if (statusEl) statusEl.textContent = '无法启动'
  }

  function setStatus(text) {
    if (statusEl) statusEl.textContent = text
  }

  function showHit(id) {
    if (!hitEl) return
    hitEl.hidden = false
    hitEl.textContent = '点到了'
    if (hitTimer) clearTimeout(hitTimer)
    hitTimer = setTimeout(function () {
      hitEl.hidden = true
    }, 1200)
  }

  if (typeof THREE === 'undefined') {
    fail('还缺运行组件')
    return
  }
  if (typeof PocketActor2D === 'undefined') {
    fail('还缺运行组件')
    return
  }

  function clientToLook(clientX, clientY) {
    var rect = canvas.getBoundingClientRect()
    var nx = ((clientX - rect.left) / rect.width - 0.5) * 2
    var ny = -((clientY - rect.top) / rect.height - 0.5) * 2
    return { x: nx * 30, y: ny * 22 }
  }

  function bindPointer() {
    canvas.addEventListener('pointermove', function (ev) {
      if (!actor) return
      var look = clientToLook(ev.clientX, ev.clientY)
      actor.lookAt(look.x, look.y)
    })
    canvas.addEventListener('pointerdown', function (ev) {
      if (!actor) return
      var id = actor.hitTest(ev.clientX, ev.clientY)
      if (id) showHit(id)
      var tapName = actor.tapMotionName && actor.tapMotionName()
      if (tapName) {
        actor.playMotion(tapName, {
          onDone: function () {
            playDefaultLoop()
          },
        })
      }
    })
  }

  function playDefaultLoop() {
    if (!actor) return
    var name = actor.firstLoopingMotion ? actor.firstLoopingMotion() : motionNames[0]
    if (!name) return
    motionIdx = Math.max(0, motionNames.indexOf(name))
    if (motionLabel) motionLabel.textContent = motionLabelText(name)
    actor.playMotion(name)
  }

  function playCurrent() {
    var name = motionNames[motionIdx]
    if (!name || !actor) return
    if (motionLabel) motionLabel.textContent = motionLabelText(name)
    var defLoop = actor.firstLoopingMotion ? actor.firstLoopingMotion() : motionNames[0]
    actor.playMotion(name, {
      onDone: function () {
        if (name !== defLoop && defLoop) {
          motionIdx = Math.max(0, motionNames.indexOf(defLoop))
          if (motionLabel) motionLabel.textContent = motionLabelText(defLoop)
          actor.playMotion(defLoop)
        }
      },
    })
  }

  if (btnMotion) {
    btnMotion.addEventListener('click', function () {
      if (!motionNames.length) return
      motionIdx = (motionIdx + 1) % motionNames.length
      playCurrent()
    })
  }

  fetch('./assets/actor.bundle.json')
    .then(function (res) {
      if (!res.ok) throw new Error('还缺角色文件')
      return res.json()
    })
    .then(function (bundle) {
      actor = PocketActor2D.create({ canvas: canvas, model: bundle })
      return actor.ready
    })
    .then(function () {
      motionNames = actor.listMotions()
      setStatus('拖一拖会看过来 · 点一下有反应')
      playDefaultLoop()
      bindPointer()
      window.addEventListener('resize', function () {
        if (actor) actor.resize()
      })
    })
    .catch(function (e) {
      fail(e && e.message ? e.message : String(e))
    })

  window.addEventListener('pagehide', function () {
    if (actor) actor.destroy()
  })
})()
