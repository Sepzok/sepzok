;(function () {
  'use strict'

  var STORAGE_KEY = 'sepzok.webgl-scene-moba.stats'
  var MAP = 56
  var LANE_W = 3.2
  var TICK_CAP = 0.05

  var root = document.body
  var errEl = document.getElementById('error')
  var clockEl = document.getElementById('clock')
  var killsAllyEl = document.getElementById('kills-ally')
  var killsEnemyEl = document.getElementById('kills-enemy')
  var goldEl = document.getElementById('gold')
  var levelEl = document.getElementById('level')
  var hpFill = document.getElementById('hp-fill')
  var mpFill = document.getElementById('mp-fill')
  var xpFill = document.getElementById('xp-fill')
  var hpText = document.getElementById('hp-text')
  var mpText = document.getElementById('mp-text')
  var feedEl = document.getElementById('feed')
  var toastEl = document.getElementById('toast')
  var targetChip = document.getElementById('target-chip')
  var castBanner = document.getElementById('cast-banner')
  var hitFlash = document.getElementById('hit-flash')
  var kdaEl = document.getElementById('kda')
  var cdRing = {
    q: document.getElementById('cd-q'),
    w: document.getElementById('cd-w'),
    e: document.getElementById('cd-e'),
    r: document.getElementById('cd-r'),
  }
  var joyKnob = document.getElementById('joy-knob')
  var minimap = document.getElementById('minimap')
  var mmCtx = minimap ? minimap.getContext('2d') : null
  var startEl = document.getElementById('start')
  var endEl = document.getElementById('end')
  var endTitle = document.getElementById('end-title')
  var endBody = document.getElementById('end-body')
  var endKicker = document.getElementById('end-kicker')
  var pauseEl = document.getElementById('pause')
  var shopEl = document.getElementById('shop')
  var shopList = document.getElementById('shop-list')
  var shopGold = document.getElementById('shop-gold')
  var shopOwned = document.getElementById('shop-owned')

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
  var reducedMotion = false
  try {
    reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  } catch (e) {}

  function device() {
    return typeof sepzok !== 'undefined' && sepzok.device ? sepzok.device : null
  }
  function unlock() {
    sfx.unlock()
    var d = device()
    if (d) {
      d.keepAwake()
      d.vibrate(12)
    }
  }
  function buzz(p) {
    var d = device()
    if (d) d.vibrate(p == null ? 10 : p)
    else if (navigator.vibrate) {
      try { navigator.vibrate(p == null ? 10 : p) } catch (e) {}
    }
  }

  function loadStats() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY)
      if (!raw) return { wins: 0, losses: 0, kills: 0, bestGold: 0 }
      var o = JSON.parse(raw)
      return {
        wins: o.wins | 0,
        losses: o.losses | 0,
        kills: o.kills | 0,
        bestGold: o.bestGold | 0,
      }
    } catch (e) {
      return { wins: 0, losses: 0, kills: 0, bestGold: 0 }
    }
  }
  function saveStats(s) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(s))
    } catch (e) {}
  }
  var stats = loadStats()

  var toastTimer = null
  function toast(msg) {
    if (!toastEl) return
    toastEl.hidden = false
    toastEl.textContent = msg
    toastEl.classList.add('is-on')
    if (toastTimer) clearTimeout(toastTimer)
    toastTimer = setTimeout(function () {
      toastEl.classList.remove('is-on')
      setTimeout(function () { toastEl.hidden = true }, 220)
    }, 1600)
  }

  function feed(text) {
    if (!feedEl) return
    var line = document.createElement('div')
    line.className = 'line'
    line.textContent = text
    feedEl.insertBefore(line, feedEl.firstChild)
    while (feedEl.children.length > 6) feedEl.removeChild(feedEl.lastChild)
  }
  var castTimer = null
  function showCast(name) {
    if (!castBanner) return
    castBanner.hidden = false
    castBanner.textContent = name
    castBanner.classList.add('is-on')
    if (castTimer) clearTimeout(castTimer)
    castTimer = setTimeout(function () {
      castBanner.classList.remove('is-on')
      setTimeout(function () { castBanner.hidden = true }, 200)
    }, 720)
  }
  function flashHit(strong) {
    if (!hitFlash) return
    hitFlash.classList.remove('is-on')
    void hitFlash.offsetWidth
    hitFlash.classList.toggle('strong', !!strong)
    hitFlash.classList.add('is-on')
  }

  // ——— items ———
  var ITEMS = [
    { id: 'boots', name: '疾风靴', desc: '移动 +18%', cost: 350, move: 1.18 },
    { id: 'blade', name: '曦刃', desc: '攻击 +18', cost: 450, atk: 18 },
    { id: 'wand', name: '薄荷杖', desc: '法强 +22', cost: 480, ap: 22 },
    { id: 'mail', name: '苔甲', desc: '最大生命 +140', cost: 420, hp: 140 },
    { id: 'crystal', name: '回响晶', desc: '冷却 -12%', cost: 520, cdr: 0.88 },
    { id: 'serum', name: '泉愈剂', desc: '生命回复 +6/s', cost: 300, regen: 6 },
  ]

  // ——— three setup ———
  var canvasHost = document.createElement('div')
  canvasHost.className = 'canvas-host'
  root.insertBefore(canvasHost, root.firstChild)

  var renderer
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
  } catch (e) {
    return fail('WebGL 失败：' + (e && e.message ? e.message : e))
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, reducedMotion ? 1.25 : 1.85))
  PocketWebGLPretty.configureRenderer(renderer, { exposure: 1.1 })
  canvasHost.appendChild(renderer.domElement)

  var scene = new THREE.Scene()
  scene.fog = new THREE.Fog(0x1e2a38, 24, 80)

  var camera = new THREE.PerspectiveCamera(40, 1, 0.2, 200)
  camera.position.set(0, 36, 27)
  camera.lookAt(0, 0, 0)
  var camShake = 0
  var camPunch = 0

  scene.add(new THREE.HemisphereLight(0xb9e6ff, 0x3a4a38, 1.05))
  var sun = new THREE.DirectionalLight(0xfff2d0, 2.4)
  sun.position.set(-12, 28, 14)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.camera.left = -42
  sun.shadow.camera.right = 42
  sun.shadow.camera.top = 42
  sun.shadow.camera.bottom = -42
  sun.shadow.bias = -0.00025
  scene.add(sun)
  var rimLight = new THREE.DirectionalLight(0x8ef0d0, 0.38)
  rimLight.position.set(18, 10, -12)
  scene.add(rimLight)
  scene.background = new THREE.Color(0x11182f)
  try {
    PocketWebGLPretty.applySkyAndEnv(scene, renderer, {
      preset: 'court',
      fallbackProcedural: true,
    }).catch(function () {
      /* keep solid night fill if cube/IBL fails */
    })
  } catch (eSky) {
    /* sync throw path */
  }

  // ——— map ———
  var texLoader = new THREE.TextureLoader()
  var groundMat = new THREE.MeshStandardMaterial({ color: 0x4a6b52, roughness: 0.92, metalness: 0.02 })
  try {
    var grassMap = texLoader.load(PocketWebGLAssets.url('ground.grass.albedo'))
    grassMap.wrapS = grassMap.wrapT = THREE.RepeatWrapping
    grassMap.repeat.set(10, 10)
    groundMat.map = grassMap
    groundMat.color.setHex(0xffffff)
    try {
      var grassN = texLoader.load(PocketWebGLAssets.url('ground.grass.normal'))
      grassN.wrapS = grassN.wrapT = THREE.RepeatWrapping
      grassN.repeat.set(10, 10)
      groundMat.normalMap = grassN
      groundMat.normalScale = new THREE.Vector2(0.55, 0.55)
    } catch (eN) {}
  } catch (eG) {}
  var ground = new THREE.Mesh(new THREE.PlaneGeometry(MAP + 10, MAP + 10, 1, 1), groundMat)
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  scene.add(ground)
  var mapRim = new THREE.Mesh(
    new THREE.RingGeometry(MAP / 2 - 0.3, MAP / 2 + 1.6, 64),
    new THREE.MeshStandardMaterial({ color: 0x243028, roughness: 1, side: THREE.DoubleSide, flatShading: true }),
  )
  mapRim.rotation.x = -Math.PI / 2
  mapRim.position.y = 0.02
  scene.add(mapRim)

  var riverMat = new THREE.MeshStandardMaterial({
    color: 0x3a7a96, roughness: 0.22, metalness: 0.35, transparent: true, opacity: 0.9, flatShading: true,
  })
  try {
    var wMap = texLoader.load(PocketWebGLAssets.url('ground.grass.albedo'))
    wMap.wrapS = wMap.wrapT = THREE.RepeatWrapping
    wMap.repeat.set(5, 1.4)
    riverMat.map = wMap
    riverMat.color.setHex(0x8ec8e0)
  } catch (eW) {}
  var river = new THREE.Mesh(new THREE.PlaneGeometry(MAP * 1.25, 5.6), riverMat)
  river.rotation.x = -Math.PI / 2
  river.rotation.z = Math.PI / 4
  river.position.y = 0.05
  scene.add(river)
  var riverGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(MAP * 1.25, 6.5),
    new THREE.MeshBasicMaterial({ color: 0x8ef0d0, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide }),
  )
  riverGlow.rotation.x = -Math.PI / 2
  riverGlow.rotation.z = Math.PI / 4
  riverGlow.position.y = 0.06
  scene.add(riverGlow)

  function laneMesh(ax, az, bx, bz, color) {
    var dx = bx - ax
    var dz = bz - az
    var len = Math.hypot(dx, dz)
    var m = new THREE.Mesh(
      new THREE.PlaneGeometry(len, LANE_W),
      new THREE.MeshStandardMaterial({ color: color, roughness: 0.96, metalness: 0, flatShading: true }),
    )
    m.rotation.x = -Math.PI / 2
    m.position.set((ax + bx) / 2, 0.055, (az + bz) / 2)
    m.rotation.z = -Math.atan2(dz, dx)
    scene.add(m)
    var edge = new THREE.Mesh(
      new THREE.PlaneGeometry(len, 0.11),
      new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.2, depthWrite: false }),
    )
    edge.rotation.x = -Math.PI / 2
    edge.position.set((ax + bx) / 2, 0.07, (az + bz) / 2)
    edge.rotation.z = -Math.atan2(dz, dx)
    scene.add(edge)
  }
  // ally base SW (-), enemy NE (+)
  var allyBase = new THREE.Vector3(-18, 0, 18)
  var enemyBase = new THREE.Vector3(18, 0, -18)
  laneMesh(-18, 18, 18, -18, 0x4a6a52) // mid
  laneMesh(-22, 8, 8, -22, 0x45634d) // top-ish
  laneMesh(-8, 22, 22, -8, 0x45634d) // bot-ish

  function addBush(x, z) {
    var g = new THREE.Group()
    for (var i = 0; i < 5; i++) {
      var leaf = new THREE.Mesh(
        new THREE.SphereGeometry(0.48 + Math.random() * 0.28, 7, 5),
        new THREE.MeshStandardMaterial({
          color: i % 2 ? 0x2f6b45 : 0x3a7a50, roughness: 0.86, flatShading: true,
        }),
      )
      leaf.position.set((Math.random() - 0.5) * 1.2, 0.42 + Math.random() * 0.22, (Math.random() - 0.5) * 1.2)
      leaf.castShadow = true
      g.add(leaf)
    }
    g.position.set(x, 0, z)
    scene.add(g)
  }
  function addTree(x, z, scale) {
    scale = scale || 1
    var g = new THREE.Group()
    var trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14 * scale, 0.22 * scale, 1.2 * scale, 6),
      new THREE.MeshStandardMaterial({ color: 0x765940, roughness: 0.92, flatShading: true }),
    )
    trunk.position.y = 0.6 * scale
    trunk.castShadow = true
    g.add(trunk)
    var c1 = new THREE.Mesh(
      new THREE.ConeGeometry(0.85 * scale, 1.5 * scale, 7),
      new THREE.MeshStandardMaterial({ color: 0x2f6b45, roughness: 0.82, flatShading: true }),
    )
    c1.position.y = 1.55 * scale
    c1.castShadow = true
    g.add(c1)
    var c2 = new THREE.Mesh(
      new THREE.ConeGeometry(0.62 * scale, 1.15 * scale, 7),
      new THREE.MeshStandardMaterial({ color: 0x3a7d52, roughness: 0.8, flatShading: true }),
    )
    c2.position.y = 2.25 * scale
    g.add(c2)
    g.position.set(x, 0, z)
    scene.add(g)
  }
  ;[
    [-6, 2], [6, -2], [-2, -8], [8, 4], [-10, -4], [4, 10], [-14, 6], [12, -10], [0, 8], [-8, -10],
  ].forEach(function (p) { addBush(p[0], p[1]) })

  function addRock(x, z, s) {
    var m = new THREE.Mesh(
      new THREE.DodecahedronGeometry(s, 0),
      new THREE.MeshStandardMaterial({ color: 0x718477, roughness: 0.88, flatShading: true }),
    )
    m.position.set(x, s * 0.5, z)
    m.rotation.set(Math.random(), Math.random(), Math.random())
    m.castShadow = true
    m.receiveShadow = true
    scene.add(m)
  }
  ;[
    [-12, -2, 0.9], [10, 6, 1.1], [0, 0, 0.7], [-4, 12, 0.85], [14, -4, 1], [-16, -8, 0.7],
  ].forEach(function (p) { addRock(p[0], p[1], p[2]) })
  ;[
    [-9, 5, 1], [7, -7, 1.15], [-3, -12, 0.9], [11, 3, 1.05], [-15, -1, 0.85], [3, 14, 1.1], [16, 8, 0.95], [-7, 16, 1],
  ].forEach(function (p) { addTree(p[0], p[1], p[2]) })

  // bases pads
  function basePad(pos, color) {
    var pad = new THREE.Mesh(
      new THREE.CylinderGeometry(5.8, 6.1, 0.28, 28),
      new THREE.MeshStandardMaterial({ color: 0x2a3530, roughness: 0.85, flatShading: true }),
    )
    pad.position.set(pos.x, 0.12, pos.z)
    pad.receiveShadow = true
    scene.add(pad)
    var ring = new THREE.Mesh(
      new THREE.TorusGeometry(5.35, 0.09, 8, 48),
      new THREE.MeshStandardMaterial({
        color: color, emissive: color, emissiveIntensity: 0.55, roughness: 0.35, metalness: 0.25,
      }),
    )
    ring.rotation.x = Math.PI / 2
    ring.position.set(pos.x, 0.3, pos.z)
    scene.add(ring)
    for (var i = 0; i < 4; i++) {
      var ang = (i / 4) * Math.PI * 2 + 0.4
      var pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.22, 1.6, 6),
        new THREE.MeshStandardMaterial({
          color: color, emissive: color, emissiveIntensity: 0.28, roughness: 0.4, flatShading: true,
        }),
      )
      pillar.position.set(pos.x + Math.cos(ang) * 3.6, 0.9, pos.z + Math.sin(ang) * 3.6)
      pillar.castShadow = true
      scene.add(pillar)
      var gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.22, 0),
        new THREE.MeshStandardMaterial({
          color: color, emissive: color, emissiveIntensity: 0.65, roughness: 0.25, metalness: 0.35,
        }),
      )
      gem.position.set(pillar.position.x, 1.85, pillar.position.z)
      scene.add(gem)
    }
  }
  basePad(allyBase, 0x8ef0d0)
  basePad(enemyBase, 0xff8f70)

  // ambient prism petals
  var petals = []
  var petalGeo = new THREE.SphereGeometry(0.07, 5, 4)
  for (var pti = 0; pti < (reducedMotion ? 14 : 40); pti++) {
    var pcol = [0xffd166, 0x8ef0d0, 0xff8f70, 0xc5a7ff, 0xfff2cf][pti % 5]
    var petal = new THREE.Mesh(
      petalGeo,
      new THREE.MeshStandardMaterial({
        color: pcol, emissive: pcol, emissiveIntensity: 0.4, roughness: 0.35, transparent: true, opacity: 0.85,
      }),
    )
    petal.position.set((Math.random() - 0.5) * MAP, 1.2 + Math.random() * 9, (Math.random() - 0.5) * MAP)
    petal.userData.phase = Math.random() * Math.PI * 2
    petal.userData.speed = 0.35 + Math.random() * 0.75
    scene.add(petal)
    petals.push(petal)
  }

  // ——— entities ———
  var structures = []
  var heroes = []
  var minions = []
  var projectiles = []
  var vfx = []
  var floaters = []

  function makeHpBar(w) {
    var g = new THREE.Group()
    var bg = new THREE.Mesh(
      new THREE.PlaneGeometry(w, 0.14),
      new THREE.MeshBasicMaterial({ color: 0x1a1f1a, transparent: true, opacity: 0.75, depthWrite: false }),
    )
    var fg = new THREE.Mesh(
      new THREE.PlaneGeometry(w, 0.12),
      new THREE.MeshBasicMaterial({ color: 0x8ef0d0, depthWrite: false }),
    )
    fg.position.z = 0.01
    g.add(bg)
    g.add(fg)
    g.userData.fg = fg
    g.userData.w = w
    return g
  }

  function makeNameplate(text, color) {
    var c = document.createElement('canvas')
    c.width = 256
    c.height = 64
    var ctx = c.getContext('2d')
    ctx.clearRect(0, 0, 256, 64)
    ctx.font = 'bold 28px "Avenir Next", "PingFang SC", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillStyle = 'rgba(18,22,18,0.55)'
    var tw = ctx.measureText(text).width + 28
    ctx.beginPath()
    if (ctx.roundRect) ctx.roundRect(128 - tw / 2, 14, tw, 36, 12)
    else ctx.rect(128 - tw / 2, 14, tw, 36)
    ctx.fill()
    ctx.fillStyle = color || '#f2f1e8'
    ctx.fillText(text, 128, 40)
    var tex = new THREE.CanvasTexture(c)
    var spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }))
    spr.scale.set(2.4, 0.6, 1)
    return spr
  }

  function setHpBar(bar, ratio, enemy) {
    if (!bar) return
    ratio = Math.max(0, Math.min(1, ratio))
    bar.userData.fg.scale.x = Math.max(0.001, ratio)
    bar.userData.fg.position.x = (-bar.userData.w / 2) * (1 - ratio)
    bar.userData.fg.material.color.setHex(enemy ? 0xff8f70 : 0x8ef0d0)
  }

  function createStructure(opts) {
    var isNexus = opts.kind === 'nexus'
    var teamColor = opts.team === 'ally' ? 0x8ef0d0 : 0xff8f70
    var g = new THREE.Group()
    if (isNexus) {
      var core = new THREE.Mesh(
        new THREE.OctahedronGeometry(opts.r || 1.35, 0),
        new THREE.MeshStandardMaterial({
          color: teamColor, emissive: teamColor, emissiveIntensity: 0.7,
          roughness: 0.22, metalness: 0.4, flatShading: true,
        }),
      )
      core.position.y = 1.35
      core.castShadow = true
      g.add(core)
      var halo = new THREE.Mesh(
        new THREE.TorusGeometry(1.7, 0.08, 8, 40),
        new THREE.MeshStandardMaterial({
          color: teamColor, emissive: teamColor, emissiveIntensity: 0.55, roughness: 0.3, metalness: 0.3,
        }),
      )
      halo.rotation.x = Math.PI / 2
      halo.position.y = 1.35
      g.add(halo)
      for (var si = 0; si < 3; si++) {
        var shard = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.28, 0),
          new THREE.MeshStandardMaterial({
            color: 0xffd166, emissive: 0xffd166, emissiveIntensity: 0.5, roughness: 0.25, flatShading: true,
          }),
        )
        shard.userData.orbit = (si / 3) * Math.PI * 2
        shard.position.set(Math.cos(shard.userData.orbit) * 1.9, 1.35, Math.sin(shard.userData.orbit) * 1.9)
        g.add(shard)
      }
      g.userData.spin = true
    } else {
      var base = new THREE.Mesh(
        new THREE.CylinderGeometry(1.15, 1.35, 0.45, 8),
        new THREE.MeshStandardMaterial({ color: 0x4a554c, roughness: 0.9, flatShading: true }),
      )
      base.position.y = 0.22
      base.castShadow = true
      g.add(base)
      var shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.75, 2.1, 8),
        new THREE.MeshStandardMaterial({
          color: opts.team === 'ally' ? 0x9fe9d2 : 0xffa08c,
          emissive: opts.team === 'ally' ? 0x1a4a3a : 0x4a2018,
          emissiveIntensity: 0.3, roughness: 0.4, metalness: 0.2, flatShading: true,
        }),
      )
      shaft.position.y = 1.35
      shaft.castShadow = true
      g.add(shaft)
      var top = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.55, 0),
        new THREE.MeshStandardMaterial({
          color: teamColor, emissive: teamColor, emissiveIntensity: 0.6, roughness: 0.25, metalness: 0.35, flatShading: true,
        }),
      )
      top.position.y = 2.55
      g.add(top)
      var ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.85, 0.05, 6, 24),
        new THREE.MeshBasicMaterial({ color: teamColor, transparent: true, opacity: 0.55 }),
      )
      ring.rotation.x = Math.PI / 2
      ring.position.y = 2.55
      g.add(ring)
    }
    g.position.set(opts.x, 0, opts.z)
    scene.add(g)
    var bar = makeHpBar(isNexus ? 2.2 : 1.6)
    bar.position.set(opts.x, isNexus ? 3.2 : 3.0, opts.z)
    scene.add(bar)
    var s = {
      id: opts.id,
      kind: opts.kind,
      team: opts.team,
      lane: opts.lane,
      x: opts.x,
      z: opts.z,
      r: opts.r || (isNexus ? 1.5 : 1.1),
      hp: opts.hp,
      maxHp: opts.hp,
      atk: opts.atk || 28,
      range: opts.range || 7.5,
      alive: true,
      mesh: g,
      bar: bar,
      cd: 0,
      aggro: null,
    }
    structures.push(s)
    return s
  }

  // lane tower placements (outer then inner), then nexus
  function placeLaneTowers(lane, allyA, allyB, enemyA, enemyB) {
    createStructure({
      id: 'a-' + lane + '-o', kind: 'tower', team: 'ally', lane: lane,
      x: allyA.x, z: allyA.z, hp: 1200, atk: 36, range: 8,
    })
    createStructure({
      id: 'a-' + lane + '-i', kind: 'tower', team: 'ally', lane: lane,
      x: allyB.x, z: allyB.z, hp: 1500, atk: 42, range: 8.2,
    })
    createStructure({
      id: 'e-' + lane + '-o', kind: 'tower', team: 'enemy', lane: lane,
      x: enemyA.x, z: enemyA.z, hp: 1200, atk: 36, range: 8,
    })
    createStructure({
      id: 'e-' + lane + '-i', kind: 'tower', team: 'enemy', lane: lane,
      x: enemyB.x, z: enemyB.z, hp: 1500, atk: 42, range: 8.2,
    })
  }
  placeLaneTowers(
    'mid',
    { x: -10, z: 10 }, { x: -14, z: 14 },
    { x: 10, z: -10 }, { x: 14, z: -14 },
  )
  placeLaneTowers(
    'top',
    { x: -20, z: 4 }, { x: -20, z: 12 },
    { x: 4, z: -20 }, { x: 12, z: -20 },
  )
  placeLaneTowers(
    'bot',
    { x: -4, z: 20 }, { x: -12, z: 20 },
    { x: 20, z: -4 }, { x: 20, z: -12 },
  )
  var allyNexus = createStructure({
    id: 'a-nexus', kind: 'nexus', team: 'ally', lane: 'base',
    x: allyBase.x, z: allyBase.z, hp: 2200, atk: 48, range: 7, r: 1.45,
  })
  var enemyNexus = createStructure({
    id: 'e-nexus', kind: 'nexus', team: 'enemy', lane: 'base',
    x: enemyBase.x, z: enemyBase.z, hp: 2200, atk: 48, range: 7, r: 1.45,
  })

  function heroColors(team, accent) {
    return {
      body: team === 'ally' ? 0xe8f6ef : 0xffd0c4,
      accent: accent,
      visor: 0x2d3a45,
    }
  }

  function createHero(opts) {
    if (typeof PocketWebGLCharacter === 'undefined') {
      throw new Error('PocketWebGLCharacter 未加载')
    }
    var c = heroColors(opts.team, opts.accent)
    var kit = PocketWebGLCharacter.createHero({
      color: c.body,
      accent: opts.accent,
      look: opts.look || 'adventurer',
      variant: opts.variant || 'default',
    })
    var mesh = kit.root
    mesh.position.set(opts.x, 0, opts.z)
    var aura = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.78, 28),
      new THREE.MeshBasicMaterial({
        color: opts.accent,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    )
    aura.rotation.x = -Math.PI / 2
    aura.position.y = 0.06
    mesh.add(aura)
    var sel = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.7, 28),
      new THREE.MeshBasicMaterial({
        color: 0xfff3c4,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    )
    sel.rotation.x = -Math.PI / 2
    sel.position.y = 0.05
    mesh.add(sel)
    mesh.userData.sel = sel
    mesh.userData.aura = aura
    scene.add(mesh)
    var bar = makeHpBar(1.4)
    bar.position.set(opts.x, 2.15, opts.z)
    scene.add(bar)
    var plate = makeNameplate(opts.name, opts.team === 'ally' ? '#8ef0d0' : '#ff8f70')
    plate.position.set(opts.x, 2.55, opts.z)
    scene.add(plate)
    var h = {
      id: opts.id,
      name: opts.name,
      team: opts.team,
      isPlayer: !!opts.isPlayer,
      x: opts.x,
      z: opts.z,
      r: 0.55,
      facing: opts.team === 'ally' ? -Math.PI / 4 : (Math.PI * 3) / 4,
      hp: opts.hp,
      maxHp: opts.hp,
      mp: opts.mp,
      maxMp: opts.mp,
      atk: opts.atk,
      ap: opts.ap || 0,
      range: opts.range || 3.2,
      move: opts.move || 5.4,
      level: 1,
      xp: 0,
      xpTo: 120,
      gold: opts.gold || 0,
      alive: true,
      respawn: 0,
      shield: 0,
      shieldT: 0,
      slow: 0,
      atkCd: 0,
      aiLane: opts.aiLane || 'mid',
      aiState: 'lane',
      aiTimer: 0,
      items: [],
      cds: { q: 0, w: 0, e: 0, r: 0 },
      baseCds: { q: 7, w: 9, e: 12, r: 55 },
      costs: { q: 45, w: 55, e: 40, r: 100 },
      kit: kit,
      mesh: mesh,
      bar: bar,
      plate: plate,
      kills: 0,
      deaths: 0,
      assists: 0,
      regen: 1.2,
      cdr: 1,
      moving: false,
    }
    heroes.push(h)
    return h
  }

  var player = createHero({
    id: 'p1', name: '曦卫', team: 'ally', isPlayer: true,
    x: allyBase.x + 2, z: allyBase.z - 2,
    hp: 620, mp: 320, atk: 62, ap: 18, range: 3.4, move: 5.6, gold: 500, accent: 0x8ef0d0,
    look: 'tank', variant: 'heavy',
  })
  createHero({
    id: 'a2', name: '苔行', team: 'ally',
    x: allyBase.x - 1.5, z: allyBase.z + 1.2,
    hp: 580, mp: 280, atk: 58, ap: 12, range: 3.1, move: 5.3, gold: 500, accent: 0xffd166, aiLane: 'top',
    look: 'scout', variant: 'slim',
  })
  createHero({
    id: 'e1', name: '赤棘', team: 'enemy',
    x: enemyBase.x - 2, z: enemyBase.z + 2,
    hp: 600, mp: 300, atk: 60, ap: 16, range: 3.2, move: 5.4, gold: 500, accent: 0xff8f70, aiLane: 'mid',
    look: 'runner', variant: 'default',
  })
  createHero({
    id: 'e2', name: '雾鸦', team: 'enemy',
    x: enemyBase.x + 1.5, z: enemyBase.z - 1.2,
    hp: 560, mp: 340, atk: 55, ap: 24, range: 3.5, move: 5.5, gold: 500, accent: 0xc5a7ff, aiLane: 'bot',
    look: 'mage', variant: 'slim',
  })

  function createMinion(team, lane, x, z) {
    var mg = new THREE.Group()
    var body = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.55, 0.5),
      new THREE.MeshStandardMaterial({
        color: team === 'ally' ? 0xb8e8d8 : 0xffb2a0,
        roughness: 0.65, flatShading: true,
      }),
    )
    body.position.y = 0.4
    body.castShadow = true
    mg.add(body)
    var helm = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.22, 0.38),
      new THREE.MeshStandardMaterial({
        color: team === 'ally' ? 0x8ef0d0 : 0xff8f70,
        emissive: team === 'ally' ? 0x8ef0d0 : 0xff8f70,
        emissiveIntensity: 0.2, roughness: 0.45, flatShading: true,
      }),
    )
    helm.position.y = 0.78
    mg.add(helm)
    mg.position.set(x, 0, z)
    scene.add(mg)
    var mesh = mg
    var bar = makeHpBar(0.8)
    bar.position.set(x, 1.05, z)
    scene.add(bar)
    var m = {
      id: 'm' + Math.random().toString(36).slice(2, 7),
      team: team,
      lane: lane,
      kind: 'minion',
      x: x,
      z: z,
      r: 0.4,
      hp: 220,
      maxHp: 220,
      atk: 18,
      range: 1.8,
      move: 3.4,
      alive: true,
      atkCd: 0,
      mesh: mesh,
      bar: bar,
      gold: 22,
      xp: 28,
    }
    minions.push(m)
    return m
  }

  var lanePaths = {
    mid: {
      ally: [new THREE.Vector3(-16, 0, 16), new THREE.Vector3(0, 0, 0), new THREE.Vector3(16, 0, -16)],
      enemy: [new THREE.Vector3(16, 0, -16), new THREE.Vector3(0, 0, 0), new THREE.Vector3(-16, 0, 16)],
    },
    top: {
      ally: [new THREE.Vector3(-20, 0, 14), new THREE.Vector3(-20, 0, -6), new THREE.Vector3(10, 0, -20)],
      enemy: [new THREE.Vector3(10, 0, -20), new THREE.Vector3(-6, 0, -20), new THREE.Vector3(-20, 0, 14)],
    },
    bot: {
      ally: [new THREE.Vector3(-14, 0, 20), new THREE.Vector3(6, 0, 20), new THREE.Vector3(20, 0, -10)],
      enemy: [new THREE.Vector3(20, 0, -10), new THREE.Vector3(20, 0, 6), new THREE.Vector3(-14, 0, 20)],
    },
  }

  function spawnWave() {
    ;['mid', 'top', 'bot'].forEach(function (lane) {
      var ap = lanePaths[lane].ally[0]
      var ep = lanePaths[lane].enemy[0]
      for (var i = 0; i < 3; i++) {
        createMinion('ally', lane, ap.x + (i - 1) * 0.7, ap.z + (i - 1) * 0.35)
        createMinion('enemy', lane, ep.x + (i - 1) * 0.7, ep.z + (i - 1) * 0.35)
      }
    })
    feed('兵线推进')
    sfx.play('sfx.step')
  }

  // ——— combat helpers ———
  function dist2(a, b) {
    var dx = a.x - b.x
    var dz = a.z - b.z
    return Math.hypot(dx, dz)
  }
  function livingUnits() {
    return heroes.filter(function (h) { return h.alive }).concat(minions.filter(function (m) { return m.alive }))
  }
  function livingStructures(team) {
    return structures.filter(function (s) { return s.alive && (!team || s.team === team) })
  }
  function enemiesOf(unit) {
    var t = unit.team === 'ally' ? 'enemy' : 'ally'
    return livingUnits()
      .filter(function (u) { return u.team === t })
      .concat(livingStructures(t))
  }
  function nearestEnemy(unit, maxR) {
    var best = null
    var bestD = maxR == null ? 1e9 : maxR
    enemiesOf(unit).forEach(function (e) {
      var d = dist2(unit, e)
      if (d < bestD) {
        bestD = d
        best = e
      }
    })
    return best
  }
  function inFountain(h) {
    var b = h.team === 'ally' ? allyBase : enemyBase
    return dist2(h, { x: b.x, z: b.z }) < 6.2
  }

  function addFloater(x, z, text, color) {
    floaters.push({ x: x, z: z, y: 1.6, text: text, color: color || '#ffd166', t: 0.9 })
  }

  function spawnVfx(kind, x, z, color, life) {
    var mesh
    if (kind === 'ring') {
      mesh = new THREE.Mesh(
        new THREE.RingGeometry(0.18, 0.62, 28),
        new THREE.MeshBasicMaterial({
          color: color,
          transparent: true,
          opacity: 0.9,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      )
      mesh.rotation.x = -Math.PI / 2
    } else {
      var g = new THREE.Group()
      var core = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 8, 6),
        new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.95, depthWrite: false }),
      )
      g.add(core)
      var halo = new THREE.Mesh(
        new THREE.RingGeometry(0.28, 0.5, 18),
        new THREE.MeshBasicMaterial({
          color: color, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false,
        }),
      )
      halo.rotation.x = -Math.PI / 2
      g.add(halo)
      mesh = g
    }
    mesh.position.set(x, kind === 'ring' ? 0.12 : 1.15, z)
    scene.add(mesh)
    vfx.push({ mesh: mesh, t: life || 0.45, kind: kind, max: life || 0.45 })
  }

  function grantKillRewards(killer, victim) {
    if (!killer) return
    var gold = victim.kind === 'minion' ? victim.gold || 22 : 180 + victim.level * 12
    var xp = victim.kind === 'minion' ? victim.xp || 28 : 140 + victim.level * 20
    killer.gold += gold
    gainXp(killer, xp)
    if (killer.isPlayer) {
      addFloater(victim.x, victim.z, '+' + gold, '#ffd166')
      buzz(8)
      sfx.play('sfx.pickup')
      // Wave4: new sfx + character clip live calls
      try {
        sfx.play('sfx.heal', 0.45)
      } catch (e) {
        /* older pack */
      }
      if (
        typeof PocketWebGLCharacter !== 'undefined' &&
        typeof PocketWebGLCharacter.createHero === 'function'
      ) {
        // One-shot pose flash near victim (proves clip API is wired)
        var flash = PocketWebGLCharacter.createHero({
          color: 0x8ef0d0,
          accent: 0xffd166,
          variant: 'slim',
          look: 'runner',
        })
        flash.root.position.set(victim.x, 0, victim.z)
        flash.root.scale.setScalar(0.55)
        if (typeof flash.setClip === 'function') flash.setClip('attack')
        scene.add(flash.root)
        setTimeout(function () {
          scene.remove(flash.root)
        }, 500)
      }
    }
    // assist nearby allies
    heroes.forEach(function (h) {
      if (h === killer || h.team !== killer.team || !h.alive) return
      if (dist2(h, victim) < 10) {
        h.gold += Math.floor(gold * 0.35)
        gainXp(h, Math.floor(xp * 0.45))
        h.assists++
      }
    })
  }

  function gainXp(h, amount) {
    h.xp += amount
    while (h.xp >= h.xpTo && h.level < 10) {
      h.xp -= h.xpTo
      h.level++
      h.xpTo = Math.floor(120 + h.level * 55)
      h.maxHp += 55
      h.hp = Math.min(h.maxHp, h.hp + 55)
      h.maxMp += 25
      h.mp = Math.min(h.maxMp, h.mp + 25)
      h.atk += 4
      h.ap += 3
      if (h.isPlayer) {
        toast('升级 Lv ' + h.level)
        feed('曦卫升至 ' + h.level + ' 级')
        sfx.play('sfx.win')
      }
    }
  }

  function killUnit(victim, killer) {
    if (!victim.alive) return
    victim.alive = false
    victim.hp = 0
    if (victim.bar) victim.bar.visible = false
    if (victim.plate) victim.plate.visible = false
    if (victim.mesh) {
      victim._fade = 0.45
      victim.mesh.visible = true
    } else {
      if (victim.mesh) victim.mesh.visible = false
    }
    spawnVfx('ring', victim.x, victim.z, victim.team === 'ally' ? 0x8ef0d0 : 0xff8f70, 0.7)
    spawnVfx('burst', victim.x, victim.z, 0xffd166, 0.4)

    if (victim.kind === 'tower' || victim.kind === 'nexus') {
      feed((victim.team === 'ally' ? '己方' : '敌方') + (victim.kind === 'nexus' ? '主晶被摧毁' : '防御塔倒塌'))
      sfx.play('sfx.lose')
      buzz([12, 30, 18])
      if (victim.kind === 'nexus') endMatch(victim.team !== 'ally')
      return
    }

    if (victim.kind === 'minion') {
      grantKillRewards(killer, victim)
      return
    }

    // hero
    victim.deaths++
    if (killer && killer.team !== victim.team) {
      killer.kills++
      grantKillRewards(killer, victim)
      feed((killer.name || '英雄') + ' 击败 ' + (victim.name || '英雄'))
      if (killer.isPlayer || victim.isPlayer) {
        buzz([10, 30, 16])
        camShake = Math.max(camShake, 0.35)
        if (killer.isPlayer) showCast('击败')
        var pill = document.querySelector('.score-pill')
        if (pill) {
          pill.classList.remove('pulse')
          void pill.offsetWidth
          pill.classList.add('pulse')
        }
      }
    } else {
      feed((victim.name || '英雄') + ' 阵亡')
    }
    victim.respawn = Math.min(28, 8 + victim.level * 1.6 + matchTime * 0.015)
    if (victim.isPlayer) toast('阵亡 · ' + victim.respawn.toFixed(0) + 's 复活')
  }

  function dealDamage(target, amount, source, opts) {
    if (!target || !target.alive) return
    opts = opts || {}
    var dmg = amount
    if (target.shield > 0) {
      var absorb = Math.min(target.shield, dmg)
      target.shield -= absorb
      dmg -= absorb
    }
    if (dmg <= 0) return
    // tower armor vs minions slightly less
    if (target.kind === 'tower' || target.kind === 'nexus') dmg *= 0.92
    target.hp -= dmg
    addFloater(target.x, target.z, Math.round(dmg), opts.ap ? '#c5a7ff' : '#ffd166')
    if (target.isPlayer) {
      buzz(6)
      flashHit(false)
      camShake = Math.max(camShake, 0.12)
    }
    if (source && source.isPlayer) camShake = Math.max(camShake, 0.06)
    if (target.hp <= 0) killUnit(target, source)
  }

  function canAttackStructure(attacker, s) {
    if (!s.alive) return false
    // must clear outer before inner of same lane for towers; nexus needs any inner down or all outers
    if (s.kind === 'nexus') {
      var inners = structures.filter(function (t) {
        return t.alive && t.team === s.team && t.kind === 'tower' && String(t.id).indexOf('-i') >= 0
      })
      return inners.length === 0
    }
    if (s.kind === 'tower' && String(s.id).indexOf('-i') >= 0) {
      var outer = structures.find(function (t) {
        return t.team === s.team && t.lane === s.lane && String(t.id).indexOf('-o') >= 0
      })
      return !outer || !outer.alive
    }
    return true
  }

  function tryBasicAttack(attacker, target) {
    if (!attacker.alive || attacker.atkCd > 0) return false
    if (!target || !target.alive) return false
    if ((target.kind === 'tower' || target.kind === 'nexus') && !canAttackStructure(attacker, target)) return false
    var d = dist2(attacker, target)
    if (d > attacker.range + (target.r || 0.5)) return false
    attacker.atkCd = 0.85
    attacker.facing = Math.atan2(target.x - attacker.x, target.z - attacker.z)
    dealDamage(target, attacker.atk, attacker, {})
    spawnVfx('burst', (attacker.x + target.x) / 2, (attacker.z + target.z) / 2, 0xffd166, 0.25)
    if (attacker.isPlayer) sfx.play('sfx.step')
    return true
  }

  function castSkill(hero, key, aim) {
    if (!hero.alive) return false
    if (hero.cds[key] > 0) return false
    var cost = hero.costs[key]
    if (hero.mp < cost) {
      if (hero.isPlayer) toast('法力不足')
      return false
    }
    hero.mp -= cost
    hero.cds[key] = hero.baseCds[key] * hero.cdr
    var ap = hero.ap
    var atk = hero.atk
    if (key === 'q') {
      var ang = aim ? Math.atan2(aim.x - hero.x, aim.z - hero.z) : hero.facing
      var ox = hero.x, oz = hero.z
      var dist = 4.2
      hero.x += Math.sin(ang) * dist
      hero.z += Math.cos(ang) * dist
      clampPos(hero)
      hero.facing = ang
      enemiesOf(hero).forEach(function (e) {
        if (dist2(hero, e) < 2.4) dealDamage(e, 55 + atk * 0.45 + ap * 0.2, hero, {})
      })
      spawnVfx('ring', hero.x, hero.z, 0x8ef0d0, 0.45)
      spawnVfx('ring', ox, oz, 0xffd166, 0.3)
      spawnVfx('burst', (ox + hero.x) / 2, (oz + hero.z) / 2, 0x8ef0d0, 0.35)
      if (hero.isPlayer) {
        buzz(14)
        sfx.play('sfx.pickup')
        showCast('流光斩')
        camShake = Math.max(camShake, 0.18)
      }
    } else if (key === 'w') {
      var dir = aim
        ? { x: aim.x - hero.x, z: aim.z - hero.z }
        : { x: Math.sin(hero.facing), z: Math.cos(hero.facing) }
      var len = Math.hypot(dir.x, dir.z) || 1
      dir.x /= len
      dir.z /= len
      var orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 10, 8),
        new THREE.MeshStandardMaterial({
          color: 0x8ef0d0,
          emissive: 0x8ef0d0,
          emissiveIntensity: 0.5,
          roughness: 0.25,
        }),
      )
      orb.position.set(hero.x, 1.1, hero.z)
      scene.add(orb)
      projectiles.push({
        mesh: orb,
        x: hero.x,
        z: hero.z,
        vx: dir.x * 14,
        vz: dir.z * 14,
        life: 0.9,
        team: hero.team,
        owner: hero,
        r: 0.45,
        dmg: 40 + ap * 0.7,
        slow: 1.6,
      })
      if (hero.isPlayer) {
        sfx.play('sfx.step')
        showCast('薄荷缚')
      }
    } else if (key === 'e') {
      hero.shield = 90 + ap * 0.8 + hero.level * 8
      hero.shieldT = 3.2
      spawnVfx('ring', hero.x, hero.z, 0xffd166, 0.65)
      spawnVfx('burst', hero.x, hero.z, 0xfff3c4, 0.4)
      if (hero.isPlayer) {
        toast('护障展开')
        showCast('护障')
        buzz(10)
      }
    } else if (key === 'r') {
      var tx = aim ? aim.x : hero.x + Math.sin(hero.facing) * 5
      var tz = aim ? aim.z : hero.z + Math.cos(hero.facing) * 5
      spawnVfx('ring', tx, tz, 0xc5a7ff, 0.85)
      spawnVfx('ring', tx, tz, 0xffd166, 0.55)
      spawnVfx('burst', tx, tz, 0xc5a7ff, 0.5)
      enemiesOf(hero).forEach(function (e) {
        if (dist2({ x: tx, z: tz }, e) < 4.2) dealDamage(e, 120 + ap * 1.1 + atk * 0.25, hero, { ap: true })
      })
      if (hero.isPlayer) {
        buzz([16, 40, 16])
        sfx.play('sfx.win')
        toast('棱光陨')
        showCast('棱光陨')
        camShake = Math.max(camShake, 0.55)
        camPunch = 0.22
        flashHit(true)
      }
    }
    syncAbilityCds()
    return true
  }

  function clampPos(u) {
    var lim = MAP / 2 - 1.2
    u.x = Math.max(-lim, Math.min(lim, u.x))
    u.z = Math.max(-lim, Math.min(lim, u.z))
  }

  function applyItem(h, item) {
    if (item.move) h.move *= item.move
    if (item.atk) h.atk += item.atk
    if (item.ap) h.ap += item.ap
    if (item.hp) {
      h.maxHp += item.hp
      h.hp += item.hp
    }
    if (item.cdr) h.cdr *= item.cdr
    if (item.regen) h.regen += item.regen
    h.items.push(item.id)
  }

  function buyItem(item) {
    if (!player.alive) return toast('阵亡中无法购买')
    if (!inFountain(player) && matchTime > 1) return toast('请回到泉水购买')
    if (player.items.indexOf(item.id) >= 0) return toast('已拥有')
    if (player.gold < item.cost) return toast('金币不足')
    player.gold -= item.cost
    applyItem(player, item)
    toast('购入 ' + item.name)
    sfx.play('sfx.pickup')
    buzz(10)
    renderShop()
    syncHud()
  }

  function renderShop() {
    if (!shopList) return
    shopList.innerHTML = ''
    var accents = {
      boots: '#8ef0d0', blade: '#ff8f70', wand: '#c5a7ff',
      mail: '#98a098', crystal: '#ffd166', serum: '#8fd7ef',
    }
    ITEMS.forEach(function (item) {
      var btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'shop-item'
      var owned = player.items.indexOf(item.id) >= 0
      btn.disabled = owned || player.gold < item.cost
      var accent = accents[item.id] || '#ffd166'
      btn.innerHTML =
        '<div class="shop-ico" style="--ico:' + accent + '" aria-hidden="true"></div>' +
        '<div><strong>' +
        item.name +
        (owned ? ' · 已拥有' : '') +
        '</strong><span>' +
        item.desc +
        '</span></div><em>◈ ' +
        item.cost +
        '</em>'
      btn.onclick = function () { buyItem(item) }
      shopList.appendChild(btn)
    })
    if (shopGold) shopGold.textContent = '◈ ' + Math.floor(player.gold)
    if (shopOwned) shopOwned.textContent = '已购 ' + player.items.length
  }

  // ——— AI ———
  function laneTarget(hero) {
    var path = lanePaths[hero.aiLane] || lanePaths.mid
    var pts = hero.team === 'ally' ? path.ally : path.enemy
    // push toward enemy nexus along path
    var goal = hero.team === 'ally' ? enemyBase : allyBase
    // prefer fighting nearby enemies
    var foe = nearestEnemy(hero, 9)
    if (foe) return foe
    // otherwise next path point beyond current
    var best = pts[pts.length - 1]
    for (var i = 0; i < pts.length; i++) {
      if (dist2(hero, pts[i]) > 3.5) {
        best = pts[i]
        break
      }
    }
    // structure in way
    var structs = livingStructures(hero.team === 'ally' ? 'enemy' : 'ally')
      .filter(function (s) { return canAttackStructure(hero, s) })
      .sort(function (a, b) { return dist2(hero, a) - dist2(hero, b) })
    if (structs[0] && dist2(hero, structs[0]) < 14) return structs[0]
    return { x: best.x, z: best.z, alive: true, r: 0.2, dummy: true }
  }

  function updateHeroAi(h, dt) {
    if (!h.alive || h.isPlayer) return
    h.aiTimer -= dt
    var target = laneTarget(h)
    if (!target) return
    var d = dist2(h, target)
    // low hp retreat
    if (h.hp / h.maxHp < 0.28 && !inFountain(h)) {
      var home = h.team === 'ally' ? allyBase : enemyBase
      moveToward(h, home.x, home.z, h.move * dt)
      if (h.cds.e <= 0 && h.mp >= h.costs.e) castSkill(h, 'e')
      return
    }
    if (!target.dummy && d <= h.range + (target.r || 0.5)) {
      tryBasicAttack(h, target)
      if (h.aiTimer <= 0) {
        h.aiTimer = 0.6 + Math.random() * 0.8
        if (d < 5 && h.cds.q <= 0 && h.mp >= h.costs.q) castSkill(h, 'q', target)
        else if (d < 8 && h.cds.w <= 0 && h.mp >= h.costs.w) castSkill(h, 'w', target)
        else if (h.hp / h.maxHp < 0.5 && h.cds.e <= 0) castSkill(h, 'e')
        else if (d < 6 && h.cds.r <= 0 && h.mp >= h.costs.r && (target.maxHp || 0) > 200)
          castSkill(h, 'r', target)
      }
    } else {
      moveToward(h, target.x, target.z, h.move * (h.slow > 0 ? 0.65 : 1) * dt)
    }
  }

  function moveToward(u, x, z, step) {
    var dx = x - u.x
    var dz = z - u.z
    var d = Math.hypot(dx, dz) || 1
    if (d < 0.05) return
    var sp = Math.min(step, d)
    u.x += (dx / d) * sp
    u.z += (dz / d) * sp
    u.facing = Math.atan2(dx, dz)
    clampPos(u)
  }

  function updateMinion(m, dt) {
    if (!m.alive) return
    var path = lanePaths[m.lane]
    var pts = m.team === 'ally' ? path.ally : path.enemy
    var foe = nearestEnemy(m, 4.5)
    var foeOk =
      foe &&
      (!(foe.kind === 'tower' || foe.kind === 'nexus') || canAttackStructure(m, foe))
    if (foeOk) {
      if (dist2(m, foe) <= m.range + (foe.r || 0.4)) {
        if (m.atkCd <= 0) {
          m.atkCd = 1.05
          dealDamage(foe, m.atk, m, {})
        }
      } else if (foe) {
        moveToward(m, foe.x, foe.z, m.move * dt)
      }
      return
    }
    var dest = pts[pts.length - 1]
    for (var i = 0; i < pts.length; i++) {
      if (dist2(m, pts[i]) > 2.2) {
        dest = pts[i]
        break
      }
    }
    // attack blocking tower
    var block = livingStructures(m.team === 'ally' ? 'enemy' : 'ally')
      .filter(function (s) { return canAttackStructure(m, s) && dist2(m, s) < 10 })
      .sort(function (a, b) { return dist2(m, a) - dist2(m, b) })[0]
    if (block) {
      if (dist2(m, block) <= m.range + block.r) {
        if (m.atkCd <= 0) {
          m.atkCd = 1.1
          dealDamage(block, m.atk, m, {})
        }
      } else moveToward(m, block.x, block.z, m.move * dt)
      return
    }
    moveToward(m, dest.x, dest.z, m.move * dt)
  }

  function updateStructures(dt) {
    structures.forEach(function (s) {
      if (!s.alive) return
      s.cd = Math.max(0, s.cd - dt)
      setHpBar(s.bar, s.hp / s.maxHp, s.team === 'enemy')
      s.bar.position.set(s.x, s.kind === 'nexus' ? 3.2 : 3.0, s.z)
      s.bar.quaternion.copy(camera.quaternion)
      if (s.cd > 0) return
      var foes = livingUnits().filter(function (u) { return u.team !== s.team && dist2(s, u) <= s.range })
      if (!foes.length) return
      foes.sort(function (a, b) { return dist2(s, a) - dist2(s, b) })
      var t = foes[0]
      s.cd = 0.9
      dealDamage(t, s.atk, s, {})
      spawnVfx('burst', t.x, t.z, s.team === 'ally' ? 0x8ef0d0 : 0xff8f70, 0.28)
      spawnVfx('ring', t.x, t.z, s.team === 'ally' ? 0x8ef0d0 : 0xff8f70, 0.22)
      // laser hint
      var beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.04, Math.max(0.2, dist2(s, t)), 5),
        new THREE.MeshBasicMaterial({
          color: s.team === 'ally' ? 0x8ef0d0 : 0xff8f70,
          transparent: true, opacity: 0.55, depthWrite: false,
        }),
      )
      beam.position.set((s.x + t.x) / 2, 1.4, (s.z + t.z) / 2)
      beam.lookAt(t.x, 1.4, t.z)
      beam.rotateX(Math.PI / 2)
      scene.add(beam)
      vfx.push({ mesh: beam, t: 0.12, max: 0.12, kind: 'burst' })
    })
  }

  // ——— input ———
  var moveAxis = { x: 0, z: 0 }
  var joyTouch = null
  var aimPoint = null
  var atkLock = false
  var paused = false
  var started = false
  var matchOver = false
  var matchTime = 0
  var waveTimer = 0
  var goldTick = 0
  var teamKills = { ally: 0, enemy: 0 }

  function syncAbilityCds() {
    ;['q', 'w', 'e', 'r'].forEach(function (k) {
      var btn = document.getElementById('btn-' + k)
      if (!btn) return
      var cdEl = btn.querySelector('.cd')
      var cd = player.cds[k]
      var max = player.baseCds[k] * player.cdr
      var pct = cd > 0.05 ? Math.min(100, (cd / Math.max(0.01, max)) * 100) : 0
      if (cdRing[k]) cdRing[k].style.setProperty('--cd-pct', String(pct))
      if (cd > 0.05) {
        btn.disabled = true
        btn.classList.remove('ready')
        if (cdEl) {
          cdEl.hidden = false
          cdEl.textContent = Math.ceil(cd)
        }
      } else {
        btn.disabled = false
        btn.classList.add('ready')
        if (cdEl) cdEl.hidden = true
      }
    })
  }

  function syncHud() {
    if (clockEl) {
      var m = Math.floor(matchTime / 60)
      var s = Math.floor(matchTime % 60)
      clockEl.textContent = (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s
    }
    if (killsAllyEl) killsAllyEl.textContent = String(teamKills.ally)
    if (killsEnemyEl) killsEnemyEl.textContent = String(teamKills.enemy)
    // recount from heroes
    teamKills.ally = heroes.filter(function (h) { return h.team === 'ally' }).reduce(function (a, h) { return a + h.kills }, 0)
    teamKills.enemy = heroes.filter(function (h) { return h.team === 'enemy' }).reduce(function (a, h) { return a + h.kills }, 0)
    if (killsAllyEl) killsAllyEl.textContent = String(teamKills.ally)
    if (killsEnemyEl) killsEnemyEl.textContent = String(teamKills.enemy)
    if (goldEl) goldEl.textContent = '◈ ' + Math.floor(player.gold)
    if (levelEl) levelEl.textContent = 'Lv ' + player.level
    if (kdaEl) kdaEl.textContent = player.kills + ' / ' + player.deaths + ' / ' + player.assists
    if (hpFill) hpFill.style.transform = 'scaleX(' + Math.max(0, player.hp / player.maxHp) + ')'
    if (mpFill) mpFill.style.transform = 'scaleX(' + Math.max(0, player.mp / player.maxMp) + ')'
    if (xpFill) xpFill.style.transform = 'scaleX(' + Math.max(0, player.xp / player.xpTo) + ')'
    if (hpText) hpText.textContent = String(Math.max(0, Math.round(player.hp)))
    if (mpText) mpText.textContent = String(Math.max(0, Math.round(player.mp)))
    syncAbilityCds()
    var tgt = nearestEnemy(player, player.range + 1.2)
    if (targetChip) {
      if (tgt && !tgt.dummy) {
        targetChip.hidden = false
        targetChip.textContent = '目标 · ' + (tgt.name || tgt.kind || '单位')
      } else targetChip.hidden = true
    }
  }

  function drawMinimap() {
    if (!mmCtx || !minimap) return
    var w = minimap.width
    var h = minimap.height
    mmCtx.clearRect(0, 0, w, h)
    var grd = mmCtx.createLinearGradient(0, 0, w, h)
    grd.addColorStop(0, '#141a16')
    grd.addColorStop(1, '#1c241e')
    mmCtx.fillStyle = grd
    mmCtx.fillRect(0, 0, w, h)
    function sx(x) { return ((x + MAP / 2) / MAP) * w }
    function sy(z) { return ((z + MAP / 2) / MAP) * h }
    function lane(ax, az, bx, bz) {
      mmCtx.strokeStyle = 'rgba(255,209,102,0.22)'
      mmCtx.lineWidth = 3.5
      mmCtx.beginPath()
      mmCtx.moveTo(sx(ax), sy(az))
      mmCtx.lineTo(sx(bx), sy(bz))
      mmCtx.stroke()
    }
    lane(-18, 18, 18, -18)
    lane(-22, 8, 8, -22)
    lane(-8, 22, 22, -8)
    mmCtx.strokeStyle = 'rgba(142,240,208,0.35)'
    mmCtx.lineWidth = 4
    mmCtx.beginPath()
    mmCtx.moveTo(sx(-22), sy(22))
    mmCtx.lineTo(sx(22), sy(-22))
    mmCtx.stroke()
    // bases
    mmCtx.fillStyle = 'rgba(142,240,208,0.18)'
    mmCtx.beginPath(); mmCtx.arc(sx(allyBase.x), sy(allyBase.z), 9, 0, Math.PI * 2); mmCtx.fill()
    mmCtx.fillStyle = 'rgba(255,143,112,0.18)'
    mmCtx.beginPath(); mmCtx.arc(sx(enemyBase.x), sy(enemyBase.z), 9, 0, Math.PI * 2); mmCtx.fill()
    structures.forEach(function (s) {
      if (!s.alive) return
      mmCtx.fillStyle = s.team === 'ally' ? '#8ef0d0' : '#ff8f70'
      mmCtx.beginPath()
      mmCtx.arc(sx(s.x), sy(s.z), s.kind === 'nexus' ? 4.5 : 2.6, 0, Math.PI * 2)
      mmCtx.fill()
      if (s.kind === 'nexus') {
        mmCtx.strokeStyle = '#ffd166'
        mmCtx.lineWidth = 1.2
        mmCtx.stroke()
      }
    })
    minions.forEach(function (m) {
      if (!m.alive) return
      mmCtx.fillStyle = m.team === 'ally' ? 'rgba(142,240,208,0.75)' : 'rgba(255,143,112,0.75)'
      mmCtx.fillRect(sx(m.x) - 1.2, sy(m.z) - 1.2, 2.4, 2.4)
    })
    heroes.forEach(function (hero) {
      if (!hero.alive) return
      mmCtx.fillStyle = hero.isPlayer ? '#ffd166' : hero.team === 'ally' ? '#8ef0d0' : '#ff8f70'
      mmCtx.beginPath()
      mmCtx.arc(sx(hero.x), sy(hero.z), hero.isPlayer ? 4 : 3, 0, Math.PI * 2)
      mmCtx.fill()
      if (hero.isPlayer) {
        mmCtx.strokeStyle = '#fff3c4'
        mmCtx.lineWidth = 1.4
        mmCtx.stroke()
      }
    })
    mmCtx.strokeStyle = 'rgba(242,241,232,0.18)'
    mmCtx.lineWidth = 2
    mmCtx.strokeRect(1, 1, w - 2, h - 2)
  }

  function endMatch(won) {
    if (matchOver) return
    matchOver = true
    paused = true
    if (won) stats.wins++
    else stats.losses++
    stats.kills += player.kills
    stats.bestGold = Math.max(stats.bestGold, Math.floor(player.gold))
    saveStats(stats)
    if (endEl) endEl.hidden = false
    if (endKicker) endKicker.textContent = won ? 'VICTORY' : 'DEFEAT'
    if (endTitle) endTitle.textContent = won ? '胜利' : '惜败'
    if (endBody)
      endBody.textContent =
        (won ? '敌方主晶崩解' : '己方主晶失守') +
        ' · K/D/A ' +
        player.kills +
        '/' +
        player.deaths +
        '/' +
        player.assists +
        ' · 累计 ' +
        stats.wins +
        ' 胜 / ' +
        stats.losses +
        ' 败'
    sfx.play(won ? 'sfx.win' : 'sfx.lose')
    buzz(won ? [20, 40, 20] : [40, 20, 40])
    var d = device()
    if (d) d.releaseAwake()
  }

  function resetMatch() {
    matchOver = false
    paused = false
    matchTime = 0
    waveTimer = 0
    goldTick = 0
    moveAxis.x = 0
    moveAxis.z = 0
    aimPoint = null
    atkLock = false
    projectiles.slice().forEach(function (p) { scene.remove(p.mesh) })
    projectiles.length = 0
    vfx.slice().forEach(function (v) { scene.remove(v.mesh) })
    vfx.length = 0
    floaters.length = 0
    minions.slice().forEach(function (m) {
      scene.remove(m.mesh)
      scene.remove(m.bar)
    })
    minions.length = 0

    structures.forEach(function (s) {
      s.alive = true
      s.hp = s.maxHp
      s.cd = 0
      s.mesh.visible = true
      s.bar.visible = true
      s.mesh.scale.set(1, 1, 1)
    })

    var spawns = {
      p1: { x: allyBase.x + 2, z: allyBase.z - 2 },
      a2: { x: allyBase.x - 1.5, z: allyBase.z + 1.2 },
      e1: { x: enemyBase.x - 2, z: enemyBase.z + 2 },
      e2: { x: enemyBase.x + 1.5, z: enemyBase.z - 1.2 },
    }
    heroes.forEach(function (h) {
      var sp = spawns[h.id]
      h.alive = true
      h.respawn = 0
      h.level = 1
      h.xp = 0
      h.xpTo = 120
      h.maxHp = h.isPlayer ? 620 : h.team === 'ally' ? 580 : h.id === 'e1' ? 600 : 560
      h.hp = h.maxHp
      h.maxMp = h.isPlayer ? 320 : 300
      h.mp = h.maxMp
      h.atk = h.isPlayer ? 62 : 58
      h.ap = h.isPlayer ? 18 : 16
      h.move = h.isPlayer ? 5.6 : 5.4
      h.gold = 500
      h.items = []
      h.kills = 0
      h.deaths = 0
      h.assists = 0
      h.shield = 0
      h.slow = 0
      h.regen = 1.2
      h.cdr = 1
      h.cds = { q: 0, w: 0, e: 0, r: 0 }
      h.atkCd = 0
      h.x = sp.x
      h.z = sp.z
      h.mesh.visible = true
      h.bar.visible = true
      if (h.plate) h.plate.visible = true
      h._fade = null
      h.mesh.scale.set(1, 1, 1)
      h.mesh.position.set(h.x, 0, h.z)
    })
    if (endEl) endEl.hidden = true
    if (shopEl) shopEl.hidden = true
    renderShop()
    spawnWave()
    syncHud()
  }

  // ——— update / render ———
  function update(dt) {
    if (!started || paused || matchOver) return
    matchTime += dt
    waveTimer += dt
    goldTick += dt
    if (waveTimer >= 30) {
      waveTimer = 0
      spawnWave()
    }
    if (goldTick >= 1) {
      goldTick = 0
      heroes.forEach(function (h) {
        if (h.alive) h.gold += 2
      })
    }

    // player move
    if (player.alive) {
      var speed = player.move * (player.slow > 0 ? 0.65 : 1)
      if (moveAxis.x || moveAxis.z) {
        var len = Math.hypot(moveAxis.x, moveAxis.z) || 1
        player.x += (moveAxis.x / len) * speed * dt
        player.z += (moveAxis.z / len) * speed * dt
        player.facing = Math.atan2(moveAxis.x, moveAxis.z)
        clampPos(player)
      }
      if (atkLock) {
        var t = nearestEnemy(player, player.range + 0.8)
        if (t) tryBasicAttack(player, t)
      }
      if (inFountain(player)) {
        player.hp = Math.min(player.maxHp, player.hp + 55 * dt)
        player.mp = Math.min(player.maxMp, player.mp + 40 * dt)
      }
    } else {
      player.respawn -= dt
      if (player.respawn <= 0) {
        player.alive = true
        player.hp = player.maxHp
        player.mp = player.maxMp * 0.7
        player.x = allyBase.x + 1
        player.z = allyBase.z - 1
        player.mesh.visible = true
        player.bar.visible = true
        toast('已复活')
        feed('曦卫回到战场')
      }
    }

    heroes.forEach(function (h) {
      h.atkCd = Math.max(0, h.atkCd - dt)
      h.slow = Math.max(0, h.slow - dt)
      h.shieldT = Math.max(0, h.shieldT - dt)
      if (h.shieldT <= 0) h.shield = 0
      ;['q', 'w', 'e', 'r'].forEach(function (k) {
        h.cds[k] = Math.max(0, h.cds[k] - dt)
      })
      if (h.alive) {
        h.hp = Math.min(h.maxHp, h.hp + h.regen * dt)
        h.mp = Math.min(h.maxMp, h.mp + 3.5 * dt)
        if (inFountain(h) && !h.isPlayer) {
          h.hp = Math.min(h.maxHp, h.hp + 40 * dt)
          h.mp = Math.min(h.maxMp, h.mp + 30 * dt)
        }
      } else if (!h.isPlayer) {
        h.respawn -= dt
        if (h.respawn <= 0) {
          h.alive = true
          h.hp = h.maxHp
          h.mp = h.maxMp * 0.7
          var home = h.team === 'ally' ? allyBase : enemyBase
          h.x = home.x + (Math.random() - 0.5) * 2
          h.z = home.z + (Math.random() - 0.5) * 2
          h.mesh.visible = true
          h.bar.visible = true
        }
      }
      updateHeroAi(h, dt)
    })

    minions.forEach(function (m) {
      m.atkCd = Math.max(0, m.atkCd - dt)
      updateMinion(m, dt)
    })
    // death dissolve then cull (heroes stay in scene for respawn)
    function tickFade(list, isMinion) {
      for (var i = list.length - 1; i >= 0; i--) {
        var u = list[i]
        if (u.alive || u._fade == null) continue
        u._fade -= dt
        if (u.mesh) {
          var s = Math.max(0.01, u._fade / 0.45)
          u.mesh.scale.setScalar(s)
          u.mesh.position.y = (1 - s) * 0.85
          if (u.mesh.traverse) {
            u.mesh.traverse(function (ch) {
              if (!ch.material) return
              ch.material.transparent = true
              ch.material.opacity = s
            })
          }
        }
        if (u._fade <= 0) {
          u._fade = null
          if (u.mesh) {
            u.mesh.visible = false
            u.mesh.scale.set(1, 1, 1)
            u.mesh.position.y = 0
          }
          if (isMinion) {
            if (u.mesh) scene.remove(u.mesh)
            if (u.bar) scene.remove(u.bar)
            list.splice(i, 1)
          }
        }
      }
    }
    tickFade(heroes, false)
    tickFade(minions, true)

    updateStructures(dt)

    // projectiles
    for (var pi = projectiles.length - 1; pi >= 0; pi--) {
      var p = projectiles[pi]
      p.life -= dt
      p.x += p.vx * dt
      p.z += p.vz * dt
      p.mesh.position.set(p.x, 1.1, p.z)
      var hit = null
      enemiesOf({ team: p.team }).forEach(function (e) {
        if (!e.alive || hit) return
        if (dist2(p, e) < p.r + (e.r || 0.5)) hit = e
      })
      if (hit) {
        dealDamage(hit, p.dmg, p.owner, { ap: true })
        if (hit.slow != null) hit.slow = Math.max(hit.slow || 0, p.slow || 0)
        else if (hit.alive) hit.slow = p.slow || 0
        scene.remove(p.mesh)
        projectiles.splice(pi, 1)
        spawnVfx('burst', p.x, p.z, 0x8ef0d0, 0.3)
      } else if (p.life <= 0) {
        scene.remove(p.mesh)
        projectiles.splice(pi, 1)
      }
    }

    // vfx / floaters
    for (var vi = vfx.length - 1; vi >= 0; vi--) {
      var v = vfx[vi]
      v.t -= dt
      var fade = Math.max(0, v.t / (v.max || 0.45))
      if (v.mesh.material) v.mesh.material.opacity = fade * 0.9
      if (v.mesh.children) {
        v.mesh.children.forEach(function (ch) {
          if (ch.material) ch.material.opacity = fade * (ch.geometry && ch.geometry.type === 'RingGeometry' ? 0.55 : 0.95)
        })
      }
      if (v.kind === 'ring') v.mesh.scale.addScalar(dt * 2.6)
      else v.mesh.scale.setScalar(0.85 + (1 - fade) * 1.4)
      if (v.t <= 0) {
        scene.remove(v.mesh)
        vfx.splice(vi, 1)
      }
    }
    for (var fi = floaters.length - 1; fi >= 0; fi--) {
      floaters[fi].t -= dt
      floaters[fi].y += dt * 1.2
      if (floaters[fi].t <= 0) floaters.splice(fi, 1)
    }

    // sync meshes
    heroes.forEach(function (h) {
      if (!h.alive) {
        h.mesh.visible = false
        h.bar.visible = false
        if (h.plate) h.plate.visible = false
        return
      }
      h.mesh.visible = true
      h.bar.visible = true
      h.mesh.position.set(h.x, 0, h.z)
      h.mesh.rotation.y = h.facing
      if (h.kit && typeof h.kit.update === 'function') h.kit.update(dt)
      var isMoving = !!(h._lastX != null && (Math.abs(h.x - h._lastX) + Math.abs(h.z - h._lastZ) > 0.001))
      if (h.kit && typeof h.kit.setMoving === 'function' && isMoving !== h.moving) {
        h.moving = isMoving
        h.kit.setMoving(isMoving)
      }
      h._lastX = h.x
      h._lastZ = h.z
      h.bar.position.set(h.x, 2.15, h.z)
      h.bar.quaternion.copy(camera.quaternion)
      setHpBar(h.bar, h.hp / h.maxHp, h.team === 'enemy')
      if (h.plate) {
        h.plate.visible = true
        h.plate.position.set(h.x, 2.55, h.z)
      }
      if (h.mesh.userData.sel) {
        h.mesh.userData.sel.material.opacity = h.isPlayer ? 0.85 : 0
      }
    })
    minions.forEach(function (m) {
      if (!m.alive) return
      m.mesh.position.set(m.x, 0, m.z)
      m.bar.position.set(m.x, 1.15, m.z)
      m.bar.quaternion.copy(camera.quaternion)
      setHpBar(m.bar, m.hp / m.maxHp, m.team === 'enemy')
    })
    structures.forEach(function (s) {
      if (!s.alive) {
        s.mesh.visible = false
        s.bar.visible = false
      }
    })

    // petals + river shimmer + structure spin
    if (!reducedMotion) {
      for (var pti = 0; pti < petals.length; pti++) {
        var pt = petals[pti]
        pt.userData.phase += dt * pt.userData.speed
        pt.position.y = 1.2 + Math.sin(pt.userData.phase) * 0.55 + (pti % 5) * 0.15
        pt.position.x += Math.sin(pt.userData.phase * 0.7) * dt * 0.35
        pt.position.z += Math.cos(pt.userData.phase * 0.55) * dt * 0.28
        if (pt.position.x > MAP / 2) pt.position.x = -MAP / 2
        if (pt.position.x < -MAP / 2) pt.position.x = MAP / 2
        if (pt.position.z > MAP / 2) pt.position.z = -MAP / 2
        if (pt.position.z < -MAP / 2) pt.position.z = MAP / 2
      }
      if (riverMat && riverMat.map) {
        riverMat.map.offset.x = (riverMat.map.offset.x + dt * 0.08) % 1
        riverMat.map.offset.y = (riverMat.map.offset.y + dt * 0.03) % 1
      }
      if (riverGlow && riverGlow.material) {
        riverGlow.material.opacity = 0.06 + Math.sin(matchTime * 2.2) * 0.03
      }
    }
    structures.forEach(function (s) {
      if (!s.alive || !s.mesh || !s.mesh.userData.spin) return
      s.mesh.rotation.y += dt * 0.7
      s.mesh.children.forEach(function (ch) {
        if (ch.userData && ch.userData.orbit != null) {
          ch.userData.orbit += dt * 1.4
          ch.position.x = Math.cos(ch.userData.orbit) * 1.9
          ch.position.z = Math.sin(ch.userData.orbit) * 1.9
          ch.position.y = 1.35 + Math.sin(ch.userData.orbit * 2) * 0.15
        }
      })
    })
    heroes.forEach(function (h) {
      if (!h.alive || !h.mesh || !h.mesh.userData.aura) return
      if (!reducedMotion) {
        var a = h.mesh.userData.aura
        a.material.opacity = 0.22 + Math.sin(matchTime * 3 + h.x) * 0.1
        a.scale.setScalar(1 + Math.sin(matchTime * 2.4) * 0.06)
      }
      if (h.shield > 0 && h.mesh.userData.sel) {
        h.mesh.userData.sel.material.opacity = h.isPlayer ? 0.95 : 0.45
        h.mesh.userData.sel.material.color.setHex(0xffd166)
      }
    })

    // camera follow + shake / FOV punch
    camShake = Math.max(0, camShake - dt * 1.8)
    camPunch = Math.max(0, camPunch - dt * 1.2)
    var lookAheadX = moveAxis.x * 2.2
    var lookAheadZ = moveAxis.z * 2.2
    var camTarget = new THREE.Vector3(player.x + lookAheadX, 0, player.z + lookAheadZ)
    var shakeX = camShake ? (Math.random() - 0.5) * camShake * 1.4 : 0
    var shakeY = camShake ? (Math.random() - 0.5) * camShake * 0.8 : 0
    var shakeZ = camShake ? (Math.random() - 0.5) * camShake * 1.4 : 0
    var camPos = new THREE.Vector3(player.x - 0.2 + shakeX, 34 + shakeY, player.z + 26 + shakeZ)
    camera.position.lerp(camPos, 1 - Math.pow(0.0008, dt))
    camera.lookAt(camTarget.x, 0.55, camTarget.z)
    camera.fov = 40 + camPunch * 6
    camera.updateProjectionMatrix()

    syncHud()
    drawMinimap()
  }

  // floater DOM layer (lightweight canvas overlay on minimap already; use CSS via feed for big numbers — draw in 3d via sprites)
  var floaterSprites = []
  function ensureFloaterSprites() {
    // reuse simple canvas textures
    while (floaterSprites.length < floaters.length) {
      var c = document.createElement('canvas')
      c.width = 128
      c.height = 64
      var tex = new THREE.CanvasTexture(c)
      var mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false })
      var spr = new THREE.Sprite(mat)
      spr.scale.set(2.2, 1.1, 1)
      scene.add(spr)
      floaterSprites.push({ spr: spr, canvas: c, tex: tex })
    }
    for (var i = 0; i < floaterSprites.length; i++) {
      var fs = floaterSprites[i]
      if (i >= floaters.length) {
        fs.spr.visible = false
        continue
      }
      var f = floaters[i]
      fs.spr.visible = true
      fs.spr.position.set(f.x, f.y, f.z)
      var ctx = fs.canvas.getContext('2d')
      ctx.clearRect(0, 0, 128, 64)
      ctx.font = 'bold 36px sans-serif'
      ctx.fillStyle = f.color
      ctx.textAlign = 'center'
      ctx.fillText(String(f.text), 64, 42)
      fs.tex.needsUpdate = true
      fs.spr.material.opacity = Math.max(0, f.t)
    }
  }

  function resize() {
    var w = Math.max(window.innerWidth || 0, root.clientWidth || 0, 2)
    var h = Math.max(window.innerHeight || 0, root.clientHeight || 0, 2)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(w, h, true)
  }

  var lastTs = 0
  function frame(ts) {
    if (!lastTs) lastTs = ts
    var dt = Math.min(TICK_CAP, (ts - lastTs) / 1000)
    lastTs = ts
    update(dt)
    ensureFloaterSprites()
    renderer.render(scene, camera)
    requestAnimationFrame(frame)
  }

  // joystick
  var joyBase = document.querySelector('.joystick-base')
  function setKnob(dx, dy) {
    if (!joyKnob) return
    joyKnob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'
  }
  function onJoy(clientX, clientY) {
    if (!joyBase) return
    var rect = joyBase.getBoundingClientRect()
    var cx = rect.left + rect.width / 2
    var cy = rect.top + rect.height / 2
    var dx = clientX - cx
    var dy = clientY - cy
    var max = rect.width * 0.35
    var len = Math.hypot(dx, dy) || 1
    if (len > max) {
      dx = (dx / len) * max
      dy = (dy / len) * max
    }
    setKnob(dx, dy)
    // screen y down -> world -z forward-ish; map to x/z
    moveAxis.x = dx / max
    moveAxis.z = -dy / max
  }
  function endJoy() {
    joyTouch = null
    moveAxis.x = 0
    moveAxis.z = 0
    setKnob(0, 0)
  }
  if (joyBase) {
    joyBase.addEventListener('pointerdown', function (e) {
      if (!started || matchOver) return
      joyTouch = e.pointerId
      joyBase.setPointerCapture(e.pointerId)
      onJoy(e.clientX, e.clientY)
      unlock()
    })
    joyBase.addEventListener('pointermove', function (e) {
      if (joyTouch !== e.pointerId) return
      onJoy(e.clientX, e.clientY)
    })
    joyBase.addEventListener('pointerup', endJoy)
    joyBase.addEventListener('pointercancel', endJoy)
  }

  // keyboard
  var keys = {}
  window.addEventListener('keydown', function (e) {
    keys[e.key.toLowerCase()] = true
    if (!started || matchOver || paused) return
    if (e.key === 'q' || e.key === 'Q') castSkill(player, 'q', aimFromFacing())
    if (e.key === 'w' || e.key === 'W') castSkill(player, 'w', aimFromFacing())
    if (e.key === 'e' || e.key === 'E') castSkill(player, 'e')
    if (e.key === 'r' || e.key === 'R') castSkill(player, 'r', aimFromFacing())
    if (e.key === 'b' || e.key === 'B') toggleShop()
    if (e.key === 'a' || e.key === 'A') atkLock = true
    unlock()
  })
  window.addEventListener('keyup', function (e) {
    keys[e.key.toLowerCase()] = false
    if (e.key === 'a' || e.key === 'A') atkLock = false
  })

  function aimFromFacing() {
    return {
      x: player.x + Math.sin(player.facing) * 6,
      z: player.z + Math.cos(player.facing) * 6,
    }
  }

  // also wasd into moveAxis when no joy
  function pollKeys() {
    if (joyTouch != null) return
    var x = 0
    var z = 0
    if (keys.w || keys.arrowup) z -= 1
    if (keys.s || keys.arrowdown) z += 1
    if (keys.a || keys.arrowleft) x -= 1
    if (keys.d || keys.arrowright) x += 1
    // note: A is also attack — when using arrows/WASD without holding attack-only
    if (keys.w || keys.s || keys.arrowup || keys.arrowdown || keys.arrowleft || keys.arrowright || (keys.d && !keys.a)) {
      // use d for right; if only 'a' for attack, don't strafe
    }
    if (keys.w) z = -1
    if (keys.s) z = 1
    // strafe with arrows / j l alternative — use arrow keys primarily; d for right when not conflicting
    if (keys.arrowleft) x = -1
    if (keys.arrowright) x = 1
    if (keys.d) x = 1
    // left strafe: key 'z' unused — allow 'q' conflict; use ArrowLeft. Also key ',' 
    if (!joyTouch) {
      if (x || z) {
        moveAxis.x = x
        moveAxis.z = -z
      } else if (!joyTouch) {
        // keep joy-released zeros unless keys
        if (!keys.w && !keys.s && !keys.d && !keys.arrowleft && !keys.arrowright && !keys.arrowup && !keys.arrowdown) {
          // don't clear if pointer joy — already handled
        }
      }
    }
  }
  setInterval(function () {
    if (!started || paused) return
    // WASD: W/S forward back, D right; left via ArrowLeft or KeyQ conflict — use KeyZ for left? 
    // Better: classic WASD with A as left when not using attack button — attack is separate btn.
    // Remap: movement keys w/s/d and ArrowLeft for left; key 'a' is attack only on keydown hold.
  }, 999999)

  // Fix WASD properly each frame in update:
  var _update = update
  update = function (dt) {
    if (joyTouch == null && started && !paused && !matchOver) {
      var mx = 0
      var mz = 0
      if (keys.w || keys.arrowup) mz += 1
      if (keys.s || keys.arrowdown) mz -= 1
      if (keys.arrowleft) mx -= 1
      if (keys.d || keys.arrowright) mx += 1
      // hold Shift+A style: use KeyQ no — use KeyZ/KeyX? Allow 'a' as left if btn-atk not pressed:
      if (keys.a && !atkLock) mx -= 1
      if (mx || mz) {
        moveAxis.x = mx
        moveAxis.z = mz
      } else {
        moveAxis.x = 0
        moveAxis.z = 0
      }
    }
    _update(dt)
  }

  function toggleShop() {
    if (!started || matchOver) return
    var open = shopEl.hidden
    shopEl.hidden = !open
    if (open) renderShop()
  }

  document.getElementById('btn-q').onclick = function () {
    unlock()
    castSkill(player, 'q', aimFromFacing())
  }
  document.getElementById('btn-w').onclick = function () {
    unlock()
    castSkill(player, 'w', aimFromFacing())
  }
  document.getElementById('btn-e').onclick = function () {
    unlock()
    castSkill(player, 'e')
  }
  document.getElementById('btn-r').onclick = function () {
    unlock()
    castSkill(player, 'r', aimFromFacing())
  }
  document.getElementById('btn-shop').onclick = function () {
    unlock()
    toggleShop()
  }
  document.getElementById('btn-shop-close').onclick = function () {
    shopEl.hidden = true
  }
  var atkBtn = document.getElementById('btn-atk')
  atkBtn.addEventListener('pointerdown', function (e) {
    e.preventDefault()
    atkLock = true
    unlock()
    var t = nearestEnemy(player, player.range + 1)
    if (t) tryBasicAttack(player, t)
  })
  atkBtn.addEventListener('pointerup', function () { atkLock = false })
  atkBtn.addEventListener('pointerleave', function () { atkLock = false })

  document.getElementById('btn-start').onclick = function () {
    unlock()
    started = true
    startEl.hidden = true
    resetMatch()
    toast('峡谷已开启')
  }
  document.getElementById('btn-again').onclick = function () {
    unlock()
    resetMatch()
    paused = false
    matchOver = false
    endEl.hidden = true
    toast('再战棱光')
  }
  document.getElementById('btn-resume').onclick = function () {
    pauseEl.hidden = true
    paused = false
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden && started && !matchOver) {
      paused = true
      pauseEl.hidden = false
    }
  })

  window.addEventListener('resize', resize)
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(resize).observe(root)
  }
  resize()
  renderShop()
  syncHud()
  drawMinimap()
  requestAnimationFrame(frame)

})()
