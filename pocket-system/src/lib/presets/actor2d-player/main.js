;(function () {
  var canvas = document.getElementById('stage')
  var statusEl = document.getElementById('status')
  var errorEl = document.getElementById('error')
  var hitEl = document.getElementById('hit')
  var motionLabel = document.getElementById('motionLabel')
  var btnMotion = document.getElementById('btnMotion')
  var btnSample = document.getElementById('btnSample')
  var btnOpen = document.getElementById('btnOpen')
  var fileP2a = document.getElementById('fileP2a')
  var titleEl = document.querySelector('.title')
  var actor = null
  var motionIdx = 0
  var motionNames = []
  var hitTimer = 0
  var sampleMode = 'anime'
  var showingImported = false

  function motionLabelText(name) {
    if (!actor || !name) return name || ''
    var list = actor.listMotions()
    var i
    for (i = 0; i < list.length; i++) {
      if (list[i] === name) {
        var def = actor.getMotionDef && actor.getMotionDef(name)
        if (def && def.label) return def.label
        return name
      }
    }
    return name
  }

  function fail(msg) {
    if (errorEl) {
      errorEl.hidden = false
      errorEl.textContent = msg
    }
    if (!actor && statusEl) statusEl.textContent = '无法启动'
  }

  function clearError() {
    if (errorEl) {
      errorEl.hidden = true
      errorEl.textContent = ''
    }
  }

  function setStatus(text) {
    if (statusEl) statusEl.textContent = text
  }

  function setTitle(name) {
    if (titleEl) titleEl.textContent = name || '2D 角色播放器'
  }

  function userLoadError(err) {
    var raw = err && err.message ? err.message : String(err)
    if (raw === '不是角色文件') return raw
    return '角色文件打开失败'
  }

  function parseP2aText(text) {
    var data
    try {
      data = JSON.parse(text)
    } catch (e) {
      throw new Error('不是角色文件')
    }
    if (!data || !data.manifest || data.manifest.format !== 'sepzap-2d-actor') {
      throw new Error('不是角色文件')
    }
    return data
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
    var motions = actor.listMotions()
    var defLoop = actor.firstLoopingMotion ? actor.firstLoopingMotion() : motions[0]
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

  btnMotion.addEventListener('click', function () {
    if (!motionNames.length) return
    motionIdx = (motionIdx + 1) % motionNames.length
    playCurrent()
  })

  function sampleLabel() {
    return sampleMode === 'anime' ? '动漫少女' : '几何样例'
  }

  function currentModelId() {
    return sampleMode === 'anime' ? 'demo.anime.breath' : 'demo.hero'
  }

  function syncToolbar() {
    if (btnSample) btnSample.textContent = sampleLabel()
  }

  function titleForModel(model) {
    if (model && typeof model === 'object' && model.manifest && model.manifest.name) {
      return model.manifest.name
    }
    return '2D 角色播放器'
  }

  function mountActor(model) {
    clearError()
    if (actor) {
      actor.destroy()
      actor = null
    }
    actor = PocketActor2D.create({
      canvas: canvas,
      model: model,
    })
    return actor.ready.then(function () {
      motionNames = actor.listMotions()
      syncToolbar()
      setTitle(titleForModel(model))
      setStatus('拖一拖会看过来 · 点一下有反应')
      playDefaultLoop()
    })
  }

  function loadModel(model) {
    return mountActor(model)
      .then(function () {
        showingImported = typeof model === 'object'
      })
      .catch(function (e) {
        var msg = userLoadError(e)
        showingImported = false
        return mountActor(currentModelId()).then(
          function () {
            fail(msg)
          },
          function () {
            fail(msg)
          },
        )
      })
  }

  if (btnOpen && fileP2a) {
    btnOpen.addEventListener('click', function () {
      fileP2a.click()
    })
    fileP2a.addEventListener('change', function (ev) {
      var file = ev.target.files && ev.target.files[0]
      ev.target.value = ''
      if (!file) return
      file
        .text()
        .then(function (text) {
          return loadModel(parseP2aText(text))
        })
        .catch(function (e) {
          fail(userLoadError(e))
        })
    })
  }

  if (btnSample) {
    btnSample.addEventListener('click', function () {
      if (!showingImported) {
        sampleMode = sampleMode === 'anime' ? 'hero' : 'anime'
      }
      loadModel(currentModelId())
    })
  }

  mountActor(currentModelId())
    .then(function () {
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
