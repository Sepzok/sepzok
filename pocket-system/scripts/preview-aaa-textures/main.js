;(function () {
  var ROOT = '../../third_party/polyhaven-cc0-world'
  var PACKS = [
    'nature',
    'urban',
    'interior',
    'scifi',
    'fantasy',
    'horror',
    'arid',
    'industrial',
  ]
  var LABELS = {
    nature: '自然生存',
    urban: '都市现代',
    interior: '室内',
    scifi: '科幻太空',
    fantasy: '奇幻中世',
    horror: '恐怖衰败',
    arid: '荒漠极地',
    industrial: '工业竞速',
    hdri: '世界天空',
  }

  var state = { pack: 'nature', items: [], selected: null, notes: {} }
  var scene = null
  var renderer = null
  var mesh = null
  var camera = null

  function $(id) {
    return document.getElementById(id)
  }

  function albedoUrl(pack, id) {
    return ROOT + '/pbr/' + pack + '/high/' + id + '.albedo.jpg'
  }
  function mapUrl(pack, id, key) {
    return ROOT + '/pbr/' + pack + '/high/' + id + '.' + key + '.jpg'
  }
  function hdriUrl(id) {
    return ROOT + '/hdri/medium/' + id + '.jpg'
  }

  function setStatus(t) {
    $('status').textContent = t
  }

  function loadJson(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error(url + ' → ' + r.status)
      return r.json()
    })
  }

  function renderChips() {
    var nav = $('chips')
    nav.innerHTML = ''
    PACKS.concat(['hdri']).forEach(function (id) {
      var b = document.createElement('button')
      b.type = 'button'
      b.className = 'chip'
      b.textContent = LABELS[id]
      b.setAttribute('aria-pressed', id === state.pack ? 'true' : 'false')
      b.addEventListener('click', function () {
        state.pack = id
        state.selected = null
        renderChips()
        loadPack()
      })
      nav.appendChild(b)
    })
  }

  function renderGrid() {
    var grid = $('grid')
    grid.innerHTML = ''
    state.items.forEach(function (it) {
      var btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'card' + (state.selected && state.selected.id === it.id ? ' is-on' : '')
      var img = document.createElement('img')
      img.alt = it.id
      img.src = it.thumb
      var cap = document.createElement('div')
      cap.className = 'cap'
      cap.innerHTML = '<strong>' + it.id + '</strong><span>' + (it.ph || it.genre || '') + '</span>'
      btn.appendChild(img)
      btn.appendChild(cap)
      btn.addEventListener('click', function () {
        state.selected = it
        renderGrid()
        showDetail(it)
      })
      grid.appendChild(btn)
    })
  }

  function ensureSphere() {
    if (renderer || typeof THREE === 'undefined') return
    var canvas = $('sphere')
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(420, 420, false)
    scene = new THREE.Scene()
    scene.background = new THREE.Color(0x1a1f24)
    camera = new THREE.PerspectiveCamera(35, 1, 0.1, 20)
    camera.position.set(0, 0.15, 2.6)
    scene.add(new THREE.AmbientLight(0xffffff, 0.35))
    var key = new THREE.DirectionalLight(0xfff4e6, 1.15)
    key.position.set(2.2, 2.4, 1.6)
    scene.add(key)
    var fill = new THREE.DirectionalLight(0x9bb6d4, 0.35)
    fill.position.set(-2, 0.4, -1.2)
    scene.add(fill)
    mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.85, 64, 48),
      new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 1, metalness: 0.04 }),
    )
    scene.add(mesh)
    function tick() {
      if (mesh) mesh.rotation.y += 0.006
      renderer.render(scene, camera)
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }

  function applySphere(it) {
    ensureSphere()
    if (!mesh || typeof THREE === 'undefined') return
    if (it.kind === 'hdri') {
      var loader = new THREE.TextureLoader()
      loader.load(it.thumb, function (tex) {
        tex.mapping = THREE.EquirectangularReflectionMapping
        tex.colorSpace = THREE.SRGBColorSpace || THREE.sRGBEncoding
        scene.background = tex
        mesh.material = new THREE.MeshStandardMaterial({
          color: 0xc8c8c8,
          roughness: 0.15,
          metalness: 0.85,
          envMap: tex,
          envMapIntensity: 1,
        })
      })
      return
    }
    scene.background = new THREE.Color(0x1a1f24)
    var loader = new THREE.TextureLoader()
    Promise.all([
      new Promise(function (res) { loader.load(mapUrl(it.pack, it.id, 'albedo'), res) }),
      new Promise(function (res) { loader.load(mapUrl(it.pack, it.id, 'normal'), res) }),
      new Promise(function (res) { loader.load(mapUrl(it.pack, it.id, 'rough'), res) }),
    ]).then(function (texs) {
      texs[0].colorSpace = THREE.SRGBColorSpace || THREE.sRGBEncoding
      texs[0].wrapS = texs[0].wrapT = THREE.RepeatWrapping
      texs[1].wrapS = texs[1].wrapT = THREE.RepeatWrapping
      texs[2].wrapS = texs[2].wrapT = THREE.RepeatWrapping
      if (THREE.NoColorSpace != null) {
        texs[1].colorSpace = THREE.NoColorSpace
        texs[2].colorSpace = THREE.NoColorSpace
      }
      var metal = /metal|iron|rust|grate|plate|shut|container/i.test(it.ph + it.id) ? 0.65 : 0.04
      mesh.material = new THREE.MeshStandardMaterial({
        map: texs[0],
        normalMap: texs[1],
        roughnessMap: texs[2],
        roughness: 1,
        metalness: metal,
      })
    })
  }

  function showDetail(it) {
    $('detail').hidden = false
    $('d-title').textContent = it.id
    $('d-meta').textContent = (it.pack || 'hdri') + ' · ' + (it.ph || '') + (it.page ? ' · ' + it.page : '')
    if (it.kind === 'hdri') {
      $('d-albedo').src = it.thumb
      $('d-normal').removeAttribute('src')
      $('d-rough').removeAttribute('src')
    } else {
      $('d-albedo').src = mapUrl(it.pack, it.id, 'albedo')
      $('d-normal').src = mapUrl(it.pack, it.id, 'normal')
      $('d-rough').src = mapUrl(it.pack, it.id, 'rough')
    }
    var key = (it.pack || 'hdri') + '/' + it.id
    $('d-notes').value = state.notes[key] || ''
    applySphere(it)
  }

  $('d-close').addEventListener('click', function () {
    $('detail').hidden = true
    state.selected = null
    renderGrid()
  })
  $('d-notes').addEventListener('input', function () {
    if (!state.selected) return
    var key = (state.selected.pack || 'hdri') + '/' + state.selected.id
    state.notes[key] = $('d-notes').value
    try {
      localStorage.setItem('aaa-tex-notes', JSON.stringify(state.notes))
    } catch (e) {}
  })

  function loadPack() {
    $('detail').hidden = true
    if (state.pack === 'hdri') {
      loadJson(ROOT + '/hdri/manifest.json')
        .then(function (man) {
          state.items = (man.skies || []).map(function (s) {
            return {
              kind: 'hdri',
              id: s.id,
              ph: s.ph,
              genre: s.genre,
              page: s.page,
              thumb: hdriUrl(s.id),
            }
          })
          setStatus('HDRI ' + state.items.length + ' 张')
          renderGrid()
        })
        .catch(function (e) {
          setStatus('尚未生成 HDRI：' + e.message)
          state.items = []
          renderGrid()
        })
      return
    }
    loadJson(ROOT + '/pbr/' + state.pack + '/manifest.json')
      .then(function (man) {
        state.items = (man.materials || []).map(function (m) {
          return {
            kind: 'pbr',
            pack: state.pack,
            id: m.id,
            ph: m.ph,
            page: m.page,
            thumb: albedoUrl(state.pack, m.id),
          }
        })
        setStatus(LABELS[state.pack] + ' · ' + state.items.length + ' 材质')
        renderGrid()
      })
      .catch(function (e) {
        setStatus('尚未下载 ' + state.pack + '：' + e.message)
        state.items = []
        renderGrid()
      })
  }

  try {
    state.notes = JSON.parse(localStorage.getItem('aaa-tex-notes') || '{}')
  } catch (e) {
    state.notes = {}
  }
  renderChips()
  loadPack()
})()
