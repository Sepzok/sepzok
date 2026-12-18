;(function () {
  var root = document.body
  var errEl = document.getElementById('error')
  var hud = document.getElementById('hud')
  var hud2d = document.getElementById('hud2d')
  var clips = ['idle', 'walk', 'run', 'attack', 'hit', 'death']
  var variants = ['slim', 'default', 'heavy']
  var looks = ['adventurer', 'scout', 'mage', 'tank', 'runner']
  var sfxIds = [
    'sfx.reload',
    'sfx.dash',
    'sfx.heal',
    'sfx.block',
    'sfx.ui_confirm',
  ]
  var bgmThemes = ['explore', 'battle', 'victory', 'tension']
  var qualities = ['low', 'medium', 'high']
  var sources = ['procedural', 'embedded']
  var clipI = 0
  var varI = 1
  var lookI = 0
  var qualityI = 1
  var sourceI = 0
  var sfxI = 0
  var bgmI = 0
  var propRoots = []
  var envRoots = []
  var enemyHandles = []
  var enemyKinds = ['grunt', 'flyer', 'brute']
  var enemyClipI = 0
  var enemyClips = ['idle', 'walk', 'hit', 'death']

  function fail(msg) {
    if (errEl) {
      errEl.hidden = false
      errEl.textContent = msg
    } else root.textContent = msg
  }

  function clearError() {
    if (errEl) {
      errEl.hidden = true
      errEl.textContent = ''
    }
  }

  var needed = [
    ['THREE', typeof THREE !== 'undefined'],
    ['PocketWebGLAssets', typeof PocketWebGLAssets !== 'undefined'],
    ['PocketWebGLPretty', typeof PocketWebGLPretty !== 'undefined'],
    ['PocketWebGLSfx', typeof PocketWebGLSfx !== 'undefined'],
    ['PocketWebGLBgm', typeof PocketWebGLBgm !== 'undefined'],
    ['PocketWebGLProps', typeof PocketWebGLProps !== 'undefined'],
    ['PocketWebGLEnemy', typeof PocketWebGLEnemy !== 'undefined'],
    ['PocketWebGLEnv', typeof PocketWebGLEnv !== 'undefined'],
    ['PocketWebGLCharacter', typeof PocketWebGLCharacter !== 'undefined'],
  ]
  for (var n = 0; n < needed.length; n++) {
    if (!needed[n][1]) {
      fail('缺少 ' + needed[n][0] + '：检查 index.html 脚本顺序')
      return
    }
  }
  if (PocketWebGLCharacter.looks && PocketWebGLCharacter.looks.length) {
    looks = PocketWebGLCharacter.looks.slice()
  }
  if (PocketWebGLCharacter.variants && PocketWebGLCharacter.variants.length) {
    variants = PocketWebGLCharacter.variants.slice()
  }
  if (PocketWebGLCharacter.qualities && PocketWebGLCharacter.qualities.length) {
    qualities = PocketWebGLCharacter.qualities.slice()
  }
  if (PocketWebGLCharacter.sources && PocketWebGLCharacter.sources.length) {
    sources = PocketWebGLCharacter.sources.slice()
  }

  var host = document.createElement('div')
  host.className = 'canvas-host'
  root.insertBefore(host, root.firstChild)

  var renderer
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true })
  } catch (e) {
    fail('WebGL 失败：' + (e && e.message ? e.message : String(e)))
    return
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  PocketWebGLPretty.configureRenderer(renderer)
  host.appendChild(renderer.domElement)

  var scene = new THREE.Scene()
  var camera = new THREE.PerspectiveCamera(48, 1, 0.1, 100)
  camera.position.set(4.2, 2.4, 6.2)
  camera.lookAt(0, 0.9, 0)
  scene.add(new THREE.HemisphereLight(0xbdd4ff, 0x223344, 0.5))
  var key = new THREE.DirectionalLight(0xfff2e0, 1.05)
  key.position.set(4, 8, 3)
  key.castShadow = true
  scene.add(key)

  var sfx = PocketWebGLSfx.createPlayer()
  var bgm = PocketWebGLBgm.createPlayer({ quality: qualities[qualityI] })
  var hero = null
  var clock = new THREE.Clock()

  var rebuildToken = 0
  function rebuildHero() {
    var token = ++rebuildToken
    if (hero) {
      scene.remove(hero.root)
      hero = null
    }
    var opts = {
      color: 0xd8efe8,
      accent: 0xf0b429,
      variant: variants[varI],
      look: looks[lookI],
      quality: qualities[qualityI],
      source: sources[sourceI],
    }
    return PocketWebGLCharacter.createHeroAsync(opts)
      .then(function (h) {
        if (token !== rebuildToken) return
        clearError()
        hero = h
        hero.root.position.set(0, 0, 0)
        scene.add(hero.root)
        hero.setClip(clips[clipI])
        status()
      })
      .catch(function (e) {
        if (token !== rebuildToken) return
        fail(e && e.message ? e.message : String(e))
      })
  }

  // Textured spheres
  var mats = [
    'ground.grass.albedo',
    'mat.brick.albedo',
    'mat.metal.albedo',
    'mat.roof.albedo',
    'mat.asphalt.albedo',
    'mat.snow.albedo',
  ]
  var loader = new THREE.TextureLoader()
  for (var i = 0; i < mats.length; i++) {
    ;(function (id, ix) {
      var mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.35, 24, 18),
        new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 0.55 }),
      )
      mesh.position.set(-2.5 + ix * 1.0, 0.4, -1.2)
      mesh.castShadow = true
      scene.add(mesh)
      loader.load(PocketWebGLAssets.url(id), function (tex) {
        tex.encoding = THREE.sRGBEncoding
        mesh.material.map = tex
        mesh.material.needsUpdate = true
      })
    })(mats[i], i)
  }

  function rebuildProps() {
    for (var r = 0; r < propRoots.length; r++) {
      scene.remove(propRoots[r])
    }
    propRoots = []
    var propIds = PocketWebGLProps.list()
    var q = qualities[qualityI]
    for (var p = 0; p < propIds.length; p++) {
      var prop = PocketWebGLProps.spawn(propIds[p], {
        scale: 0.45,
        quality: q,
      })
      prop.position.set(-4 + (p % 8) * 1.05, 0, 1.4 + Math.floor(p / 8) * 1.1)
      scene.add(prop)
      propRoots.push(prop)
    }
  }
  rebuildProps()

  function rebuildEnv() {
    for (var er = 0; er < envRoots.length; er++) scene.remove(envRoots[er])
    envRoots = []
    var envIds = PocketWebGLEnv.list()
    var qe = qualities[qualityI]
    for (var ei = 0; ei < envIds.length; ei++) {
      var env = PocketWebGLEnv.spawn(envIds[ei], {
        scale: 0.35,
        quality: qe,
      })
      env.position.set(-3.5 + ei * 1.35, 0, 3.2)
      scene.add(env)
      envRoots.push(env)
    }
  }
  rebuildEnv()

  function rebuildEnemies() {
    for (var eh = 0; eh < enemyHandles.length; eh++) {
      scene.remove(enemyHandles[eh].root)
    }
    enemyHandles = []
    var qn = qualities[qualityI]
    for (var ek = 0; ek < enemyKinds.length; ek++) {
      var en = PocketWebGLEnemy.createEnemy({
        kind: enemyKinds[ek],
        quality: qn,
      })
      en.root.position.set(-2 + ek * 1.8, 0, -2.6)
      en.setClip(enemyClips[enemyClipI % enemyClips.length])
      scene.add(en.root)
      enemyHandles.push(en)
    }
  }
  rebuildEnemies()

  // Ground with tile.grass as plane color map
  var ground = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 16),
    new THREE.MeshStandardMaterial({ color: 0x1a2a22, roughness: 0.95 }),
  )
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  scene.add(ground)
  rebuildHero()

  PocketWebGLPretty.applySkyAndEnv(scene, renderer, { preset: 'noon' }).catch(
    function (e) {
      fail(e && e.message ? e.message : String(e))
    },
  )

  // System text
  var ctx = hud2d.getContext('2d')
  function drawSystemText(ctx, score, caption) {
    ctx.save()
    ctx.fillStyle = '#fff'
    ctx.textBaseline = 'middle'
    ctx.shadowColor = 'rgba(0, 0, 0, 0.9)'
    ctx.shadowBlur = 3
    ctx.font = 'bold 26px system-ui, sans-serif'
    ctx.fillText(score, 200, 20, 110)
    ctx.font = '16px system-ui, sans-serif'
    ctx.fillText(caption, 8, 64, 234)
    ctx.restore()
  }
  function paintHud2d() {
    if (!ctx) return
    ctx.clearRect(0, 0, hud2d.width, hud2d.height)
    drawSystemText(ctx, '128', '你好世界，欢迎来到随造！')
  }
  paintHud2d()

  function status() {
    if (!hud) return
    hud.textContent =
      'clip=' +
      clips[clipI] +
      ' · q=' +
      qualities[qualityI] +
      ' · src=' +
      sources[sourceI] +
      ' · look=' +
      looks[lookI] +
      ' · variant=' +
      variants[varI] +
      ' · sfx=' +
      sfxIds[sfxI] +
      ' · bgm=' +
      bgmThemes[bgmI] +
      ' · props=' +
      PocketWebGLProps.list().length +
      ' · env=' +
      PocketWebGLEnv.list().length +
      ' · enemy=' +
      enemyClips[enemyClipI % enemyClips.length] +
      ' · q-synced'
  }
  status()

  function unlockAll() {
    sfx.unlock()
    bgm.unlock()
  }

  document.getElementById('btn-clip').onclick = function () {
    unlockAll()
    if (!hero) return
    clipI = (clipI + 1) % clips.length
    hero.setClip(clips[clipI])
    status()
  }
  document.getElementById('btn-quality').onclick = function () {
    unlockAll()
    qualityI = (qualityI + 1) % qualities.length
    var q = qualities[qualityI]
    // Cover Wave1 modules: bgm / ui / props (+ character)
    if (typeof bgm.setQuality === 'function') bgm.setQuality(q)
    else bgm = PocketWebGLBgm.createPlayer({ quality: q })
    rebuildProps()
    rebuildEnv()
    rebuildEnemies()
    paintHud2d()
    rebuildHero()
    status()
  }
  document.getElementById('btn-source').onclick = function () {
    unlockAll()
    sourceI = (sourceI + 1) % sources.length
    rebuildHero()
    status()
  }
  document.getElementById('btn-look').onclick = function () {
    unlockAll()
    lookI = (lookI + 1) % looks.length
    rebuildHero()
    status()
  }
  document.getElementById('btn-variant').onclick = function () {
    unlockAll()
    varI = (varI + 1) % variants.length
    rebuildHero()
    status()
  }
  document.getElementById('btn-sfx').onclick = function () {
    unlockAll()
    sfxI = (sfxI + 1) % sfxIds.length
    sfx.play(sfxIds[sfxI])
    status()
  }
  document.getElementById('btn-bgm').onclick = function () {
    unlockAll()
    bgmI = (bgmI + 1) % bgmThemes.length
    bgm.play(bgmThemes[bgmI])
    status()
  }
  var btnEnemy = document.getElementById('btn-enemy')
  if (btnEnemy) {
    btnEnemy.onclick = function () {
      unlockAll()
      enemyClipI = (enemyClipI + 1) % enemyClips.length
      for (var ei = 0; ei < enemyHandles.length; ei++) {
        enemyHandles[ei].setClip(enemyClips[enemyClipI])
      }
      status()
    }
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

  function tick() {
    var dt = Math.min(0.05, clock.getDelta())
    if (hero) hero.update(dt)
    for (var ei = 0; ei < enemyHandles.length; ei++) {
      enemyHandles[ei].update(dt)
    }
    renderer.render(scene, camera)
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
})()
