;(function () {
  var errEl = document.getElementById('error')
  function fail(msg) {
    errEl.hidden = false
    errEl.textContent = msg
  }
  var need = [
    ['THREE', typeof THREE !== 'undefined'],
    ['PocketWebGLUi', typeof PocketWebGLUi !== 'undefined'],
    ['PocketWebGLVfx', typeof PocketWebGLVfx !== 'undefined'],
    ['PocketWebGLIcons', typeof PocketWebGLIcons !== 'undefined'],
    ['PocketWebGLPortrait', typeof PocketWebGLPortrait !== 'undefined'],
    ['PocketWebGLCc0Pbr', typeof PocketWebGLCc0Pbr !== 'undefined'],
    ['PocketWebGLCc0Hdri', typeof PocketWebGLCc0Hdri !== 'undefined'],
  ]
  for (var i = 0; i < need.length; i++) {
    if (!need[i][1]) {
      fail('缺少 ' + need[i][0])
      return
    }
  }

  var renderer
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
  } catch (e) {
    fail('WebGL 失败：' + (e && e.message ? e.message : String(e)))
    return
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.outputEncoding = THREE.sRGBEncoding
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.domElement.className = 'game'
  document.body.appendChild(renderer.domElement)

  var scene = new THREE.Scene()
  var camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200)
  var hemi = new THREE.HemisphereLight(0xffe6c8, 0x2a2018, 0.35)
  scene.add(hemi)
  var sun = new THREE.DirectionalLight(0xffd8a0, 1.15)
  sun.position.set(8, 14, 4)
  scene.add(sun)

  var Q = 'medium'
  PocketWebGLCc0Hdri.applySky(scene, 'cc0.hdri.sunset', {
    quality: Q,
    renderer: renderer,
  })

  var ground = new THREE.Mesh(
    new THREE.CircleGeometry(18, 64),
    new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 1, metalness: 0.02 }),
  )
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  scene.add(ground)
  PocketWebGLCc0Pbr.apply(ground.material, 'grass', { quality: Q, repeat: 8 })

  var path = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 22),
    new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 1, metalness: 0.04 }),
  )
  path.rotation.x = -Math.PI / 2
  path.position.y = 0.01
  scene.add(path)
  PocketWebGLCc0Pbr.apply(path.material, 'cobble', { quality: Q, repeat: 4 })

  var plaza = new THREE.Mesh(
    new THREE.CircleGeometry(3.4, 48),
    new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 1 }),
  )
  plaza.rotation.x = -Math.PI / 2
  plaza.position.set(0, 0.02, 0)
  scene.add(plaza)
  PocketWebGLCc0Pbr.apply(plaza.material, 'tiles', { quality: Q, repeat: 3 })

  var player = new THREE.Group()
  var body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.3, 0.95, 14),
    new THREE.MeshStandardMaterial({ color: 0x2c6b6a, roughness: 0.45, metalness: 0.15 }),
  )
  body.position.y = 0.55
  player.add(body)
  var head = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0xe8c4a8, roughness: 0.55 }),
  )
  head.position.y = 1.18
  player.add(head)
  var trim = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.03, 8, 16),
    new THREE.MeshStandardMaterial({ color: 0xe8c460, roughness: 0.3, metalness: 0.7 }),
  )
  trim.rotation.x = Math.PI / 2
  trim.position.y = 0.95
  player.add(trim)
  player.position.set(0, 0, 4.2)
  scene.add(player)

  var npcs = [
    { id: 'hero', name: '守庭人', line: '把散落的信物收回中庭。', x: -5.2, z: -1.2 },
    { id: 'scout', name: '斥候', line: '北边小径还有几件没捡。', x: 5.4, z: -0.6 },
    { id: 'mage', name: '术师', line: '金光一闪，就是收齐了。', x: -3.8, z: 6.1 },
    { id: 'tank', name: '盾卫', line: '别站我盾前，会挡视线。', x: 4.6, z: 5.8 },
    { id: 'cleric', name: '医祝', line: '心口那枚是最后一件。', x: -6.8, z: 4.2 },
    { id: 'captain', name: '船长', line: '码头来的货，也在这圈。', x: 6.2, z: 3.4 },
    { id: 'sovereign', name: '王使', line: '集齐二十件，才算礼成。', x: 0, z: -6.5 },
    { id: 'merchant', name: '行商', line: '信物归位，我给你记一笔。', x: -2.2, z: -5.8 },
  ]
  var npcRoots = []
  for (var n = 0; n < npcs.length; n++) {
    var npc = npcs[n]
    var g = new THREE.Group()
    var ped = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.5, 0.12, 20),
      new THREE.MeshStandardMaterial({ color: 0xc4a24a, roughness: 0.4, metalness: 0.55 }),
    )
    ped.position.y = 0.06
    g.add(ped)
    var tex = new THREE.TextureLoader().load(
      PocketWebGLPortrait.url(npc.id, { quality: 'high' }),
    )
    tex.encoding = THREE.sRGBEncoding
    var board = new THREE.Mesh(
      new THREE.PlaneGeometry(1.05, 1.38),
      new THREE.MeshStandardMaterial({
        map: tex,
        transparent: true,
        roughness: 0.65,
      }),
    )
    board.position.y = 1.0
    g.add(board)
    g.position.set(npc.x, 0, npc.z)
    g.userData.board = board
    g.userData.npc = npc
    scene.add(g)
    npcRoots.push(g)
  }

  var pickupCount = 24
  var pickups = []
  var bursts = []
  for (var p = 0; p < pickupCount; p++) {
    var ang = (p / pickupCount) * Math.PI * 2
    var spr = new THREE.Mesh(new THREE.OctahedronGeometry(0.35), new THREE.MeshBasicMaterial({ color: 0xffcd42 }))
    spr.position.set(Math.cos(ang) * 7.2, 0.55, Math.sin(ang) * 7.2)
    spr.userData.alive = true
    spr.userData.baseY = 0.55
    spr.userData.phase = p * 0.7
    scene.add(spr)
    pickups.push(spr)
  }

  var sfx =
    typeof PocketWebGLSfx !== 'undefined' ? PocketWebGLSfx.createPlayer() : null
  var collected = 0
  var keys = Object.create(null)
  var yaw = 0.35
  var talkEl = document.getElementById('talk')
  var talkPor = document.getElementById('talk-por')
  var talkName = document.getElementById('talk-name')
  var talkLine = document.getElementById('talk-line')
  var scoreEl = document.getElementById('score')
  var heartsEl = document.getElementById('hearts')
  var coinEl = document.getElementById('coin-icon')

  coinEl.src = PocketWebGLIcons.url('coin', { quality: 'high' })
  for (var h = 0; h < 3; h++) {
    var himg = document.createElement('img')
    himg.src = PocketWebGLUi.url('ui.heart', { quality: 'high' })
    himg.alt = ''
    heartsEl.appendChild(himg)
  }

  function resize() {
    var w = Math.max(window.innerWidth, 2)
    var h = Math.max(window.innerHeight, 2)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(w, h, true)
  }
  resize()
  window.addEventListener('resize', resize)

  window.addEventListener('keydown', function (e) {
    keys[e.code] = true
    if (sfx && typeof sfx.unlock === 'function') sfx.unlock()
  })
  window.addEventListener('keyup', function (e) {
    keys[e.code] = false
  })
  window.addEventListener('pointerdown', function () {
    if (sfx && typeof sfx.unlock === 'function') sfx.unlock()
  })

  var clock = new THREE.Clock()
  function tick() {
    var dt = Math.min(0.05, clock.getDelta())
    var t = clock.elapsedTime
    var mx = 0
    var mz = 0
    if (keys.KeyW || keys.ArrowUp) mz -= 1
    if (keys.KeyS || keys.ArrowDown) mz += 1
    if (keys.KeyA || keys.ArrowLeft) mx -= 1
    if (keys.KeyD || keys.ArrowRight) mx += 1
    var len = Math.hypot(mx, mz)
    if (len > 0) {
      mx /= len
      mz /= len
      player.position.x += mx * 4.6 * dt
      player.position.z += mz * 4.6 * dt
      player.rotation.y = Math.atan2(mx, mz)
    }
    var lim = 16
    player.position.x = Math.max(-lim, Math.min(lim, player.position.x))
    player.position.z = Math.max(-lim, Math.min(lim, player.position.z))

    camera.position.set(
      player.position.x + Math.sin(yaw) * 7.2,
      4.6,
      player.position.z + Math.cos(yaw) * 7.2,
    )
    camera.lookAt(player.position.x, 0.9, player.position.z)

    var near = null
    var nearD = 2.15
    for (var ni = 0; ni < npcRoots.length; ni++) {
      var ng = npcRoots[ni]
      ng.userData.board.lookAt(camera.position)
      var nd = Math.hypot(
        ng.position.x - player.position.x,
        ng.position.z - player.position.z,
      )
      if (nd < nearD) {
        nearD = nd
        near = ng.userData.npc
      }
    }
    if (near) {
      talkEl.hidden = false
      talkPor.src = PocketWebGLPortrait.url(near.id, { quality: 'high' })
      talkName.textContent = near.name
      talkLine.textContent = near.line
    } else {
      talkEl.hidden = true
    }

    for (var pi = 0; pi < pickups.length; pi++) {
      var pk = pickups[pi]
      if (!pk.userData.alive) continue
      pk.position.y = pk.userData.baseY + Math.sin(t * 2.2 + pk.userData.phase) * 0.12
      var pd = Math.hypot(
        pk.position.x - player.position.x,
        pk.position.z - player.position.z,
      )
      if (pd < 0.85) {
        pk.userData.alive = false
        scene.remove(pk)
        collected++
        scoreEl.textContent = collected + ' / 8'
        bursts.push(
          PocketWebGLVfx.spawnBurst(scene, 'vfx.spark', {
            x: pk.position.x,
            y: 0.8,
            z: pk.position.z,
            count: 10,
            quality: 'high',
          }),
        )
        if (sfx && typeof sfx.play === 'function') {
          try {
            sfx.play('sfx.pickup')
          } catch (e) {
            /* clip optional */
          }
        }
      }
    }
    bursts = bursts.filter(function (b) {
      return b.update(dt)
    })
    renderer.render(scene, camera)
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
})()
