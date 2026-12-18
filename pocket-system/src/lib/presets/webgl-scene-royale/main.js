;(function () {
  var STORAGE_KEY = 'sepzok.webgl-scene-royale.best'
  var MAP_R = 42
  var TOTAL = 12
  var BOTS = TOTAL - 1
  var PLAYER_R = 0.42
  var MOVE = 6.35
  var FIRE_CD = 0.4
  var FIRE_RANGE = 14.5
  var FIRE_DMG = 34
  var ZONE_DMG = 12

  var root = document.body
  var errEl = document.getElementById('error')
  var aliveEl = document.getElementById('alive')
  var killsEl = document.getElementById('kills')
  var bestEl = document.getElementById('best')
  var zoneLabel = document.getElementById('zone-label')
  var zoneFill = document.getElementById('zone-fill')
  var hpFill = document.getElementById('hp-fill')
  var hpText = document.getElementById('hp-text')
  var feedEl = document.getElementById('feed')
  var zoneWarn = document.getElementById('zone-warn')
  var vignette = document.getElementById('vignette')
  var hitFlash = document.getElementById('hit-flash')
  var toastEl = document.getElementById('toast')
  var joyKnob = document.getElementById('joy-knob')
  var btnFire = document.getElementById('btn-fire')
  var startEl = document.getElementById('start')
  var endEl = document.getElementById('end')
  var endTitle = document.getElementById('end-title')
  var endBody = document.getElementById('end-body')
  var endEyebrow = document.getElementById('end-eyebrow')
  var pauseEl = document.getElementById('pause')
  var btnStart = document.getElementById('btn-start')
  var btnAgain = document.getElementById('btn-again')
  var btnResume = document.getElementById('btn-resume')
  var minimapHost = document.getElementById('minimap')

  function fail(msg) {
    if (errEl) {
      errEl.hidden = false
      errEl.textContent = msg
    } else root.textContent = msg
  }

  if (typeof THREE === 'undefined') return fail('Three.js 未加载')
  if (typeof PocketWebGLPretty === 'undefined' || typeof PocketWebGLAssets === 'undefined')
    return fail('缺少 starterAssets / prettyPipeline')
  if (typeof PocketWebGLCharacter === 'undefined') return fail('缺少 characterKit')
  if (typeof PocketWebGLSfx === 'undefined') return fail('缺少 sfxAssets')

  var sfx = PocketWebGLSfx.createPlayer()
  function deviceApi() {
    return typeof sepzok !== 'undefined' && sepzok.device ? sepzok.device : null
  }
  function unlock() {
    sfx.unlock()
    var d = deviceApi()
    if (d) {
      d.keepAwake()
      d.vibrate(12)
    }
  }

  function loadBest() {
    try {
      var n = parseInt(localStorage.getItem(STORAGE_KEY) || '0', 10)
      return Number.isFinite(n) && n > 0 ? n : 0
    } catch (e) {
      return 0
    }
  }
  function saveBest(n) {
    try {
      localStorage.setItem(STORAGE_KEY, String(n))
    } catch (e) {}
  }

  var canvasHost = document.createElement('div')
  canvasHost.className = 'canvas-host'
  root.insertBefore(canvasHost, root.firstChild)

  var renderer
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    })
  } catch (e) {
    return fail('WebGL 失败：' + (e && e.message ? e.message : e))
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  PocketWebGLPretty.configureRenderer(renderer, { exposure: 1.06 })
  if (renderer.shadowMap) {
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
  }
  canvasHost.appendChild(renderer.domElement)

  var scene = new THREE.Scene()
  var camera = new THREE.PerspectiveCamera(48, 1, 0.1, 220)
  var hemi = new THREE.HemisphereLight(0xffd9b0, 0x1a2a24, 0.48)
  scene.add(hemi)
  var sun = new THREE.DirectionalLight(0xffe2c0, 1.12)
  sun.position.set(22, 30, 12)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.camera.left = -52
  sun.shadow.camera.right = 52
  sun.shadow.camera.top = 52
  sun.shadow.camera.bottom = -52
  sun.shadow.bias = -0.00025
  scene.add(sun)
  var fill = new THREE.DirectionalLight(0x7ec8ff, 0.18)
  fill.position.set(-16, 10, -12)
  scene.add(fill)

  var ground = new THREE.Mesh(
    new THREE.CircleGeometry(MAP_R + 2, 96),
    new THREE.MeshStandardMaterial({ color: 0x2a4a34, roughness: 0.95 }),
  )
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  scene.add(ground)

  var sandRing = new THREE.Mesh(
    new THREE.RingGeometry(MAP_R - 7, MAP_R + 0.35, 96),
    new THREE.MeshStandardMaterial({
      color: 0xc2a46a,
      roughness: 0.9,
      side: THREE.DoubleSide,
    }),
  )
  sandRing.rotation.x = -Math.PI / 2
  sandRing.position.y = 0.015
  scene.add(sandRing)

  var ocean = new THREE.Mesh(
    new THREE.RingGeometry(MAP_R + 0.2, MAP_R + 28, 96),
    new THREE.MeshStandardMaterial({
      color: 0x1a3a48,
      roughness: 0.18,
      metalness: 0.55,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    }),
  )
  ocean.rotation.x = -Math.PI / 2
  ocean.position.y = -0.08
  scene.add(ocean)

  var zoneRing = new THREE.Mesh(
    new THREE.RingGeometry(0.985, 1.02, 96),
    new THREE.MeshBasicMaterial({
      color: 0xa78bfa,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  )
  zoneRing.rotation.x = -Math.PI / 2
  zoneRing.position.y = 0.09
  scene.add(zoneRing)

  var zoneGlow = new THREE.Mesh(
    new THREE.RingGeometry(0.96, 1.08, 96),
    new THREE.MeshBasicMaterial({
      color: 0x7c5cff,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  )
  zoneGlow.rotation.x = -Math.PI / 2
  zoneGlow.position.y = 0.07
  scene.add(zoneGlow)

  var stormDome = new THREE.Mesh(
    new THREE.SphereGeometry(1, 48, 24),
    new THREE.MeshBasicMaterial({
      color: 0x3a1878,
      transparent: true,
      opacity: 0.11,
      side: THREE.BackSide,
      depthWrite: false,
    }),
  )
  scene.add(stormDome)

  var obstacles = []
  var crates = []
  var actors = []
  var projectiles = []
  var particles = []
  var feedLines = []
  var dressGroup = new THREE.Group()
  scene.add(dressGroup)

  var rockMat = new THREE.MeshStandardMaterial({
    color: 0x6a7380,
    roughness: 0.9,
    metalness: 0.08,
  })
  var barkMat = new THREE.MeshStandardMaterial({
    color: 0x6b4a2e,
    roughness: 0.92,
  })
  var foliageMat = new THREE.MeshStandardMaterial({
    color: 0x3d8f5a,
    roughness: 0.75,
    metalness: 0.02,
    transparent: true,
    opacity: 0.95,
    side: THREE.DoubleSide,
  })
  var ruinMat = new THREE.MeshStandardMaterial({
    color: 0x8a8578,
    roughness: 0.88,
    metalness: 0.05,
  })

  function addRock(x, z, s) {
    var geo =
      Math.random() > 0.45
        ? new THREE.DodecahedronGeometry(s, 0)
        : new THREE.IcosahedronGeometry(s * 0.95, 0)
    var m = new THREE.Mesh(geo, rockMat)
    m.position.set(x, s * 0.48, z)
    m.rotation.set(Math.random(), Math.random() * Math.PI, Math.random())
    m.castShadow = true
    m.receiveShadow = true
    dressGroup.add(m)
    obstacles.push({
      minx: x - s - PLAYER_R,
      maxx: x + s + PLAYER_R,
      minz: z - s - PLAYER_R,
      maxz: z + s + PLAYER_R,
    })
  }

  function addTree(x, z, h) {
    var trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12 * h, 0.18 * h, h * 0.9, 6),
      barkMat,
    )
    trunk.position.set(x, h * 0.45, z)
    trunk.castShadow = true
    dressGroup.add(trunk)
    var crown = new THREE.Mesh(
      new THREE.ConeGeometry(0.55 * h, h * 1.1, 7),
      foliageMat,
    )
    crown.position.set(x, h * 1.05, z)
    crown.castShadow = true
    dressGroup.add(crown)
    var r = 0.45 * h + PLAYER_R
    obstacles.push({
      minx: x - r,
      maxx: x + r,
      minz: z - r,
      maxz: z + r,
    })
  }

  function addRuin(x, z) {
    var h = 1.4 + Math.random() * 1.6
    var pillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, h, 0.55),
      ruinMat,
    )
    pillar.position.set(x, h * 0.5, z)
    pillar.rotation.y = Math.random() * 0.4
    pillar.castShadow = true
    pillar.receiveShadow = true
    dressGroup.add(pillar)
    obstacles.push({
      minx: x - 0.45 - PLAYER_R,
      maxx: x + 0.45 + PLAYER_R,
      minz: z - 0.45 - PLAYER_R,
      maxz: z + 0.45 + PLAYER_R,
    })
  }

  var crateMatHeal = new THREE.MeshStandardMaterial({
    color: 0x3ad1b0,
    roughness: 0.45,
    metalness: 0.18,
  })
  var crateMatAmmo = new THREE.MeshStandardMaterial({
    color: 0xf0b429,
    roughness: 0.45,
    metalness: 0.22,
  })
  var crateWood = new THREE.MeshStandardMaterial({
    color: 0xb8893a,
    roughness: 0.55,
    metalness: 0.12,
  })

  function clearCrates() {
    for (var i = 0; i < crates.length; i++) {
      if (crates[i].root) scene.remove(crates[i].root)
    }
    crates = []
    obstacles = obstacles.filter(function (o) {
      return !o.soft
    })
  }

  function addCrate(x, z) {
    var kind = Math.random() > 0.45 ? 'heal' : 'ammo'
    var g = new THREE.Group()
    var body = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.65, 0.85),
      crateWood,
    )
    body.position.y = 0.32
    body.castShadow = true
    body.receiveShadow = true
    g.add(body)
    var beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 10, 10),
      kind === 'heal' ? crateMatHeal : crateMatAmmo,
    )
    beacon.position.y = 0.85
    g.add(beacon)
    var ring = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.72, 28),
      new THREE.MeshBasicMaterial({
        color: kind === 'heal' ? 0x3ad1b0 : 0xf0b429,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    )
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.04
    g.add(ring)
    g.position.set(x, 0, z)
    scene.add(g)
    crates.push({
      root: g,
      body: body,
      beacon: beacon,
      ring: ring,
      alive: true,
      kind: kind,
      x: x,
      z: z,
      bob: Math.random() * Math.PI * 2,
    })
    obstacles.push({
      minx: x - 0.5,
      maxx: x + 0.5,
      minz: z - 0.5,
      maxz: z + 0.5,
      soft: true,
    })
  }

  function spawnCrates() {
    clearCrates()
    for (var c = 0; c < 18; c++) {
      var a2 = Math.random() * Math.PI * 2
      var r2 = 5 + Math.random() * (MAP_R - 12)
      addCrate(Math.cos(a2) * r2, Math.sin(a2) * r2)
    }
  }

  // Island dress
  for (var i = 0; i < 16; i++) {
    var a = Math.random() * Math.PI * 2
    var r = 7 + Math.random() * (MAP_R - 11)
    addRock(Math.cos(a) * r, Math.sin(a) * r, 0.65 + Math.random() * 1.15)
  }
  for (var t = 0; t < 22; t++) {
    var at = Math.random() * Math.PI * 2
    var rt = 8 + Math.random() * (MAP_R - 14)
    addTree(Math.cos(at) * rt, Math.sin(at) * rt, 1.3 + Math.random() * 1.4)
  }
  for (var u = 0; u < 7; u++) {
    var au = Math.random() * Math.PI * 2
    var ru = 10 + Math.random() * (MAP_R - 16)
    addRuin(Math.cos(au) * ru, Math.sin(au) * ru)
  }
  // Shallow lagoon patches
  for (var w = 0; w < 5; w++) {
    var aw = Math.random() * Math.PI * 2
    var rw = 12 + Math.random() * (MAP_R - 20)
    var pool = new THREE.Mesh(
      new THREE.CircleGeometry(1.6 + Math.random() * 1.8, 24),
      new THREE.MeshStandardMaterial({
        color: 0x2a6a78,
        roughness: 0.12,
        metalness: 0.65,
        transparent: true,
        opacity: 0.78,
      }),
    )
    pool.rotation.x = -Math.PI / 2
    pool.position.set(Math.cos(aw) * rw, 0.03, Math.sin(aw) * rw)
    dressGroup.add(pool)
  }
  spawnCrates()

  var BOT_COLORS = [
    [0x7ec8e3, 0xff8a65],
    [0xe39aa8, 0x80cbc4],
    [0xc5a3ff, 0xffd54f],
    [0x9ccc65, 0xff7043],
    [0xffab91, 0x4dd0e1],
    [0xb0bec5, 0xffee58],
  ]
  var BOT_NAMES = [
    '潮汐',
    '雾礁',
    '暗涌',
    '荒灯',
    '残帆',
    '盐风',
    '沉锚',
    '暮屿',
    '裂湾',
    '沙棘',
    '孤桅',
  ]

  function resolveAABB(px, pz) {
    for (var i = 0; i < obstacles.length; i++) {
      var o = obstacles[i]
      if (o.soft) continue
      if (px < o.minx || px > o.maxx || pz < o.minz || pz > o.maxz) continue
      var dxMin = px - o.minx
      var dxMax = o.maxx - px
      var dzMin = pz - o.minz
      var dzMax = o.maxz - pz
      var m = Math.min(dxMin, dxMax, dzMin, dzMax)
      if (m === dxMin) px = o.minx
      else if (m === dxMax) px = o.maxx
      else if (m === dzMin) pz = o.minz
      else pz = o.maxz
    }
    var dist = Math.hypot(px, pz)
    if (dist > MAP_R - PLAYER_R) {
      var s = (MAP_R - PLAYER_R) / dist
      px *= s
      pz *= s
    }
    return { x: px, z: pz }
  }

  function spawnBurst(pos, color, count, speed) {
    var n = count || 10
    var sp = speed || 3.2
    for (var i = 0; i < n; i++) {
      var mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.05 + Math.random() * 0.05, 6, 6),
        new THREE.MeshBasicMaterial({
          color: color,
          transparent: true,
          opacity: 0.95,
          depthWrite: false,
        }),
      )
      mesh.position.copy(pos)
      scene.add(mesh)
      var dir = new THREE.Vector3(
        Math.random() * 2 - 1,
        0.4 + Math.random() * 1.2,
        Math.random() * 2 - 1,
      ).normalize()
      particles.push({
        mesh: mesh,
        vel: dir.multiplyScalar(sp * (0.55 + Math.random() * 0.7)),
        life: 0.35 + Math.random() * 0.35,
        max: 0.7,
      })
    }
  }

  var shake = 0
  var toastTimer = 0
  function showToast(text, ms) {
    if (!toastEl) return
    toastEl.hidden = false
    toastEl.textContent = text
    toastTimer = (ms || 1400) / 1000
  }

  function pushFeed(html, kill) {
    if (!feedEl) return
    var row = document.createElement('div')
    row.className = 'feed-item' + (kill ? ' kill' : '')
    row.innerHTML = html
    feedEl.insertBefore(row, feedEl.firstChild)
    feedLines.unshift(row)
    while (feedLines.length > 5) {
      var old = feedLines.pop()
      if (old && old.parentNode) old.parentNode.removeChild(old)
    }
  }

  function makeNameSprite(name, accent) {
    var c = document.createElement('canvas')
    c.width = 256
    c.height = 64
    var ctx = c.getContext('2d')
    ctx.clearRect(0, 0, 256, 64)
    ctx.font = '600 28px "Avenir Next","PingFang SC",sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = 'rgba(0,0,0,0.45)'
    roundRect(ctx, 28, 14, 200, 36, 12)
    ctx.fill()
    ctx.fillStyle = accent || '#eef3ef'
    ctx.fillText(name, 128, 34)
    var tex = new THREE.CanvasTexture(c)
    var mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
    })
    var spr = new THREE.Sprite(mat)
    spr.scale.set(2.4, 0.6, 1)
    spr.position.y = 2.15
    return spr
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)
    ctx.closePath()
  }

  function makeActor(isPlayer, name, color, accent, x, z, look) {
    var looks = PocketWebGLCharacter.looks || [
      'adventurer',
      'scout',
      'mage',
      'tank',
      'runner',
    ]
    var hero = PocketWebGLCharacter.createHero({
      color: color,
      accent: accent,
      look: look || (isPlayer ? 'adventurer' : looks[Math.floor(Math.random() * looks.length)]),
      variant: isPlayer ? 'default' : ['slim', 'default', 'heavy'][Math.floor(Math.random() * 3)],
    })
    hero.root.position.set(x, 0, z)
    var plate = makeNameSprite(name, isPlayer ? '#f0b429' : '#d8efe8')
    hero.root.add(plate)
    scene.add(hero.root)
    return {
      name: name,
      isPlayer: isPlayer,
      hero: hero,
      root: hero.root,
      plate: plate,
      hp: 100,
      alive: true,
      kills: 0,
      fireCd: 0,
      dmg: FIRE_DMG,
      aimYaw: Math.random() * Math.PI * 2,
      ai: {
        retarget: 0,
        tx: x,
        tz: z,
        aggro: null,
      },
    }
  }

  var joy = { x: 0, y: 0, id: null }
  var look = { yaw: 0.35, pitch: 0.36 }
  var lookDrag = { id: null, lx: 0, ly: 0 }
  var keys = Object.create(null)
  var fireHeld = false

  function setJoyUI(x, y) {
    if (!joyKnob) return
    joyKnob.style.transform =
      'translate(' + (x * 32).toFixed(1) + 'px,' + (y * 32).toFixed(1) + 'px)'
  }

  root.addEventListener('pointerdown', function (e) {
    if (e.target.closest && e.target.closest('.overlay, .fire-btn, button')) return
    unlock()
    if (e.clientX < window.innerWidth * 0.45 && joy.id == null) {
      joy.id = e.pointerId
      joy._ox = e.clientX
      joy._oy = e.clientY
    } else if (lookDrag.id == null) {
      lookDrag.id = e.pointerId
      lookDrag.lx = e.clientX
      lookDrag.ly = e.clientY
    }
  })
  root.addEventListener('pointermove', function (e) {
    if (e.pointerId === joy.id) {
      var dx = (e.clientX - joy._ox) / 52
      var dy = (e.clientY - joy._oy) / 52
      var len = Math.hypot(dx, dy) || 1
      var s = Math.min(1, len)
      joy.x = (dx / len) * s
      joy.y = (dy / len) * s
      setJoyUI(joy.x, joy.y)
    }
    if (e.pointerId === lookDrag.id) {
      look.yaw -= (e.clientX - lookDrag.lx) * 0.0034
      look.pitch = Math.max(
        0.12,
        Math.min(1.15, look.pitch + (e.clientY - lookDrag.ly) * 0.0034),
      )
      lookDrag.lx = e.clientX
      lookDrag.ly = e.clientY
    }
  })
  function up(e) {
    if (e.pointerId === joy.id) {
      joy.id = null
      joy.x = 0
      joy.y = 0
      setJoyUI(0, 0)
    }
    if (e.pointerId === lookDrag.id) lookDrag.id = null
  }
  root.addEventListener('pointerup', up)
  root.addEventListener('pointercancel', up)

  window.addEventListener('keydown', function (e) {
    keys[e.code] = true
    if (e.code === 'Space') fireHeld = true
  })
  window.addEventListener('keyup', function (e) {
    keys[e.code] = false
    if (e.code === 'Space') fireHeld = false
  })
  if (btnFire) {
    btnFire.addEventListener('pointerdown', function (e) {
      e.preventDefault()
      e.stopPropagation()
      unlock()
      fireHeld = true
    })
    btnFire.addEventListener('pointerup', function () {
      fireHeld = false
    })
    btnFire.addEventListener('pointerleave', function () {
      fireHeld = false
    })
  }

  function moveAxes() {
    var x = joy.x
    var y = joy.y
    if (keys.KeyA || keys.ArrowLeft) x -= 1
    if (keys.KeyD || keys.ArrowRight) x += 1
    if (keys.KeyW || keys.ArrowUp) y -= 1
    if (keys.KeyS || keys.ArrowDown) y += 1
    var len = Math.hypot(x, y)
    if (len > 1) {
      x /= len
      y /= len
    }
    return { x: x, y: y }
  }

  var player = null
  var best = loadBest()
  var playing = false
  var paused = false
  var ended = false
  var zoneR = MAP_R - 2
  var zoneTarget = MAP_R - 2
  var zoneCx = 0
  var zoneCz = 0
  var zonePhase = 0
  var zoneTimer = 0
  var zoneTimerMax = 18
  var clock = new THREE.Clock()
  var stepAcc = 0
  var outsideAcc = 0
  var camSmooth = new THREE.Vector3()
  var lookSmooth = new THREE.Vector3()

  var mmap = document.createElement('canvas')
  mmap.width = mmap.height = 240
  if (minimapHost) minimapHost.appendChild(mmap)
  var mctx = mmap.getContext('2d')

  if (bestEl) bestEl.innerHTML = '纪录 <b>' + best + '</b>'

  function aliveCount() {
    var n = 0
    for (var i = 0; i < actors.length; i++) if (actors[i].alive) n++
    return n
  }

  function refreshHud() {
    if (aliveEl) aliveEl.textContent = String(aliveCount())
    if (killsEl && player) killsEl.innerHTML = '击杀 <b>' + player.kills + '</b>'
    if (hpFill && player) {
      var p = Math.max(0, player.hp) / 100
      hpFill.style.width = (p * 100).toFixed(1) + '%'
      hpFill.classList.toggle('low', p < 0.32)
    }
    if (hpText && player) hpText.textContent = String(Math.max(0, Math.ceil(player.hp)))
    if (zoneLabel) {
      zoneLabel.textContent =
        zonePhase >= 4 ? '最终圈 · 决战' : '毒圈阶段 ' + (zonePhase + 1) + '/5'
    }
    if (zoneFill) {
      var t = zoneTimerMax > 0 ? Math.max(0, zoneTimer / zoneTimerMax) : 0
      zoneFill.style.transform = 'scaleX(' + t.toFixed(3) + ')'
    }
  }

  function inZone(x, z) {
    return Math.hypot(x - zoneCx, z - zoneCz) <= zoneR
  }

  function tryFire(actor) {
    if (!actor.alive || actor.fireCd > 0) return
    actor.fireCd = FIRE_CD
    sfx.play('sfx.fire', actor.isPlayer ? 0.68 : 0.28)
    // Wave4: new sfx + character clip live calls
    if (actor.isPlayer) {
      try {
        sfx.play('sfx.whoosh', 0.4)
      } catch (e) {
        /* older pack */
      }
      if (actor.hero && typeof actor.hero.setClip === 'function') {
        actor.hero.setClip('attack')
      }
    }
    var dFire = deviceApi()
    if (actor.isPlayer && dFire) dFire.vibrate(8)
    if (actor.isPlayer) shake = Math.max(shake, 0.12)

    var origin = actor.root.position.clone()
    origin.y = 1.2
    var dir = new THREE.Vector3(
      Math.sin(actor.aimYaw),
      0.015,
      Math.cos(actor.aimYaw),
    ).normalize()

    var hit = null
    var hitDist = FIRE_RANGE
    for (var i = 0; i < actors.length; i++) {
      var t = actors[i]
      if (!t.alive || t === actor) continue
      var to = t.root.position.clone().sub(origin)
      var lat = to.dot(dir)
      if (lat < 0.4 || lat > FIRE_RANGE) continue
      var closest = origin.clone().addScaledVector(dir, lat)
      var d = closest.distanceTo(
        new THREE.Vector3(t.root.position.x, 1.05, t.root.position.z),
      )
      if (d < 0.72 && lat < hitDist) {
        hit = t
        hitDist = lat
      }
    }

    var flash = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 8),
      new THREE.MeshBasicMaterial({
        color: actor.isPlayer ? 0xffe082 : 0xff9a8a,
        transparent: true,
        opacity: 0.95,
      }),
    )
    flash.position.copy(origin).addScaledVector(dir, 0.35)
    scene.add(flash)
    particles.push({
      mesh: flash,
      vel: new THREE.Vector3(0, 0.2, 0),
      life: 0.08,
      max: 0.08,
    })

    var bolt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.02, Math.min(hitDist, 2.2), 6),
      new THREE.MeshBasicMaterial({
        color: actor.isPlayer ? 0xffe082 : 0xff8a80,
        transparent: true,
        opacity: 0.9,
      }),
    )
    bolt.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
    bolt.position.copy(origin).addScaledVector(dir, Math.min(hitDist, 2.2) * 0.5)
    scene.add(bolt)
    projectiles.push({
      mesh: bolt,
      dir: dir,
      life: Math.max(0.05, hitDist / 55),
      speed: 55,
      owner: actor,
    })

    if (hit) {
      damageActor(hit, actor.dmg || FIRE_DMG, actor)
      spawnBurst(
        hit.root.position.clone().setY(1.1),
        actor.isPlayer ? 0xffe082 : 0xff8a80,
        12,
        4,
      )
    }
  }

  function damageActor(target, dmg, source) {
    if (!target.alive) return
    target.hp -= dmg
    sfx.play('sfx.hit', target.isPlayer ? 0.72 : 0.34)
    var dHit = deviceApi()
    if (target.isPlayer && dHit) dHit.vibrate([10, 30, 18])
    if (target.isPlayer) {
      shake = Math.max(shake, 0.22)
      if (hitFlash) {
        hitFlash.classList.add('on')
        setTimeout(function () {
          hitFlash.classList.remove('on')
        }, 90)
      }
    }
    if (target.hp <= 0) {
      target.hp = 0
      target.alive = false
      target.hero.setMoving(false)
      spawnBurst(target.root.position.clone().setY(1), 0xffd6a0, 18, 5)
      target.root.visible = false
      if (source && source.alive) {
        source.kills += 1
        if (source.isPlayer) {
          showToast(source.kills >= 3 ? '连杀 ×' + source.kills : '淘汰', 1100)
        }
      }
      pushFeed(
        '<strong>' +
          (source ? source.name : '毒圈') +
          '</strong> 淘汰 <strong>' +
          target.name +
          '</strong>',
        true,
      )
      sfx.play('sfx.eliminated', 0.58)
      if (target.isPlayer) endMatch(false)
      else if (aliveCount() <= 1 && player && player.alive) endMatch(true)
    }
    refreshHud()
  }

  function pickupNear(actor) {
    for (var i = 0; i < crates.length; i++) {
      var c = crates[i]
      if (!c.alive) continue
      if (Math.hypot(c.x - actor.root.position.x, c.z - actor.root.position.z) > 1.25)
        continue
      c.alive = false
      scene.remove(c.root)
      spawnBurst(
        new THREE.Vector3(c.x, 0.6, c.z),
        c.kind === 'heal' ? 0x3ad1b0 : 0xf0b429,
        14,
        3.5,
      )
      if (c.kind === 'heal') {
        actor.hp = Math.min(100, actor.hp + 28)
        pushFeed('<strong>' + actor.name + '</strong> 获得医疗包')
        if (actor.isPlayer) showToast('医疗恢复', 900)
      } else {
        actor.fireCd = Math.min(actor.fireCd, 0.05)
        actor.dmg = Math.min(48, (actor.dmg || FIRE_DMG) + 6)
        pushFeed('<strong>' + actor.name + '</strong> 获得弹药强化')
        if (actor.isPlayer) showToast('火力强化', 900)
      }
      sfx.play('sfx.loot', 0.58)
      refreshHud()
      break
    }
  }

  function endMatch(won) {
    if (ended) return
    ended = true
    playing = false
    var dEnd = deviceApi()
    if (dEnd) dEnd.releaseAwake()
    var rank = won ? 1 : aliveCount() + 1
    if (won) {
      sfx.play('sfx.win')
      if (player && player.kills > best) {
        best = player.kills
        saveBest(best)
        if (bestEl) bestEl.innerHTML = '纪录 <b>' + best + '</b>'
      }
      showToast('吃鸡胜利', 1600)
    } else sfx.play('sfx.lose')
    if (endEyebrow) endEyebrow.textContent = won ? 'VICTORY' : 'ELIMINATED'
    if (endTitle) endTitle.textContent = won ? '潮汐之主' : '已被淘汰'
    if (endBody) {
      endBody.textContent =
        '排名 #' +
        rank +
        ' · 击杀 ' +
        (player ? player.kills : 0) +
        ' · 单局最高击杀 ' +
        best
    }
    if (endEl) endEl.hidden = false
    if (pauseEl) pauseEl.hidden = true
    if (vignette) vignette.classList.remove('storm')
  }

  function startMatch() {
    for (var i = 0; i < actors.length; i++) scene.remove(actors[i].root)
    actors = []
    for (var p = 0; p < projectiles.length; p++) scene.remove(projectiles[p].mesh)
    projectiles = []
    for (var q = 0; q < particles.length; q++) scene.remove(particles[q].mesh)
    particles = []
    if (feedEl) feedEl.innerHTML = ''
    feedLines = []
    spawnCrates()

    zoneR = MAP_R - 2
    zoneTarget = MAP_R - 2
    zoneCx = 0
    zoneCz = 0
    zonePhase = 0
    zoneTimer = 18
    zoneTimerMax = 18
    ended = false
    playing = true
    paused = false
    shake = 0

    player = makeActor(true, '你', 0xd8efe8, 0xf0b429, 0, MAP_R * 0.52)
    actors.push(player)
    for (var b = 0; b < BOTS; b++) {
      var ang = (b / BOTS) * Math.PI * 2 + Math.random() * 0.25
      var rad = 10 + Math.random() * (MAP_R - 16)
      var pal = BOT_COLORS[b % BOT_COLORS.length]
      actors.push(
        makeActor(
          false,
          BOT_NAMES[b % BOT_NAMES.length],
          pal[0],
          pal[1],
          Math.cos(ang) * rad,
          Math.sin(ang) * rad,
        ),
      )
    }
    look.yaw = 0.35
    look.pitch = 0.36
    camSmooth.copy(player.root.position)
    if (startEl) startEl.hidden = true
    if (endEl) endEl.hidden = true
    if (pauseEl) pauseEl.hidden = true
    pushFeed('空投完成 · <strong>' + TOTAL + '</strong> 名选手落地')
    showToast('匹配开始', 1200)
    sfx.play('sfx.countdown')
    refreshHud()
    clock.getDelta()
  }

  function updateZone(dt) {
    zoneTimer -= dt
    if (zoneTimer <= 0 && zonePhase < 4) {
      zonePhase += 1
      zoneTimerMax = 16 - zonePhase * 1.5
      zoneTimer = zoneTimerMax
      zoneTarget = Math.max(6, zoneR * 0.62)
      var ang = Math.random() * Math.PI * 2
      var shift = zoneR * 0.18
      zoneCx += Math.cos(ang) * shift
      zoneCz += Math.sin(ang) * shift
      sfx.play('sfx.zone', 0.52)
      pushFeed('毒圈收缩 · 阶段 <strong>' + (zonePhase + 1) + '</strong>')
      showToast('毒圈收缩', 1000)
      var dZone = deviceApi()
      if (dZone) dZone.vibrate([20, 40, 20])
    }
    zoneR += (zoneTarget - zoneR) * Math.min(1, dt * 0.35)
    zoneRing.scale.set(zoneR, zoneR, 1)
    zoneRing.position.set(zoneCx, 0.09, zoneCz)
    zoneGlow.scale.set(zoneR, zoneR, 1)
    zoneGlow.position.set(zoneCx, 0.07, zoneCz)
    zoneGlow.material.opacity = 0.16 + 0.08 * Math.sin(performance.now() * 0.004)
    stormDome.scale.setScalar(zoneR * 1.03)
    stormDome.position.set(zoneCx, 0, zoneCz)
  }

  function updateAi(actor, dt) {
    actor.ai.retarget -= dt
    if (actor.ai.retarget <= 0) {
      actor.ai.retarget = 1.1 + Math.random() * 1.7
      var nearest = null
      var nd = 18
      for (var i = 0; i < actors.length; i++) {
        var o = actors[i]
        if (!o.alive || o === actor) continue
        var d = actor.root.position.distanceTo(o.root.position)
        if (d < nd) {
          nd = d
          nearest = o
        }
      }
      if (nearest && nd < 16 && Math.random() > 0.32) {
        actor.ai.aggro = nearest
        actor.ai.tx = nearest.root.position.x
        actor.ai.tz = nearest.root.position.z
      } else {
        actor.ai.aggro = null
        var ang = Math.random() * Math.PI * 2
        var rad = Math.random() * (zoneR * 0.72)
        actor.ai.tx = zoneCx + Math.cos(ang) * rad
        actor.ai.tz = zoneCz + Math.sin(ang) * rad
      }
    }
    if (actor.ai.aggro && actor.ai.aggro.alive) {
      actor.ai.tx = actor.ai.aggro.root.position.x
      actor.ai.tz = actor.ai.aggro.root.position.z
      actor.aimYaw = Math.atan2(
        actor.ai.tx - actor.root.position.x,
        actor.ai.tz - actor.root.position.z,
      )
      var aggroDist = actor.root.position.distanceTo(actor.ai.aggro.root.position)
      if (aggroDist < FIRE_RANGE * 0.85 && Math.random() < dt * 1.65) tryFire(actor)
    }
    var dx = actor.ai.tx - actor.root.position.x
    var dz = actor.ai.tz - actor.root.position.z
    var dist = Math.hypot(dx, dz)
    var moving = dist > 0.8
    if (moving) {
      var sp = MOVE * 0.84 * dt
      var nx = actor.root.position.x + (dx / dist) * sp
      var nz = actor.root.position.z + (dz / dist) * sp
      var r = resolveAABB(nx, nz)
      actor.root.position.x = r.x
      actor.root.position.z = r.z
      actor.root.rotation.y = Math.atan2(dx, dz)
      if (!actor.ai.aggro) actor.aimYaw = actor.root.rotation.y
    }
    actor.hero.setMoving(moving)
    actor.hero.update(dt)
    pickupNear(actor)
  }

  function drawMinimap() {
    if (!mctx) return
    var w = mmap.width
    mctx.clearRect(0, 0, w, w)
    var grd = mctx.createRadialGradient(w * 0.45, w * 0.4, 10, w * 0.5, w * 0.5, w * 0.55)
    grd.addColorStop(0, '#163528')
    grd.addColorStop(0.72, '#0c1c18')
    grd.addColorStop(1, '#071210')
    mctx.fillStyle = grd
    mctx.fillRect(0, 0, w, w)

    function map(x, z) {
      return {
        x: ((x + MAP_R) / (MAP_R * 2)) * w,
        y: ((z + MAP_R) / (MAP_R * 2)) * w,
      }
    }

    mctx.strokeStyle = 'rgba(58,209,176,0.28)'
    mctx.lineWidth = 1.5
    mctx.beginPath()
    mctx.arc(w / 2, w / 2, w * 0.46, 0, Math.PI * 2)
    mctx.stroke()

    for (var c = 0; c < crates.length; c++) {
      if (!crates[c].alive) continue
      var cp = map(crates[c].x, crates[c].z)
      mctx.fillStyle = crates[c].kind === 'heal' ? '#3ad1b0' : '#f0b429'
      mctx.fillRect(cp.x - 1.5, cp.y - 1.5, 3, 3)
    }

    var zc = map(zoneCx, zoneCz)
    mctx.strokeStyle = 'rgba(167,139,250,0.9)'
    mctx.lineWidth = 2.2
    mctx.beginPath()
    mctx.arc(zc.x, zc.y, (zoneR / (MAP_R * 2)) * w, 0, Math.PI * 2)
    mctx.stroke()
    mctx.strokeStyle = 'rgba(167,139,250,0.25)'
    mctx.lineWidth = 5
    mctx.beginPath()
    mctx.arc(zc.x, zc.y, (zoneR / (MAP_R * 2)) * w, 0, Math.PI * 2)
    mctx.stroke()

    for (var i = 0; i < actors.length; i++) {
      var a = actors[i]
      if (!a.alive) continue
      var p = map(a.root.position.x, a.root.position.z)
      if (a.isPlayer) {
        mctx.fillStyle = '#f0b429'
        mctx.beginPath()
        mctx.arc(p.x, p.y, 5, 0, Math.PI * 2)
        mctx.fill()
        mctx.strokeStyle = 'rgba(240,180,41,0.55)'
        mctx.lineWidth = 2
        mctx.beginPath()
        mctx.moveTo(p.x, p.y)
        mctx.lineTo(
          p.x + Math.sin(a.aimYaw) * 10,
          p.y + Math.cos(a.aimYaw) * 10,
        )
        mctx.stroke()
      } else {
        mctx.fillStyle = '#7ec8e3'
        mctx.beginPath()
        mctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2)
        mctx.fill()
      }
    }
  }

  function tick() {
    var dt = Math.min(0.05, clock.getDelta())
    var now = performance.now() * 0.001

    if (toastTimer > 0) {
      toastTimer -= dt
      if (toastTimer <= 0 && toastEl) toastEl.hidden = true
    }

    for (var c = 0; c < crates.length; c++) {
      var cr = crates[c]
      if (!cr.alive) continue
      cr.bob += dt * 2.2
      cr.beacon.position.y = 0.82 + Math.sin(cr.bob) * 0.08
      cr.ring.rotation.z = cr.bob * 0.4
      cr.root.rotation.y = Math.sin(cr.bob * 0.35) * 0.08
    }

    for (var pi = particles.length - 1; pi >= 0; pi--) {
      var pt = particles[pi]
      pt.life -= dt
      pt.vel.y -= 6 * dt
      pt.mesh.position.addScaledVector(pt.vel, dt)
      if (pt.mesh.material) {
        pt.mesh.material.opacity = Math.max(0, pt.life / (pt.max || 0.5))
      }
      if (pt.life <= 0) {
        scene.remove(pt.mesh)
        particles.splice(pi, 1)
      }
    }

    if (playing && !paused && !ended && player) {
      updateZone(dt)
      player.fireCd = Math.max(0, player.fireCd - dt)
      for (var i = 0; i < actors.length; i++) {
        if (!actors[i].isPlayer) actors[i].fireCd = Math.max(0, actors[i].fireCd - dt)
      }

      var axes = moveAxes()
      var sin = Math.sin(look.yaw)
      var cos = Math.cos(look.yaw)
      var mx = axes.x * cos + axes.y * sin
      var mz = -axes.x * sin + axes.y * cos
      var moving = Math.hypot(axes.x, axes.y) > 0.05
      if (moving) {
        var nx = player.root.position.x + mx * MOVE * dt
        var nz = player.root.position.z + mz * MOVE * dt
        var r = resolveAABB(nx, nz)
        player.root.position.x = r.x
        player.root.position.z = r.z
        player.root.rotation.y = Math.atan2(mx, mz)
        stepAcc += dt
        if (stepAcc > 0.34) {
          stepAcc = 0
          sfx.play('sfx.step', 0.32)
        }
      } else stepAcc = 0
      player.aimYaw = look.yaw + Math.PI
      player.hero.setMoving(moving)
      player.hero.update(dt)
      pickupNear(player)

      if (fireHeld) tryFire(player)

      for (var b = 0; b < actors.length; b++) {
        if (!actors[b].isPlayer && actors[b].alive) updateAi(actors[b], dt)
      }

      var outside = !inZone(player.root.position.x, player.root.position.z)
      if (zoneWarn) zoneWarn.classList.toggle('on', outside)
      if (vignette) vignette.classList.toggle('storm', outside)
      if (outside) {
        outsideAcc += dt
        if (outsideAcc > 0.32) {
          outsideAcc = 0
          damageActor(player, ZONE_DMG * 0.34, null)
        }
      } else outsideAcc = 0
      for (var j = 0; j < actors.length; j++) {
        var bot = actors[j]
        if (bot.isPlayer || !bot.alive) continue
        if (!inZone(bot.root.position.x, bot.root.position.z)) {
          damageActor(bot, ZONE_DMG * dt * 0.9, null)
        }
      }

      for (var k = projectiles.length - 1; k >= 0; k--) {
        var pr = projectiles[k]
        pr.life -= dt
        pr.mesh.position.addScaledVector(pr.dir, (pr.speed || 48) * dt)
        if (pr.mesh.material) {
          pr.mesh.material.opacity = Math.max(0.1, pr.life * 4)
        }
        if (pr.life <= 0) {
          scene.remove(pr.mesh)
          projectiles.splice(k, 1)
        }
      }

      var target = lookSmooth
      target.set(player.root.position.x, 1.2, player.root.position.z)
      camSmooth.lerp(player.root.position, 1 - Math.pow(0.001, dt))
      var dist = 6.4
      var cx =
        camSmooth.x + Math.sin(look.yaw) * Math.cos(look.pitch) * dist
      var cy = 1.15 + Math.sin(look.pitch) * dist
      var cz =
        camSmooth.z + Math.cos(look.yaw) * Math.cos(look.pitch) * dist
      if (shake > 0) {
        cx += (Math.random() - 0.5) * shake
        cy += (Math.random() - 0.5) * shake * 0.6
        cz += (Math.random() - 0.5) * shake
        shake = Math.max(0, shake - dt * 1.8)
      }
      camera.position.set(cx, cy, cz)
      camera.lookAt(target.x, target.y, target.z)
      camera.fov = 48 + (moving ? 1.2 : 0) + shake * 8
      camera.updateProjectionMatrix()

      drawMinimap()
      refreshHud()
    } else if (player) {
      player.hero.update(dt)
      camera.position.x += Math.sin(now * 0.2) * 0.002
    }

    renderer.render(scene, camera)
    requestAnimationFrame(tick)
  }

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

  document.addEventListener('visibilitychange', function () {
    if (document.hidden && playing && !ended) {
      paused = true
      if (pauseEl) pauseEl.hidden = false
    }
  })

  if (btnStart) {
    btnStart.addEventListener('click', function () {
      unlock()
      startMatch()
    })
  }
  if (btnAgain) {
    btnAgain.addEventListener('click', function () {
      unlock()
      startMatch()
    })
  }
  if (btnResume) {
    btnResume.addEventListener('click', function () {
      unlock()
      paused = false
      if (pauseEl) pauseEl.hidden = true
      clock.getDelta()
    })
  }

  // Idle camera before match
  camera.position.set(8, 9, 16)
  camera.lookAt(0, 0.5, 0)

  Promise.all([
    PocketWebGLPretty.applySkyAndEnv(scene, renderer, {
      preset: 'dusk',
      fogNear: 26,
      fogFar: 95,
    }),
    PocketWebGLPretty.loadPbrMaps({
      albedo: 'ground.grass.albedo',
      roughness: 'ground.grass.roughness',
      normal: 'ground.grass.normal',
      repeat: 16,
    }),
    PocketWebGLPretty.loadPbrMaps({
      albedo: 'ground.sand.albedo',
      roughness: 'ground.sand.roughness',
      normal: 'ground.sand.normal',
      repeat: 10,
    }),
    PocketWebGLPretty.loadPbrMaps({
      albedo: 'mat.water.albedo',
      roughness: 'mat.water.roughness',
      normal: 'mat.water.normal',
      repeat: 4,
    }).catch(function () {
      return null
    }),
    PocketWebGLPretty.loadPbrMaps({
      albedo: 'mat.wood.albedo',
      roughness: 'mat.wood.roughness',
      normal: 'mat.wood.normal',
    }),
    PocketWebGLPretty.loadPbrMaps({
      albedo: 'ground.stone.albedo',
      roughness: 'ground.stone.roughness',
      normal: 'ground.stone.normal',
      repeat: 2,
    }).catch(function () {
      return null
    }),
    PocketWebGLPretty.loadPbrMaps({
      albedo: 'mat.bark.albedo',
      roughness: 'mat.bark.roughness',
      normal: 'mat.bark.normal',
    }).catch(function () {
      return null
    }),
  ])
    .then(function (pack) {
      var grass = pack[1]
      var sand = pack[2]
      var water = pack[3]
      var wood = pack[4]
      var stone = pack[5]
      var bark = pack[6]
      var foliageUrl = null
      try {
        foliageUrl = PocketWebGLAssets.url('mat.foliage.albedo')
      } catch (e) {
        foliageUrl = null
      }
      ground.material.map = grass.map
      ground.material.roughnessMap = grass.roughnessMap
      ground.material.normalMap = grass.normalMap
      ground.material.color.set(0xffffff)
      ground.material.needsUpdate = true
      sandRing.material.map = sand.map
      if (sand.normalMap) sandRing.material.normalMap = sand.normalMap
      sandRing.material.color.set(0xffffff)
      sandRing.material.needsUpdate = true
      if (water) {
        ocean.material.map = water.map
        ocean.material.roughnessMap = water.roughnessMap
        ocean.material.normalMap = water.normalMap
        ocean.material.color.set(0x8ec8d8)
        ocean.material.needsUpdate = true
      }
      crateWood.map = wood.map
      crateWood.roughnessMap = wood.roughnessMap
      crateWood.normalMap = wood.normalMap
      crateWood.color.set(0xffffff)
      crateWood.needsUpdate = true
      if (stone) {
        rockMat.map = stone.map
        rockMat.roughnessMap = stone.roughnessMap
        rockMat.normalMap = stone.normalMap
        rockMat.color.set(0xffffff)
        rockMat.needsUpdate = true
        ruinMat.map = stone.map
        ruinMat.roughnessMap = stone.roughnessMap
        ruinMat.normalMap = stone.normalMap
        ruinMat.color.set(0xddd6c8)
        ruinMat.needsUpdate = true
      }
      if (bark) {
        barkMat.map = bark.map
        barkMat.roughnessMap = bark.roughnessMap
        barkMat.normalMap = bark.normalMap
        barkMat.color.set(0xffffff)
        barkMat.needsUpdate = true
      }
      if (foliageUrl) {
        new THREE.TextureLoader().load(foliageUrl, function (tex) {
          tex.encoding = THREE.sRGBEncoding
          foliageMat.map = tex
          foliageMat.color.set(0xffffff)
          foliageMat.alphaTest = 0.35
          foliageMat.needsUpdate = true
        })
      }
    })
    .catch(function (e) {
      fail(e && e.message ? e.message : String(e))
    })

  requestAnimationFrame(tick)
})()
