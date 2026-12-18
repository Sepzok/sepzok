;(function () {
  // —— constants ——
  var STORAGE_KEY = 'sepzok.webgl-scene-wilds.progress'
  var MAP_R = 92
  var PLAYER_R = 0.42
  var MOVE = 6.1
  var SPRINT = 9.2
  var ATTACK_CD = 0.45
  var ATTACK_RANGE = 2.4
  var ATTACK_DMG = 28
  var DAY_CYCLE = 300 // seconds (~5 min)
  var QUEST_LANDMARKS = 6
  var QUEST_COLLECT = 12
  var COLLECT_TOTAL = 28

  // —— DOM ——
  var root = document.body
  var errEl = document.getElementById('error')
  var vignette = document.getElementById('vignette')
  var hitFlash = document.getElementById('hit-flash')
  var questLand = document.getElementById('q-land')
  var questCollect = document.getElementById('q-collect')
  var questElite = document.getElementById('q-elite')
  var dayLabel = document.getElementById('day-label')
  var dayFill = document.getElementById('day-fill')
  var compassNeedle = document.getElementById('compass-needle')
  var discoverStat = document.getElementById('discover-stat')
  var bestStat = document.getElementById('best-stat')
  var hpFill = document.getElementById('hp-fill')
  var hpText = document.getElementById('hp-text')
  var staminaFill = document.getElementById('stamina-fill')
  var staminaText = document.getElementById('stamina-text')
  var feedEl = document.getElementById('feed')
  var toastEl = document.getElementById('toast')
  var joyKnob = document.getElementById('joy-knob')
  var btnAttack = document.getElementById('btn-attack')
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
  var questLines = document.querySelectorAll('.quest-line')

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
  if (typeof PocketWebGLEnemy === 'undefined') {
    return fail('缺少 enemyKit（PocketWebGLEnemy）')
  }
  if (typeof PocketWorldKit === 'undefined') return fail('缺少 worldKit')
  if (typeof PocketWildsAssets === 'undefined') return fail('缺少 wildsAssets')

  var sfx = PocketWebGLSfx.createPlayer()
  var ambience = PocketWildsAssets.createBiomeAmbience()

  function deviceApi() {
    return typeof sepzok !== 'undefined' && sepzok.device ? sepzok.device : null
  }
  function unlock() {
    sfx.unlock()
    ambience.unlock()
    var d = deviceApi()
    if (d) {
      d.keepAwake()
      d.vibrate(12)
    }
  }

  function loadProgress() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY)
      if (!raw) return null
      var o = JSON.parse(raw)
      return o && typeof o === 'object' ? o : null
    } catch (e) {
      return null
    }
  }
  function saveProgress(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch (e) {}
  }

  // —— renderer / scene ——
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
  // Cap pixelRatio for mid-range devices; shadows already 1536
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6))
  PocketWebGLPretty.configureRenderer(renderer, { exposure: 1.02 })
  canvasHost.appendChild(renderer.domElement)

  var scene = new THREE.Scene()
  var camera = new THREE.PerspectiveCamera(50, 1, 0.15, 280)
  var hemi = new THREE.HemisphereLight(0xc8e8ff, 0x1a2a20, 0.55)
  scene.add(hemi)
  var sun = new THREE.DirectionalLight(0xffe8c8, 1.05)
  sun.position.set(40, 55, 18)
  sun.castShadow = true
  sun.shadow.mapSize.set(1536, 1536)
  sun.shadow.camera.left = -70
  sun.shadow.camera.right = 70
  sun.shadow.camera.top = 70
  sun.shadow.camera.bottom = -70
  sun.shadow.bias = -0.0003
  scene.add(sun)
  var neonFill = new THREE.DirectionalLight(0x88a0ff, 0.12)
  neonFill.position.set(-30, 20, -20)
  scene.add(neonFill)

  var field = PocketWorldKit.createHeightField({ radius: MAP_R, segments: 96 })
  var terrain = PocketWorldKit.buildTerrainMesh(field, {})
  scene.add(terrain)
  // Subtle layered ground overlay near spawn for tiling breakup
  try {
    var meadowTex = PocketWildsAssets.makeGroundTexture('meadow')
    var patch = new THREE.Mesh(
      new THREE.CircleGeometry(22, 48),
      new THREE.MeshStandardMaterial({
        map: meadowTex,
        roughness: 0.95,
        metalness: 0.02,
        transparent: true,
        opacity: 0.55,
      }),
    )
    patch.rotation.x = -Math.PI / 2
    patch.position.y = 0.04
    scene.add(patch)
  } catch (e) {}

  var scatter = PocketWorldKit.placeScatter(field, scene, {
    treeCount: 52,
    bushCount: 40,
    rockCount: 30,
    ruinCount: 22,
    neonCount: 24,
  })
  var obstacles = scatter.obstacles.slice()

  // Dual sky cubes + env blend handle
  var skyMeadow = PocketWildsAssets.makeSkyCube('meadow', 128)
  var skyNeon = PocketWildsAssets.makeSkyCube('neonDusk', 128)
  scene.background = skyMeadow
  var pmrem = new THREE.PMREMGenerator(renderer)
  if (typeof pmrem.compileCubemapShader === 'function') pmrem.compileCubemapShader()
  var envMeadow = pmrem.fromCubemap(skyMeadow)
  var envNeon = pmrem.fromCubemap(skyNeon)
  scene.environment = envMeadow.texture
  scene.fog = new THREE.FogExp2(0xb8d4a8, 0.012)

  // Landmarks
  var landmarks = []
  var landmarkDefs = PocketWorldKit.LANDMARK_DEFS
  for (var li = 0; li < landmarkDefs.length; li++) {
    var def = landmarkDefs[li]
    var mesh = PocketWorldKit.buildLandmarkMesh(def, field)
    scene.add(mesh)
    landmarks.push({
      id: def.id,
      name: def.name,
      x: def.x,
      z: def.z,
      r: def.r,
      discovered: false,
      mesh: mesh,
    })
    obstacles.push({
      minx: def.x - 1.2,
      maxx: def.x + 1.2,
      minz: def.z - 1.2,
      maxz: def.z + 1.2,
    })
  }

  // Collectibles
  var collectibles = []
  function spawnCollectibles() {
    collectibles = []
    var n = 0
    var guard = 0
    while (n < COLLECT_TOTAL && guard < 400) {
      guard++
      var a = Math.random() * Math.PI * 2
      var rr = 14 + Math.random() * (MAP_R - 22)
      var x = Math.cos(a) * rr
      var z = Math.sin(a) * rr
      var y = field.heightAt(x, z)
      if (y < -0.1) continue
      var bw = field.biomeAt(x, z)
      var kind = bw > 0.5 ? 'neon' : 'crystal'
      var m = PocketWildsAssets.makeCollectMesh(kind)
      m.position.set(x, y + 0.55, z)
      scene.add(m)
      collectibles.push({
        root: m,
        x: x,
        z: z,
        kind: kind,
        alive: true,
        bob: Math.random() * Math.PI * 2,
      })
      n++
    }
  }
  spawnCollectibles()

  // Enemies
  var enemies = []
  var particles = []
  var feedLines = []

  function spawnEnemies() {
    enemies = []
    /** Map wilds roles → PocketWebGLEnemy kinds (independent silhouettes). */
    var KIND_MAP = { spirit: 'flyer', drone: 'grunt', elite: 'brute' }
    function addEnemy(kind, x, z, elite) {
      var enemyKind = KIND_MAP[kind]
      if (!enemyKind) {
        throw new Error('未知敌人角色「' + kind + '」')
      }
      var handle = PocketWebGLEnemy.createEnemy({
        kind: enemyKind,
        quality: 'medium',
      })
      if (!handle || !handle.root) {
        throw new Error('PocketWebGLEnemy.createEnemy 未返回 root')
      }
      var rootE = handle.root
      var y = field.heightAt(x, z)
      // Flyer sits above terrain; ground kinds stand on heightfield
      var lift = enemyKind === 'flyer' ? 0.35 : 0
      rootE.position.set(x, y + lift, z)
      scene.add(rootE)
      handle.setClip('idle')
      enemies.push({
        root: rootE,
        handle: handle,
        kind: kind,
        enemyKind: enemyKind,
        elite: !!elite,
        x: x,
        z: z,
        hp: elite ? 160 : kind === 'drone' ? 55 : 40,
        maxHp: elite ? 160 : kind === 'drone' ? 55 : 40,
        alive: true,
        state: 'wander',
        tx: x,
        tz: z,
        atkCd: 0,
        alert: 0,
        homeX: x,
        homeZ: z,
        lift: lift,
      })
    }
    // Meadow spirits (avoidant)
    for (var s = 0; s < 5; s++) {
      var as = Math.random() * Math.PI * 2
      var rs = 20 + Math.random() * 35
      addEnemy('spirit', Math.cos(as) * rs - 20, Math.sin(as) * rs - 15, false)
    }
    // Neon drones (patrol)
    for (var d = 0; d < 5; d++) {
      var ad = Math.random() * Math.PI * 2
      var rd = 25 + Math.random() * 40
      addEnemy('drone', Math.cos(ad) * rd + 25, Math.sin(ad) * rd + 20, false)
    }
    // Elite near neon tower
    addEnemy('elite', 50, 38, true)
  }
  spawnEnemies()

  // Player
  var hero = PocketWebGLCharacter.createHero({
    color: 0xd8efe8,
    accent: 0x44f0d0,
    variant: 'default',
    look: 'scout',
  })
  scene.add(hero.root)
  var player = {
    x: 0,
    z: 0,
    y: 0,
    yaw: 0,
    hp: 100,
    maxHp: 100,
    stamina: 100,
    atkCd: 0,
    alive: true,
    sprinting: false,
  }
  player.y = field.heightAt(player.x, player.z)

  var look = { yaw: 0.2, pitch: 0.42 }
  var joy = { x: 0, y: 0 }
  var moveVel = { x: 0, y: 0 }
  var keys = Object.create(null)
  var running = false
  var paused = false
  var dayT = 0.22
  var camShake = 0
  var discoveredCount = 0
  var collectedCount = 0
  var eliteDown = 0
  var bestPct = 0
  var toastTimer = 0
  var edgeWarnCd = 0

  // Minimap
  var mm = document.createElement('canvas')
  mm.width = mm.height = 118
  if (minimapHost) minimapHost.appendChild(mm)
  var mmCtx = mm.getContext('2d')

  function resolveAABB(px, pz) {
    for (var i = 0; i < obstacles.length; i++) {
      var o = obstacles[i]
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
    var clamped = field.clamp(px, pz, 3.2)
    return { x: clamped.x, z: clamped.z, bounced: clamped.bounced }
  }

  function completionPct() {
    var landScore = Math.min(1, discoveredCount / landmarkDefs.length)
    var colScore = Math.min(1, collectedCount / COLLECT_TOTAL)
    var questScore =
      (Math.min(1, discoveredCount / QUEST_LANDMARKS) +
        Math.min(1, collectedCount / QUEST_COLLECT) +
        Math.min(1, eliteDown)) /
      3
    return Math.round((landScore * 0.35 + colScore * 0.35 + questScore * 0.3) * 100)
  }

  function persist() {
    var pct = completionPct()
    if (pct > bestPct) bestPct = pct
    saveProgress({
      discovered: landmarks.filter(function (l) { return l.discovered }).map(function (l) { return l.id }),
      collected: collectedCount,
      eliteDown: eliteDown,
      bestPct: bestPct,
      px: player.x,
      pz: player.z,
      hp: player.hp,
    })
    updateHud()
  }

  function restoreProgress() {
    var p = loadProgress()
    if (!p) return
    bestPct = typeof p.bestPct === 'number' ? p.bestPct : 0
    if (Array.isArray(p.discovered)) {
      for (var i = 0; i < landmarks.length; i++) {
        if (p.discovered.indexOf(landmarks[i].id) >= 0) {
          landmarks[i].discovered = true
          discoveredCount++
        }
      }
    }
    if (typeof p.collected === 'number' && p.collected > 0) {
      // Mark first N collectibles as taken
      var take = Math.min(p.collected, collectibles.length)
      collectedCount = take
      for (var c = 0; c < take; c++) {
        collectibles[c].alive = false
        if (collectibles[c].root) scene.remove(collectibles[c].root)
      }
    }
    if (p.eliteDown) {
      eliteDown = 1
      for (var e = 0; e < enemies.length; e++) {
        if (enemies[e].elite) {
          enemies[e].alive = false
          scene.remove(enemies[e].root)
        }
      }
    }
    if (typeof p.px === 'number' && typeof p.pz === 'number') {
      player.x = p.px
      player.z = p.pz
      player.y = field.heightAt(player.x, player.z)
    }
    if (typeof p.hp === 'number') player.hp = Math.max(20, Math.min(100, p.hp))
  }

  function pushFeed(text, kind) {
    if (!feedEl) return
    var row = document.createElement('div')
    row.className = 'feed-item' + (kind ? ' ' + kind : '')
    row.innerHTML = text
    feedEl.insertBefore(row, feedEl.firstChild)
    feedLines.unshift(row)
    while (feedLines.length > 5) {
      var old = feedLines.pop()
      if (old && old.parentNode) old.parentNode.removeChild(old)
    }
  }

  function showToast(text) {
    if (!toastEl) return
    toastEl.hidden = false
    toastEl.textContent = text
    toastTimer = 2.2
  }

  function spawnBurst(x, y, z, color, n) {
    for (var i = 0; i < (n || 10); i++) {
      var m = new THREE.Mesh(
        new THREE.SphereGeometry(0.06 + Math.random() * 0.05, 6, 6),
        new THREE.MeshBasicMaterial({ color: color }),
      )
      m.position.set(x, y, z)
      scene.add(m)
      particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 3,
        vy: 1.5 + Math.random() * 2,
        vz: (Math.random() - 0.5) * 3,
        life: 0.45 + Math.random() * 0.35,
      })
    }
  }

  function updateHud() {
    if (questLand) questLand.textContent = String(Math.min(discoveredCount, QUEST_LANDMARKS))
    if (questCollect) questCollect.textContent = String(Math.min(collectedCount, QUEST_COLLECT))
    if (questElite) questElite.textContent = String(eliteDown)
    if (questLines[0]) questLines[0].classList.toggle('done', discoveredCount >= QUEST_LANDMARKS)
    if (questLines[1]) questLines[1].classList.toggle('done', collectedCount >= QUEST_COLLECT)
    if (questLines[2]) questLines[2].classList.toggle('done', eliteDown >= 1)
    if (discoverStat) discoverStat.innerHTML = '发现 <b>' + discoveredCount + '</b>'
    if (bestStat) bestStat.innerHTML = '纪录 <b>' + bestPct + '</b>%'
    if (hpFill) {
      hpFill.style.width = Math.max(0, (player.hp / player.maxHp) * 100) + '%'
      hpFill.classList.toggle('low', player.hp < 35)
    }
    if (hpText) hpText.textContent = String(Math.round(player.hp))
    if (staminaFill) staminaFill.style.width = Math.max(0, player.stamina) + '%'
    if (staminaText) staminaText.textContent = String(Math.round(player.stamina))
  }

  function dayPhaseName(t) {
    if (t < 0.2) return '黎明'
    if (t < 0.45) return '正午'
    if (t < 0.65) return '黄昏'
    if (t < 0.85) return '夜色'
    return '深夜'
  }

  function applyDayNight(dt, biomeN) {
    dayT = (dayT + dt / DAY_CYCLE) % 1
    var sunA = dayT * Math.PI * 2
    var elev = Math.sin(sunA)
    var dayFactor = Math.max(0.12, elev * 0.55 + 0.5)
    sun.intensity = 0.32 + dayFactor * 0.78
    hemi.intensity = 0.26 + dayFactor * 0.38
    sun.color.setHex(dayFactor > 0.55 ? 0xffe8c8 : 0xa8c0ff)
    sun.position.set(Math.cos(sunA) * 55, Math.max(8, elev * 60 + 18), Math.sin(sunA) * 40)
    // Neon fill: stronger at night / neon biome, capped to avoid overexposure
    neonFill.intensity = Math.min(
      0.42,
      0.06 + biomeN * 0.22 + (1 - dayFactor) * 0.14,
    )
    renderer.toneMappingExposure = 0.9 + dayFactor * 0.18 - biomeN * 0.08
    if (dayLabel) dayLabel.textContent = dayPhaseName(dayT)
    if (dayFill) dayFill.style.transform = 'scaleX(' + dayT.toFixed(3) + ')'
  }

  function blendBiomeVisual(biomeN) {
    if (biomeN > 0.58) {
      scene.background = skyNeon
      scene.environment = envNeon.texture
      if (scene.fog) scene.fog.color.setHex(0x1a2848)
      if (vignette) vignette.classList.add('neon')
    } else if (biomeN < 0.38) {
      scene.background = skyMeadow
      scene.environment = envMeadow.texture
      // Warm meadow fog — avoid dirty gray
      if (scene.fog) scene.fog.color.setHex(0xc4dcb0)
      if (vignette) vignette.classList.remove('neon')
    } else {
      // Transition band: meadow sky + cool-teal fog for readable blend
      scene.background = skyMeadow
      scene.environment = envMeadow.texture
      if (scene.fog) scene.fog.color.setHex(0x7a9aa8)
      if (vignette) vignette.classList.toggle('neon', biomeN > 0.5)
    }
    if (scene.fog && scene.fog.isFogExp2) {
      scene.fog.density = 0.0095 + biomeN * 0.0055
    }
    ambience.setBiome(biomeN)
  }

  function drawMinimap() {
    if (!mmCtx) return
    var w = mm.width
    var ctx = mmCtx
    ctx.clearRect(0, 0, w, w)
    // Biome wash
    var g = ctx.createLinearGradient(0, w, w, 0)
    g.addColorStop(0, 'rgba(58,160,100,0.55)')
    g.addColorStop(0.5, 'rgba(40,70,80,0.45)')
    g.addColorStop(1, 'rgba(80,40,120,0.55)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(w / 2, w / 2, w * 0.46, 0, Math.PI * 2)
    ctx.fill()
    function wx(x) { return w / 2 + (x / MAP_R) * (w * 0.42) }
    function wz(z) { return w / 2 + (z / MAP_R) * (w * 0.42) }
    for (var i = 0; i < landmarks.length; i++) {
      var L = landmarks[i]
      ctx.fillStyle = L.discovered ? '#e8c06a' : 'rgba(255,255,255,0.22)'
      ctx.beginPath()
      ctx.arc(wx(L.x), wz(L.z), L.discovered ? 3.2 : 2.2, 0, Math.PI * 2)
      ctx.fill()
    }
    // Player
    ctx.save()
    ctx.translate(wx(player.x), wz(player.z))
    ctx.rotate(-look.yaw)
    ctx.fillStyle = '#44f0d0'
    ctx.beginPath()
    ctx.moveTo(0, -5)
    ctx.lineTo(4, 5)
    ctx.lineTo(-4, 5)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }

  function tryAttack() {
    if (!running || paused || !player.alive || player.atkCd > 0) return
    player.atkCd = ATTACK_CD
    hero.setClip('attack')
    sfx.play('sfx.whoosh', 0.55)
    var hit = false
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i]
      if (!e.alive) continue
      var d = Math.hypot(e.x - player.x, e.z - player.z)
      if (d > ATTACK_RANGE) continue
      e.hp -= ATTACK_DMG
      hit = true
      spawnBurst(e.x, e.root.position.y + 1, e.z, e.elite ? 0xc040ff : 0x44f0d0, 8)
      sfx.play('sfx.soft_hit', 0.7)
      var dapi = deviceApi()
      if (dapi) dapi.vibrate(18)
      if (e.hp <= 0) {
        e.alive = false
        if (e.handle) e.handle.setClip('death')
        scene.remove(e.root)
        spawnBurst(e.x, e.root.position.y + 1, e.z, 0xff88cc, 16)
        sfx.play('sfx.eliminated', 0.55)
        pushFeed('<strong>击败</strong> ' + (e.elite ? '精英无人机' : e.kind === 'drone' ? '霓虹无人机' : '草甸灵兽'), 'combat')
        if (e.elite) {
          eliteDown = 1
          showToast('精英挑战完成')
          sfx.play('sfx.win', 0.55)
        }
        persist()
      } else {
        e.state = 'chase'
        e.alert = 4
      }
    }
    if (!hit) {
      // miss soft
    }
    setTimeout(function () {
      if (running) hero.setClip(Math.hypot(joy.x, joy.y) > 0.15 ? 'walk' : 'idle')
    }, 280)
  }

  function updateEnemies(dt) {
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i]
      if (!e.alive) continue
      e.atkCd = Math.max(0, e.atkCd - dt)
      e.alert = Math.max(0, e.alert - dt)
      var dist = Math.hypot(e.x - player.x, e.z - player.z)
      var y = field.heightAt(e.x, e.z)

      if (e.kind === 'spirit') {
        // Avoidant: flee when close
        if (dist < 9) {
          var ang = Math.atan2(e.x - player.x, e.z - player.z)
          e.tx = e.x + Math.sin(ang) * 6
          e.tz = e.z + Math.cos(ang) * 6
        } else if (Math.random() < dt * 0.4) {
          e.tx = e.homeX + (Math.random() - 0.5) * 16
          e.tz = e.homeZ + (Math.random() - 0.5) * 16
        }
      } else {
        // Drone / elite: patrol → alert → short chase
        if (dist < (e.elite ? 16 : 12) || e.alert > 0) {
          e.state = 'chase'
          e.tx = player.x
          e.tz = player.z
          if (dist < (e.elite ? 2.6 : 2.2) && e.atkCd <= 0 && player.alive) {
            e.atkCd = e.elite ? 1.1 : 1.35
            player.hp -= e.elite ? 16 : 10
            camShake = 0.28
            if (hitFlash) {
              hitFlash.classList.add('on')
              setTimeout(function () { hitFlash.classList.remove('on') }, 90)
            }
            sfx.play('sfx.hit', 0.55)
            var dapi = deviceApi()
            if (dapi) dapi.vibrate(28)
            updateHud()
            if (player.hp <= 0) {
              player.hp = 0
              player.alive = false
              endRun(false)
            }
          }
        } else if (Math.random() < dt * 0.35) {
          e.state = 'wander'
          var pa = Math.random() * Math.PI * 2
          e.tx = e.homeX + Math.cos(pa) * 10
          e.tz = e.homeZ + Math.sin(pa) * 10
        }
      }

      var spd = e.elite ? 4.2 : e.kind === 'drone' ? 3.6 : 3.2
      if (e.kind === 'spirit' && dist < 9) spd = 5.2
      var dx = e.tx - e.x
      var dz = e.tz - e.z
      var len = Math.hypot(dx, dz) || 1
      var moving = len > 0.4
      if (moving) {
        e.x += (dx / len) * spd * dt
        e.z += (dz / len) * spd * dt
        var cl = field.clamp(e.x, e.z, 4)
        e.x = cl.x
        e.z = cl.z
      }
      e.root.position.set(e.x, y + (e.lift || 0), e.z)
      e.root.rotation.y = Math.atan2(dx, dz)
      if (e.elite) e.root.rotation.y += dt * 0.8
      if (e.handle) {
        var clip = moving ? 'walk' : 'idle'
        if (e.handle.getClip() !== 'hit' && e.handle.getClip() !== 'death') {
          if (e.handle.getClip() !== clip) e.handle.setClip(clip)
        }
        e.handle.update(dt)
      }
    }
  }

  function endRun(victory) {
    running = false
    paused = false
    ambience.stop()
    var pct = completionPct()
    if (pct > bestPct) bestPct = pct
    persist()
    if (endEl) endEl.hidden = false
    if (endEyebrow) endEyebrow.textContent = victory ? 'QUEST CLEAR' : 'JOURNEY'
    if (endTitle) endTitle.textContent = victory ? '主线完成' : '漫游结算'
    if (endBody) {
      endBody.textContent =
        '完成度 ' +
        pct +
        '% · 发现 ' +
        discoveredCount +
        '/' +
        landmarkDefs.length +
        ' · 收集 ' +
        collectedCount +
        '/' +
        COLLECT_TOTAL +
        (eliteDown ? ' · 精英已击败' : ' · 精英未挑战')
    }
    var d = deviceApi()
    if (d && d.releaseWakeLock) d.releaseWakeLock()
  }

  function checkQuestsComplete() {
    if (
      discoveredCount >= QUEST_LANDMARKS &&
      collectedCount >= QUEST_COLLECT &&
      eliteDown >= 0
    ) {
      // Mainline exploration can complete without elite; elite is optional.
      // Soft celebrate when both explore quests done.
      if (discoveredCount >= QUEST_LANDMARKS && collectedCount >= QUEST_COLLECT) {
        if (!player._questToast) {
          player._questToast = true
          showToast('探索主线已完成')
          sfx.play('sfx.win', 0.5)
          pushFeed('<strong>主线</strong> 探索任务完成（精英可选）', 'discover')
        }
      }
    }
  }

  function resize() {
    var w = Math.max(window.innerWidth || 0, root.clientWidth || 0, 2)
    var h = Math.max(window.innerHeight || 0, root.clientHeight || 0, 2)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(w, h, true)
  }
  window.addEventListener('resize', resize)
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(resize).observe(root)
  }
  resize()

  // Controls
  var joyId = null
  var lookId = null
  var ox = 0
  var oy = 0
  var lx = 0
  var ly = 0

  function onPointerDown(e) {
    if (!running || paused) return
    if (e.clientX < window.innerWidth * 0.45 && joyId == null) {
      joyId = e.pointerId
      ox = e.clientX
      oy = e.clientY
    } else if (lookId == null) {
      lookId = e.pointerId
      lx = e.clientX
      ly = e.clientY
    }
  }
  function onPointerMove(e) {
    if (e.pointerId === joyId) {
      var dx = (e.clientX - ox) / 48
      var dy = (e.clientY - oy) / 48
      var len = Math.hypot(dx, dy) || 1
      var s = Math.min(1, len)
      joy.x = (dx / len) * s
      joy.y = (dy / len) * s
      if (joyKnob) joyKnob.style.transform = 'translate(' + joy.x * 28 + 'px,' + joy.y * 28 + 'px)'
    }
    if (e.pointerId === lookId) {
      look.yaw -= (e.clientX - lx) * 0.0032
      look.pitch = Math.max(0.18, Math.min(1.2, look.pitch + (e.clientY - ly) * 0.0032))
      lx = e.clientX
      ly = e.clientY
    }
  }
  function onPointerUp(e) {
    if (e.pointerId === joyId) {
      joyId = null
      joy.x = 0
      joy.y = 0
      if (joyKnob) joyKnob.style.transform = 'translate(0,0)'
    }
    if (e.pointerId === lookId) lookId = null
  }
  root.addEventListener('pointerdown', onPointerDown)
  root.addEventListener('pointermove', onPointerMove)
  root.addEventListener('pointerup', onPointerUp)
  root.addEventListener('pointercancel', onPointerUp)

  window.addEventListener('keydown', function (e) {
    keys[e.code] = true
    if (e.code === 'Space' || e.code === 'KeyF') tryAttack()
  })
  window.addEventListener('keyup', function (e) {
    keys[e.code] = false
  })
  if (btnAttack) btnAttack.addEventListener('click', function () {
    unlock()
    tryAttack()
  })

  document.addEventListener('visibilitychange', function () {
    if (document.hidden && running) {
      paused = true
      if (pauseEl) pauseEl.hidden = false
    }
  })

  var clock = new THREE.Clock()
  var stepAcc = 0

  function tick() {
    requestAnimationFrame(tick)
    var dt = Math.min(0.05, clock.getDelta())
    if (!running || paused) {
      renderer.render(scene, camera)
      return
    }

    // Keyboard merge
    var kx = 0
    var ky = 0
    if (keys.KeyA || keys.ArrowLeft) kx -= 1
    if (keys.KeyD || keys.ArrowRight) kx += 1
    if (keys.KeyW || keys.ArrowUp) ky -= 1
    if (keys.KeyS || keys.ArrowDown) ky += 1
    if (kx || ky) {
      var kl = Math.hypot(kx, ky) || 1
      joy.x = kx / kl
      joy.y = ky / kl
    }

    player.atkCd = Math.max(0, player.atkCd - dt)
    player.sprinting = !!(keys.ShiftLeft || keys.ShiftRight) && player.stamina > 5
    var speed = player.sprinting ? SPRINT : MOVE
    if (player.sprinting) player.stamina = Math.max(0, player.stamina - dt * 28)
    else player.stamina = Math.min(100, player.stamina + dt * 18)

    // Soft accel / decel for less skatey feel
    var joyLen = Math.hypot(joy.x, joy.y)
    var targetJx = joyLen > 0.12 ? joy.x : 0
    var targetJy = joyLen > 0.12 ? joy.y : 0
    var blend = Math.min(1, dt * 10)
    moveVel.x += (targetJx - moveVel.x) * blend
    moveVel.y += (targetJy - moveVel.y) * blend
    var moving = Math.hypot(moveVel.x, moveVel.y) > 0.08
    edgeWarnCd = Math.max(0, edgeWarnCd - dt)
    if (moving && player.alive) {
      var ang = look.yaw + Math.atan2(moveVel.x, moveVel.y)
      var stepScale = Math.min(1, Math.hypot(moveVel.x, moveVel.y))
      var nx = player.x + Math.sin(ang) * speed * stepScale * dt
      var nz = player.z + Math.cos(ang) * speed * stepScale * dt
      // Slope-aware: sample ahead height — reduce slip on steep faces
      var hy = field.heightAt(nx, nz)
      var slope = Math.abs(hy - player.y)
      if (slope > 2.4) {
        nx = player.x + Math.sin(ang) * speed * stepScale * dt * 0.32
        nz = player.z + Math.cos(ang) * speed * stepScale * dt * 0.32
      }
      var resolved = resolveAABB(nx, nz)
      if (resolved.bounced && edgeWarnCd <= 0) {
        edgeWarnCd = 2.5
        camShake = Math.max(camShake, 0.12)
        pushFeed('<strong>边界</strong> 悬崖与外环水域', 'discover')
      }
      player.x = resolved.x
      player.z = resolved.z
      player.y = field.heightAt(player.x, player.z)
      player.yaw = ang
      hero.setClip(player.sprinting ? 'run' : 'walk')
      stepAcc += dt
      if (stepAcc > (player.sprinting ? 0.28 : 0.4)) {
        stepAcc = 0
        sfx.play('sfx.step', 0.28)
      }
    } else if (player.atkCd <= 0) {
      hero.setClip('idle')
    }

    hero.root.position.set(player.x, player.y, player.z)
    hero.root.rotation.y = player.yaw
    hero.update(dt)

    // Camera third-person + shake + terrain pull-in (avoid clipping hills)
    var dist = 6.2
    var cx = player.x + Math.sin(look.yaw) * Math.cos(look.pitch) * dist
    var cy = player.y + 1.35 + Math.sin(look.pitch) * dist
    var cz = player.z + Math.cos(look.yaw) * Math.cos(look.pitch) * dist
    var camH = field.heightAt(cx, cz)
    if (cy < camH + 1.35) {
      cy = camH + 1.35
      // Pull camera closer when blocked by terrain
      dist = Math.max(3.2, dist - (camH + 1.35 - cy) * 0.5)
      cx = player.x + Math.sin(look.yaw) * Math.cos(look.pitch) * dist
      cz = player.z + Math.cos(look.yaw) * Math.cos(look.pitch) * dist
      cy = Math.max(field.heightAt(cx, cz) + 1.35, player.y + 1.6)
    }
    if (camShake > 0) {
      cx += (Math.random() - 0.5) * camShake * 0.6
      cy += (Math.random() - 0.5) * camShake * 0.4
      camShake = Math.max(0, camShake - dt)
    }
    camera.position.set(cx, cy, cz)
    camera.lookAt(player.x, player.y + 1.15, player.z)
    if (compassNeedle) {
      compassNeedle.style.transform = 'rotate(' + (-look.yaw * 180) / Math.PI + 'deg)'
    }

    // Discover landmarks
    for (var i = 0; i < landmarks.length; i++) {
      var L = landmarks[i]
      if (L.discovered) continue
      if (Math.hypot(L.x - player.x, L.z - player.z) <= L.r) {
        L.discovered = true
        discoveredCount++
        showToast('发现 · ' + L.name)
        pushFeed('<strong>发现</strong> ' + L.name, 'discover')
        sfx.play('sfx.discover', 0.7)
        spawnBurst(L.x, field.heightAt(L.x, L.z) + 1.5, L.z, 0xe8c06a, 14)
        var dapi = deviceApi()
        if (dapi) dapi.vibrate(22)
        persist()
        checkQuestsComplete()
      }
    }

    // Collect
    for (var c = 0; c < collectibles.length; c++) {
      var col = collectibles[c]
      if (!col.alive) continue
      col.bob += dt * 2.4
      col.root.position.y = field.heightAt(col.x, col.z) + 0.55 + Math.sin(col.bob) * 0.12
      col.root.rotation.y += dt * 1.8
      if (Math.hypot(col.x - player.x, col.z - player.z) < 1.35) {
        col.alive = false
        scene.remove(col.root)
        collectedCount++
        sfx.play('sfx.collect', 0.65)
        spawnBurst(col.x, player.y + 1, col.z, col.kind === 'neon' ? 0x44f0d0 : 0xa8f070, 10)
        pushFeed(
          '<strong>拾取</strong> ' + (col.kind === 'neon' ? '霓虹碎片' : '翠晶'),
          'collect',
        )
        persist()
        checkQuestsComplete()
      }
    }

    // Particles
    for (var p = particles.length - 1; p >= 0; p--) {
      var pr = particles[p]
      pr.life -= dt
      pr.mesh.position.x += pr.vx * dt
      pr.mesh.position.y += pr.vy * dt
      pr.mesh.position.z += pr.vz * dt
      pr.vy -= 4 * dt
      if (pr.life <= 0) {
        scene.remove(pr.mesh)
        particles.splice(p, 1)
      }
    }

    updateEnemies(dt)

    var biomeN = field.biomeAt(player.x, player.z)
    applyDayNight(dt, biomeN)
    blendBiomeVisual(biomeN)
    drawMinimap()
    updateHud()

    if (toastTimer > 0) {
      toastTimer -= dt
      if (toastTimer <= 0 && toastEl) toastEl.hidden = true
    }

    renderer.render(scene, camera)
  }
  requestAnimationFrame(tick)

  function startRun(fresh) {
    unlock()
    if (fresh) {
      // Reset world progress for new journey but keep bestPct
      var keepBest = bestPct
      discoveredCount = 0
      collectedCount = 0
      eliteDown = 0
      player._questToast = false
      for (var i = 0; i < landmarks.length; i++) landmarks[i].discovered = false
      for (var c = 0; c < collectibles.length; c++) {
        if (collectibles[c].root.parent) scene.remove(collectibles[c].root)
      }
      spawnCollectibles()
      for (var e = 0; e < enemies.length; e++) {
        if (enemies[e].root.parent) scene.remove(enemies[e].root)
      }
      spawnEnemies()
      player.x = 0
      player.z = 0
      player.y = field.heightAt(0, 0)
      player.hp = 100
      player.stamina = 100
      player.alive = true
      bestPct = keepBest
    }
    if (startEl) startEl.hidden = true
    if (endEl) endEl.hidden = true
    if (pauseEl) pauseEl.hidden = true
    running = true
    paused = false
    clock.getDelta()
    updateHud()
    persist()
  }

  // Boot: restore best + optional mid-run
  var saved = loadProgress()
  if (saved && typeof saved.bestPct === 'number') bestPct = saved.bestPct
  updateHud()

  if (btnStart) {
    btnStart.addEventListener('click', function () {
      if (saved) {
        restoreProgress()
        startRun(false)
      } else {
        startRun(true)
      }
    })
  }
  if (btnAgain) {
    btnAgain.addEventListener('click', function () {
      startRun(true)
    })
  }
  if (btnResume) {
    btnResume.addEventListener('click', function () {
      paused = false
      if (pauseEl) pauseEl.hidden = true
      clock.getDelta()
      unlock()
    })
  }

  // Expose for tests / debugging
  window.__wildsDebug = {
    field: field,
    landmarks: landmarks,
    completionPct: completionPct,
    STORAGE_KEY: STORAGE_KEY,
  }
})()
