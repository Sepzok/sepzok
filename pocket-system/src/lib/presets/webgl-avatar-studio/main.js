;(function () {
  var STORAGE = 'sepzok-webgl-avatar-studio-v1'
  var FACE_LABELS = {
    eyeScale: '眼大小',
    eyeGap: '眼距',
    eyeY: '眼高低',
    brow: '眉',
    nose: '鼻',
    mouth: '嘴',
    jaw: '下颌',
    ear: '耳',
  }
  var SKINS = [
    { id: 'fair', hex: 0xf0d0b8, label: '浅' },
    { id: 'warm', hex: 0xe8c4a8, label: '暖' },
    { id: 'tan', hex: 0xc4926a, label: '棕' },
    { id: 'deep', hex: 0x6a4030, label: '深' },
  ]
  var ENVS = [
    { id: 'noon', label: '正午', sky: 'noon', ground: 'ground.grass', fogNear: 12, fogFar: 32 },
    { id: 'dusk', label: '黄昏', sky: 'dusk', ground: 'ground.dirt', fogNear: 8, fogFar: 24 },
    { id: 'meadow', label: '草甸', sky: 'meadow', ground: 'ground.grass', fogNear: 10, fogFar: 28 },
    { id: 'court', label: '庭院', sky: 'court', ground: 'mat.asphalt', fogNear: 8, fogFar: 22 },
    { id: 'neon', label: '霓虹', sky: 'neonDusk', ground: 'mat.asphalt', fogNear: 6, fogFar: 20 },
    { id: 'sand', label: '沙岸', sky: 'dusk', ground: 'ground.sand', fogNear: 10, fogFar: 26 },
    { id: 'stone', label: '石坪', sky: 'noon', ground: 'ground.stone', fogNear: 10, fogFar: 26 },
    { id: 'snow', label: '雪地', sky: 'noon', ground: 'mat.snow', fogNear: 12, fogFar: 30 },
  ]
  var LOOK_LABELS = {
    adventurer: '旅人',
    scout: '斥候',
    mage: '法师',
    tank: '重装',
    runner: '跑者',
  }
  var VARIANT_LABELS = { slim: '纤', default: '中', heavy: '壮' }

  var root = document.body
  var errEl = document.getElementById('error')
  var studio = document.getElementById('studio')

  function fail(msg) {
    if (errEl) {
      errEl.hidden = false
      errEl.textContent = msg
    } else {
      root.textContent = msg
    }
  }

  if (typeof THREE === 'undefined') {
    fail('Three.js 未加载')
    return
  }
  if (typeof PocketWebGLPretty === 'undefined' || typeof PocketWebGLAssets === 'undefined') {
    fail('缺少 prettyPipeline / starterAssets')
    return
  }
  if (typeof PocketWebGLCharacter === 'undefined') {
    fail('缺少 characterKit.js（PocketWebGLCharacter）')
    return
  }

  var faceKeys = (PocketWebGLCharacter.faceKeys || Object.keys(FACE_LABELS)).slice()
  var looks = (PocketWebGLCharacter.looks || [
    'adventurer',
    'scout',
    'mage',
    'tank',
    'runner',
  ]).slice()
  var variants = (PocketWebGLCharacter.variants || ['slim', 'default', 'heavy']).slice()

  function defaultFace() {
    var f = {}
    for (var i = 0; i < faceKeys.length; i++) f[faceKeys[i]] = 0.5
    return f
  }

  function loadState() {
    var raw
    try {
      raw = localStorage.getItem(STORAGE)
    } catch (e) {
      return null
    }
    if (!raw) return null
    try {
      return JSON.parse(raw)
    } catch (e2) {
      return null
    }
  }

  function saveState() {
    try {
      localStorage.setItem(
        STORAGE,
        JSON.stringify({
          face: state.face,
          look: state.look,
          variant: state.variant,
          skin: state.skin,
          env: state.env,
          walk: state.walk,
        }),
      )
    } catch (e) {
      /* preview / private mode */
    }
  }

  var saved = loadState() || {}
  var state = {
    face: Object.assign(defaultFace(), saved.face || {}),
    look: looks.indexOf(saved.look) >= 0 ? saved.look : 'adventurer',
    variant: variants.indexOf(saved.variant) >= 0 ? saved.variant : 'default',
    skin: typeof saved.skin === 'number' ? saved.skin : 0xe8c4a8,
    env: ENVS.some(function (e) { return e.id === saved.env }) ? saved.env : 'noon',
    walk: !!saved.walk,
  }

  var canvasHost = document.createElement('div')
  canvasHost.className = 'canvas-host'
  root.insertBefore(canvasHost, root.firstChild)

  var renderer
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
  } catch (e) {
    fail('WebGL 失败：' + (e && e.message ? e.message : String(e)))
    return
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  PocketWebGLPretty.configureRenderer(renderer, { exposure: 1.05 })
  canvasHost.appendChild(renderer.domElement)

  var scene = new THREE.Scene()
  var camera = new THREE.PerspectiveCamera(45, 1, 0.1, 80)
  var yaw = 0.45
  var pitch = 0.18
  var dist = 3.6
  var dragging = false
  var lastX = 0
  var lastY = 0

  scene.add(new THREE.HemisphereLight(0xbdd4ff, 0x223344, 0.42))
  var key = new THREE.DirectionalLight(0xfff2e0, 1.05)
  key.position.set(4, 7, 3)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  scene.add(key)

  var ground = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 18),
    new THREE.MeshStandardMaterial({ color: 0x6a7a52, roughness: 0.9, metalness: 0.05 }),
  )
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  scene.add(ground)

  var hero = null

  function rebuildHero() {
    var clip = hero && typeof hero.getClip === 'function' ? hero.getClip() : 'idle'
    if (hero) scene.remove(hero.root)
    hero = PocketWebGLCharacter.createHero({
      color: 0xd8efe8,
      accent: 0xf0b429,
      look: state.look,
      variant: state.variant,
      quality: 'high',
      source: 'procedural',
      face: state.face,
      skin: state.skin,
    })
    scene.add(hero.root)
    if (state.walk) hero.setMoving(true)
    else if (clip && clip !== 'idle') hero.setClip(clip)
  }

  function currentEnv() {
    for (var i = 0; i < ENVS.length; i++) {
      if (ENVS[i].id === state.env) return ENVS[i]
    }
    return ENVS[0]
  }

  function applyEnv() {
    var env = currentEnv()
    return PocketWebGLPretty.applySkyAndEnv(scene, renderer, {
      preset: env.sky,
      fogNear: env.fogNear,
      fogFar: env.fogFar,
    })
      .then(function () {
        return PocketWebGLPretty.loadPbrMaps({
          albedo: env.ground + '.albedo',
          roughness: env.ground + '.roughness',
          normal: env.ground + '.normal',
          repeat: 5,
        })
      })
      .then(function (maps) {
        ground.material.map = maps.map || null
        ground.material.roughnessMap = maps.roughnessMap || null
        ground.material.normalMap = maps.normalMap || null
        ground.material.needsUpdate = true
      })
  }

  function fmt(v) {
    return (Math.round(v * 100) / 100).toFixed(2)
  }

  function makeSlider(parent, key, value, onChange) {
    var row = document.createElement('div')
    row.className = 'slider-row'
    var lab = document.createElement('div')
    lab.className = 'slider-lab'
    var nameEl = document.createElement('span')
    nameEl.textContent = FACE_LABELS[key] || key
    var valEl = document.createElement('span')
    valEl.className = 'slider-val'
    valEl.textContent = fmt(value)
    lab.appendChild(nameEl)
    lab.appendChild(valEl)
    var track = document.createElement('div')
    track.className = 'slider-track'
    track.setAttribute('role', 'slider')
    track.setAttribute('aria-valuemin', '0')
    track.setAttribute('aria-valuemax', '100')
    track.setAttribute('aria-label', FACE_LABELS[key] || key)
    track.tabIndex = 0
    var fill = document.createElement('div')
    fill.className = 'slider-fill'
    var thumb = document.createElement('button')
    thumb.type = 'button'
    thumb.className = 'slider-thumb'
    thumb.setAttribute('aria-label', FACE_LABELS[key] || key)
    track.appendChild(fill)
    track.appendChild(thumb)
    row.appendChild(lab)
    row.appendChild(track)
    parent.appendChild(row)

    function setVisual(v) {
      var pct = Math.max(0, Math.min(1, v)) * 100
      fill.style.width = pct + '%'
      thumb.style.left = pct + '%'
      valEl.textContent = fmt(v)
      track.setAttribute('aria-valuenow', String(Math.round(v * 100)))
    }
    setVisual(value)

    function fromClientX(x) {
      var rect = track.getBoundingClientRect()
      return Math.max(0, Math.min(1, (x - rect.left) / rect.width))
    }
    function apply(v) {
      value = v
      setVisual(v)
      onChange(v)
    }
    var sliding = false
    function onMove(ev) {
      if (!sliding) return
      apply(fromClientX(ev.clientX))
    }
    function onUp() {
      sliding = false
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    track.addEventListener('pointerdown', function (ev) {
      ev.preventDefault()
      sliding = true
      apply(fromClientX(ev.clientX))
      window.addEventListener('pointermove', onMove)
      window.addEventListener('pointerup', onUp)
    })
    track.addEventListener('keydown', function (ev) {
      var step = ev.shiftKey ? 0.1 : 0.02
      var next = value
      if (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') next = Math.max(0, value - step)
      else if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') next = Math.min(1, value + step)
      else return
      ev.preventDefault()
      value = next
      apply(next)
    })
    return {
      set: function (v) {
        value = v
        setVisual(v)
      },
    }
  }

  function makeChips(parent, items, current, onPick) {
    parent.textContent = ''
    items.forEach(function (item) {
      var btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'chip'
      btn.textContent = item.label
      btn.setAttribute('aria-pressed', item.id === current ? 'true' : 'false')
      btn.addEventListener('click', function () {
        onPick(item.id)
        Array.prototype.forEach.call(parent.children, function (el) {
          el.setAttribute(
            'aria-pressed',
            el === btn ? 'true' : 'false',
          )
        })
      })
      parent.appendChild(btn)
    })
  }

  var sliderHandles = {}
  var faceHost = document.getElementById('face-sliders')
  faceKeys.forEach(function (key) {
    sliderHandles[key] = makeSlider(faceHost, key, state.face[key], function (v) {
      state.face[key] = v
      if (hero && typeof hero.setFace === 'function') hero.setFace(state.face)
      saveState()
    })
  })

  makeChips(
    document.getElementById('look-chips'),
    looks.map(function (id) {
      return { id: id, label: LOOK_LABELS[id] || id }
    }),
    state.look,
    function (id) {
      state.look = id
      rebuildHero()
      saveState()
    },
  )
  makeChips(
    document.getElementById('variant-chips'),
    variants.map(function (id) {
      return { id: id, label: VARIANT_LABELS[id] || id }
    }),
    state.variant,
    function (id) {
      state.variant = id
      rebuildHero()
      saveState()
    },
  )
  makeChips(
    document.getElementById('skin-chips'),
    SKINS,
    (function () {
      for (var i = 0; i < SKINS.length; i++) {
        if (SKINS[i].hex === state.skin) return SKINS[i].id
      }
      return 'warm'
    })(),
    function (id) {
      for (var i = 0; i < SKINS.length; i++) {
        if (SKINS[i].id === id) state.skin = SKINS[i].hex
      }
      rebuildHero()
      saveState()
    },
  )
  makeChips(
    document.getElementById('env-chips'),
    ENVS.map(function (e) {
      return { id: e.id, label: e.label }
    }),
    state.env,
    function (id) {
      state.env = id
      applyEnv().catch(function (e) {
        fail(e && e.message ? e.message : String(e))
      })
      saveState()
    },
  )

  var btnIdle = document.getElementById('btn-idle')
  var btnWalk = document.getElementById('btn-walk')
  function setWalk(on) {
    state.walk = !!on
    if (hero) hero.setMoving(state.walk)
    if (btnIdle) btnIdle.setAttribute('aria-pressed', state.walk ? 'false' : 'true')
    if (btnWalk) btnWalk.setAttribute('aria-pressed', state.walk ? 'true' : 'false')
    saveState()
  }
  if (btnIdle) btnIdle.addEventListener('click', function () { setWalk(false) })
  if (btnWalk) btnWalk.addEventListener('click', function () { setWalk(true) })
  document.getElementById('btn-random').addEventListener('click', function () {
    for (var i = 0; i < faceKeys.length; i++) {
      state.face[faceKeys[i]] = Math.round(Math.random() * 100) / 100
      if (sliderHandles[faceKeys[i]]) sliderHandles[faceKeys[i]].set(state.face[faceKeys[i]])
    }
    if (hero && typeof hero.setFace === 'function') hero.setFace(state.face)
    saveState()
  })
  document.getElementById('btn-reset').addEventListener('click', function () {
    state.face = defaultFace()
    state.look = 'adventurer'
    state.variant = 'default'
    state.skin = 0xe8c4a8
    state.env = 'noon'
    state.walk = false
    faceKeys.forEach(function (k) {
      if (sliderHandles[k]) sliderHandles[k].set(0.5)
    })
    rebuildHero()
    setWalk(false)
    applyEnv().catch(function (e) {
      fail(e && e.message ? e.message : String(e))
    })
    saveState()
    makeChips(
      document.getElementById('look-chips'),
      looks.map(function (id) {
        return { id: id, label: LOOK_LABELS[id] || id }
      }),
      state.look,
      function (id) {
        state.look = id
        rebuildHero()
        saveState()
      },
    )
    makeChips(
      document.getElementById('variant-chips'),
      variants.map(function (id) {
        return { id: id, label: VARIANT_LABELS[id] || id }
      }),
      state.variant,
      function (id) {
        state.variant = id
        rebuildHero()
        saveState()
      },
    )
    makeChips(
      document.getElementById('skin-chips'),
      SKINS,
      'warm',
      function (id) {
        for (var i = 0; i < SKINS.length; i++) {
          if (SKINS[i].id === id) state.skin = SKINS[i].hex
        }
        rebuildHero()
        saveState()
      },
    )
    makeChips(
      document.getElementById('env-chips'),
      ENVS.map(function (e) {
        return { id: e.id, label: e.label }
      }),
      state.env,
      function (id) {
        state.env = id
        applyEnv().catch(function (e) {
          fail(e && e.message ? e.message : String(e))
        })
        saveState()
      },
    )
  })

  canvasHost.addEventListener('pointerdown', function (ev) {
    if (studio && studio.contains(ev.target)) return
    dragging = true
    lastX = ev.clientX
    lastY = ev.clientY
    canvasHost.setPointerCapture(ev.pointerId)
  })
  canvasHost.addEventListener('pointermove', function (ev) {
    if (!dragging) return
    yaw -= (ev.clientX - lastX) * 0.008
    pitch += (ev.clientY - lastY) * 0.006
    pitch = Math.max(-0.2, Math.min(0.7, pitch))
    lastX = ev.clientX
    lastY = ev.clientY
  })
  canvasHost.addEventListener('pointerup', function () {
    dragging = false
  })
  canvasHost.addEventListener(
    'wheel',
    function (ev) {
      ev.preventDefault()
      dist = Math.max(2.2, Math.min(6.5, dist + ev.deltaY * 0.004))
    },
    { passive: false },
  )

  function resize() {
    var w = Math.max(window.innerWidth || 0, root.clientWidth || 0, 2)
    var h = Math.max(window.innerHeight || 0, root.clientHeight || 0, 2)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(w, h, true)
  }
  resize()
  window.addEventListener('resize', resize)
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(resize).observe(root)
  }

  try {
    rebuildHero()
  } catch (e) {
    fail(e && e.message ? e.message : String(e))
    return
  }
  applyEnv().catch(function (e) {
    fail(e && e.message ? e.message : String(e))
  })
  setWalk(state.walk)

  var clock = new THREE.Clock()
  function tick() {
    var dt = Math.min(0.05, clock.getDelta())
    if (hero) hero.update(dt)
    if (state.walk && !dragging) yaw += dt * 0.22
    var cy = Math.cos(pitch)
    camera.position.set(
      Math.sin(yaw) * dist * cy,
      1.15 + Math.sin(pitch) * dist,
      Math.cos(yaw) * dist * cy,
    )
    camera.lookAt(0, 1.05, 0)
    renderer.render(scene, camera)
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
})()
