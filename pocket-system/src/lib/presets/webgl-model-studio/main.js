;(function () {
  var STORAGE = 'sepzok-webgl-model-studio-v1'
  var SNAP = 0.25
  var SHAPES = [
    { id: 'box', label: '方块' },
    { id: 'sphere', label: '球' },
    { id: 'cylinder', label: '柱' },
    { id: 'cone', label: '锥' },
    { id: 'hex', label: '六棱' },
    { id: 'plane', label: '薄板' },
    { id: 'torus', label: '环' },
  ]
  var KITS = [
    { id: 'crate', label: '木箱' },
    { id: 'coin', label: '金币' },
    { id: 'pillar', label: '石柱' },
    { id: 'lamp', label: '路灯' },
    { id: 'tree', label: '树' },
  ]
  var COLORS = [
    { id: 'wood', label: '木', hex: 0xb8895a },
    { id: 'stone', label: '石', hex: 0x8a8680 },
    { id: 'metal', label: '铁', hex: 0x6e7580 },
    { id: 'gold', label: '金', hex: 0xd4a017 },
    { id: 'leaf', label: '叶', hex: 0x4f7a3e },
    { id: 'brick', label: '砖', hex: 0xa24b3a },
    { id: 'snow', label: '雪', hex: 0xe8e2d6 },
    { id: 'ink', label: '墨', hex: 0x2a241c },
    { id: 'cloth', label: '布', hex: 0x4d6a8a },
    { id: 'clay', label: '陶', hex: 0xc4724a },
  ]
  var XFORMS = [
    { key: 'x', label: '左右', min: -4, max: 4, group: 'pos' },
    { key: 'y', label: '高低', min: 0, max: 4, group: 'pos' },
    { key: 'z', label: '前后', min: -4, max: 4, group: 'pos' },
    { key: 'rx', label: '绕 X', min: -180, max: 180, group: 'rot' },
    { key: 'ry', label: '绕 Y', min: -180, max: 180, group: 'rot' },
    { key: 'rz', label: '绕 Z', min: -180, max: 180, group: 'rot' },
    { key: 'sx', label: '宽', min: 0.15, max: 3, group: 'scale' },
    { key: 'sy', label: '高', min: 0.15, max: 3, group: 'scale' },
    { key: 'sz', label: '深', min: 0.15, max: 3, group: 'scale' },
  ]

  var root = document.body
  var errEl = document.getElementById('error')
  var toastEl = document.getElementById('toast')
  var studio = document.getElementById('studio')

  function fail(msg) {
    if (errEl) {
      errEl.hidden = false
      errEl.textContent = msg
    } else {
      root.textContent = msg
    }
  }

  function toast(msg, kind) {
    if (!toastEl) return
    toastEl.hidden = false
    toastEl.textContent = msg
    toastEl.classList.toggle('is-error', kind === 'error')
    clearTimeout(toast._t)
    toast._t = setTimeout(function () {
      toastEl.hidden = true
    }, 2200)
  }

  if (typeof THREE === 'undefined') {
    fail('Three.js 未加载')
    return
  }
  if (typeof PocketWebGLPretty === 'undefined' || typeof PocketWebGLAssets === 'undefined') {
    fail('缺少 prettyPipeline / starterAssets')
    return
  }
  if (typeof PocketWebGLModelExport === 'undefined') {
    fail('缺少 modelExport.js')
    return
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE)
      return raw ? JSON.parse(raw) : null
    } catch (e) {
      return null
    }
  }

  function saveState() {
    try {
      localStorage.setItem(
        STORAGE,
        JSON.stringify({
          parts: state.parts,
          selectedId: state.selectedId,
          snap: state.snap,
          nextId: state.nextId,
        }),
      )
    } catch (e) {
      /* preview / private mode */
    }
  }

  function defaultCrate() {
    return {
      id: 'p1',
      name: '木箱',
      kind: 'box',
      pos: [0, 0.5, 0],
      rot: [0, 0, 0],
      scale: [1, 1, 1],
      color: 0xb8895a,
      roughness: 0.72,
      metalness: 0.04,
    }
  }

  function num3(arr, fallback) {
    if (!arr || arr.length < 3) return fallback.slice()
    return [
      Number(arr[0]) || 0,
      Number(arr[1]) || 0,
      Number(arr[2]) || 0,
    ]
  }

  function knownKind(kind) {
    for (var i = 0; i < SHAPES.length; i++) if (SHAPES[i].id === kind) return kind
    return 'box'
  }

  function normalizePart(raw, index) {
    if (!raw || typeof raw !== 'object') return null
    var kind = knownKind(raw.kind)
    var color = typeof raw.color === 'number' ? raw.color : 0xb8895a
    return {
      id: typeof raw.id === 'string' && raw.id ? raw.id : 'p' + (index + 1),
      name: typeof raw.name === 'string' && raw.name ? raw.name : kind,
      kind: kind,
      pos: num3(raw.pos, [0, 0.5, 0]),
      rot: num3(raw.rot, [0, 0, 0]),
      scale: num3(raw.scale, [1, 1, 1]),
      color: color,
      roughness: typeof raw.roughness === 'number' ? raw.roughness : 0.7,
      metalness: typeof raw.metalness === 'number' ? raw.metalness : 0.05,
    }
  }

  var saved = loadState() || {}
  var loadedParts = Array.isArray(saved.parts)
    ? saved.parts.map(normalizePart).filter(Boolean)
    : []
  var state = {
    parts: loadedParts.length ? loadedParts : [defaultCrate()],
    selectedId: saved.selectedId || (loadedParts[0] && loadedParts[0].id) || 'p1',
    snap: saved.snap !== false,
    nextId: typeof saved.nextId === 'number' ? saved.nextId : loadedParts.length + 1,
  }
  if (
    !state.parts.some(function (p) {
      return p.id === state.selectedId
    })
  ) {
    state.selectedId = state.parts[0] ? state.parts[0].id : ''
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
  PocketWebGLPretty.configureRenderer(renderer, { exposure: 1.02 })
  canvasHost.appendChild(renderer.domElement)

  var scene = new THREE.Scene()
  var camera = new THREE.PerspectiveCamera(45, 1, 0.1, 80)
  var yaw = 0.7
  var pitch = 0.28
  var dist = 6.2
  var dragging = false
  var dragMoved = false
  var lastX = 0
  var lastY = 0

  scene.add(new THREE.HemisphereLight(0xbdd4ff, 0x223344, 0.42))
  var key = new THREE.DirectionalLight(0xfff2e0, 1.05)
  key.position.set(5, 8, 4)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  scene.add(key)

  var ground = new THREE.Mesh(
    new THREE.PlaneGeometry(22, 22),
    new THREE.MeshStandardMaterial({ color: 0x6a7a52, roughness: 0.92, metalness: 0.04 }),
  )
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  ground.userData.skipPick = true
  scene.add(ground)

  var grid = new THREE.GridHelper(12, 24, 0x8a7a64, 0xc9bfb0)
  grid.position.y = 0.002
  grid.userData.skipPick = true
  scene.add(grid)

  var exportRoot = new THREE.Group()
  exportRoot.name = 'prop'
  scene.add(exportRoot)

  var meshById = {}
  var raycaster = new THREE.Raycaster()
  var pointer = new THREE.Vector2()

  function shapeLabel(kind) {
    for (var i = 0; i < SHAPES.length; i++) if (SHAPES[i].id === kind) return SHAPES[i].label
    return kind
  }

  function makeGeometry(kind) {
    if (kind === 'sphere') return new THREE.SphereGeometry(0.5, 24, 16)
    if (kind === 'cylinder') return new THREE.CylinderGeometry(0.4, 0.4, 1, 20)
    if (kind === 'cone') return new THREE.ConeGeometry(0.45, 1, 20)
    if (kind === 'hex') return new THREE.CylinderGeometry(0.48, 0.48, 1, 6)
    if (kind === 'plane') return new THREE.BoxGeometry(1, 0.08, 1)
    if (kind === 'torus') return new THREE.TorusGeometry(0.42, 0.14, 12, 24)
    return new THREE.BoxGeometry(1, 1, 1)
  }

  function hexToRgb(hex) {
    return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255]
  }

  function applyPartToMesh(part, mesh) {
    mesh.position.set(part.pos[0], part.pos[1], part.pos[2])
    mesh.rotation.set(
      (part.rot[0] * Math.PI) / 180,
      (part.rot[1] * Math.PI) / 180,
      (part.rot[2] * Math.PI) / 180,
    )
    mesh.scale.set(part.scale[0], part.scale[1], part.scale[2])
    mesh.material.color.setHex(part.color)
    mesh.material.roughness = part.roughness
    mesh.material.metalness = part.metalness
    mesh.material.emissive.setHex(part.id === state.selectedId ? 0x3a2a14 : 0x000000)
    mesh.material.emissiveIntensity = part.id === state.selectedId ? 0.18 : 0
    mesh.userData.partId = part.id
  }

  function rebuildMeshes() {
    var keep = {}
    var i
    for (i = 0; i < state.parts.length; i++) {
      var part = state.parts[i]
      keep[part.id] = true
      var mesh = meshById[part.id]
      if (!mesh || mesh.userData.kind !== part.kind) {
        if (mesh) exportRoot.remove(mesh)
        mesh = new THREE.Mesh(
          makeGeometry(part.kind),
          new THREE.MeshStandardMaterial({
            color: part.color,
            roughness: part.roughness,
            metalness: part.metalness,
          }),
        )
        mesh.castShadow = true
        mesh.receiveShadow = true
        mesh.userData.kind = part.kind
        exportRoot.add(mesh)
        meshById[part.id] = mesh
      }
      applyPartToMesh(part, mesh)
    }
    Object.keys(meshById).forEach(function (id) {
      if (!keep[id]) {
        exportRoot.remove(meshById[id])
        delete meshById[id]
      }
    })
  }

  function selected() {
    for (var i = 0; i < state.parts.length; i++) {
      if (state.parts[i].id === state.selectedId) return state.parts[i]
    }
    return null
  }

  function selectId(id) {
    state.selectedId = id
    rebuildMeshes()
    renderList()
    syncSliders()
    syncColorChips()
    saveState()
  }

  function snapVal(v, min, max) {
    var n = state.snap ? Math.round(v / SNAP) * SNAP : v
    return Math.max(min, Math.min(max, n))
  }

  function nextName(kind) {
    var base = shapeLabel(kind)
    var n = 1
    var names = {}
    state.parts.forEach(function (p) {
      names[p.name] = true
    })
    var name = base
    while (names[name]) {
      n += 1
      name = base + n
    }
    return name
  }

  function addPart(kind, extras) {
    var part = {
      id: 'p' + state.nextId++,
      name: (extras && extras.name) || nextName(kind),
      kind: kind,
      pos: (extras && extras.pos) || [0, 0.5, 0],
      rot: (extras && extras.rot) || [0, 0, 0],
      scale: (extras && extras.scale) || [1, 1, 1],
      color: extras && typeof extras.color === 'number' ? extras.color : 0xb8895a,
      roughness: extras && typeof extras.roughness === 'number' ? extras.roughness : 0.7,
      metalness: extras && typeof extras.metalness === 'number' ? extras.metalness : 0.05,
    }
    state.parts.push(part)
    selectId(part.id)
    return part
  }

  function addKit(id) {
    if (id === 'crate') {
      addPart('box', { name: '木箱', pos: [0, 0.5, 0], color: 0xb8895a, roughness: 0.74 })
    } else if (id === 'coin') {
      addPart('cylinder', {
        name: '金币',
        pos: [0, 0.06, 0],
        rot: [90, 0, 0],
        scale: [0.7, 0.12, 0.7],
        color: 0xd4a017,
        roughness: 0.28,
        metalness: 0.85,
      })
    } else if (id === 'pillar') {
      addPart('cylinder', {
        name: '柱身',
        pos: [0, 0.9, 0],
        scale: [0.55, 1.8, 0.55],
        color: 0x8a8680,
        roughness: 0.8,
      })
      addPart('box', {
        name: '柱帽',
        pos: [0, 1.88, 0],
        scale: [0.85, 0.16, 0.85],
        color: 0x9a948c,
        roughness: 0.7,
      })
    } else if (id === 'lamp') {
      addPart('cylinder', {
        name: '灯杆',
        pos: [0, 0.9, 0],
        scale: [0.14, 1.8, 0.14],
        color: 0x6e7580,
        metalness: 0.55,
        roughness: 0.4,
      })
      addPart('sphere', {
        name: '灯头',
        pos: [0, 1.92, 0],
        scale: [0.42, 0.42, 0.42],
        color: 0xe8d48a,
        roughness: 0.35,
        metalness: 0.1,
      })
    } else if (id === 'tree') {
      addPart('cylinder', {
        name: '树干',
        pos: [0, 0.55, 0],
        scale: [0.28, 1.1, 0.28],
        color: 0x6b4a2a,
        roughness: 0.86,
      })
      addPart('sphere', {
        name: '树冠',
        pos: [0, 1.45, 0],
        scale: [1.15, 0.95, 1.15],
        color: 0x4f7a3e,
        roughness: 0.78,
      })
    }
  }

  function collectExportParts() {
    var out = []
    var i
    for (i = 0; i < state.parts.length; i++) {
      var part = state.parts[i]
      var mesh = meshById[part.id]
      if (!mesh) continue
      var geo = mesh.geometry
      var pos = geo.getAttribute('position')
      var nrm = geo.getAttribute('normal')
      if (!pos) continue
      var q = mesh.quaternion
      out.push({
        name: part.name,
        translation: [mesh.position.x, mesh.position.y, mesh.position.z],
        rotation: [q.x, q.y, q.z, q.w],
        scale: [mesh.scale.x, mesh.scale.y, mesh.scale.z],
        positions: pos.array,
        normals: nrm ? nrm.array : null,
        indices: geo.index ? geo.index.array : null,
        color: hexToRgb(part.color),
        metalness: part.metalness,
        roughness: part.roughness,
      })
    }
    return out
  }

  function downloadBlob(name, blob) {
    var url = URL.createObjectURL(blob)
    var a = document.createElement('a')
    a.href = url
    a.download = name
    a.rel = 'noopener'
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(function () {
      URL.revokeObjectURL(url)
    }, 1500)
  }

  async function shareOrDownload(name, mime, buffer) {
    var pocket = typeof window !== 'undefined' ? window.sepzok : null
    if (pocket && sepzok.share && typeof sepzok.share.send === 'function') {
      try {
        var dataUrl = PocketWebGLModelExport.toDataUrl(buffer, mime)
        var result = await sepzok.share.send({
          title: name,
          file: { name: name, mimeType: mime, dataUrl: dataUrl },
        })
        if (result && result.ok) {
          toast('已分享 ' + name)
          return
        }
      } catch (e) {
        toast(e && e.message ? e.message : '分享失败，改为下载', 'error')
      }
    }
    downloadBlob(name, new Blob([buffer], { type: mime }))
    toast('已下载 ' + name)
  }

  function exportGLB() {
    try {
      var buf = PocketWebGLModelExport.writeGLB(collectExportParts())
      shareOrDownload('prop.glb', 'model/gltf-binary', buf)
    } catch (e) {
      toast(e && e.message ? e.message : String(e), 'error')
    }
  }

  function exportOBJ() {
    try {
      var pack = PocketWebGLModelExport.writeOBJ(collectExportParts())
      downloadBlob('prop.obj', new Blob([pack.obj], { type: 'text/plain' }))
      downloadBlob('prop.mtl', new Blob([pack.mtl], { type: 'text/plain' }))
      toast('已下载 prop.obj / prop.mtl')
    } catch (e) {
      toast(e && e.message ? e.message : String(e), 'error')
    }
  }

  function renderList() {
    var host = document.getElementById('obj-list')
    if (!host) return
    host.textContent = ''
    if (!state.parts.length) {
      var hint = document.createElement('div')
      hint.className = 'empty-hint'
      hint.textContent = '还没有积木。上面点形状或快捷道具。'
      host.appendChild(hint)
      return
    }
    state.parts.forEach(function (part) {
      var btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'obj-row'
      btn.setAttribute('aria-pressed', part.id === state.selectedId ? 'true' : 'false')
      var name = document.createElement('span')
      name.textContent = part.name
      var kind = document.createElement('span')
      kind.className = 'obj-kind'
      kind.textContent = shapeLabel(part.kind)
      btn.appendChild(name)
      btn.appendChild(kind)
      btn.addEventListener('click', function () {
        selectId(part.id)
      })
      host.appendChild(btn)
    })
  }

  function makeSlider(parent, spec, value, onChange) {
    var row = document.createElement('div')
    row.className = 'slider-row'
    var lab = document.createElement('div')
    lab.className = 'slider-lab'
    var nameEl = document.createElement('span')
    nameEl.textContent = spec.label
    var valEl = document.createElement('span')
    valEl.className = 'slider-val'
    lab.appendChild(nameEl)
    lab.appendChild(valEl)
    var track = document.createElement('div')
    track.className = 'slider-track'
    track.setAttribute('role', 'slider')
    track.setAttribute('aria-valuemin', String(spec.min))
    track.setAttribute('aria-valuemax', String(spec.max))
    track.setAttribute('aria-label', spec.label)
    track.tabIndex = 0
    var fill = document.createElement('div')
    fill.className = 'slider-fill'
    var thumb = document.createElement('button')
    thumb.type = 'button'
    thumb.className = 'slider-thumb'
    thumb.setAttribute('aria-label', spec.label)
    track.appendChild(fill)
    track.appendChild(thumb)
    row.appendChild(lab)
    row.appendChild(track)
    parent.appendChild(row)

    function norm(v) {
      return (v - spec.min) / (spec.max - spec.min)
    }
    function fmt(v) {
      return (Math.round(v * 100) / 100).toFixed(2)
    }
    function setVisual(v) {
      var pct = Math.max(0, Math.min(1, norm(v))) * 100
      fill.style.width = pct + '%'
      thumb.style.left = pct + '%'
      valEl.textContent = fmt(v)
      track.setAttribute('aria-valuenow', String(Math.round(v * 100) / 100))
    }
    setVisual(value)
    function fromClientX(x) {
      var rect = track.getBoundingClientRect()
      var t = Math.max(0, Math.min(1, (x - rect.left) / rect.width))
      return spec.min + t * (spec.max - spec.min)
    }
    function apply(v) {
      var snapped = snapVal(v, spec.min, spec.max)
      value = snapped
      setVisual(snapped)
      onChange(snapped)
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
      var step = (spec.max - spec.min) * (ev.shiftKey ? 0.1 : 0.02)
      var next = value
      if (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') next = value - step
      else if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') next = value + step
      else return
      ev.preventDefault()
      apply(next)
    })
    return {
      set: function (v) {
        value = v
        setVisual(v)
      },
      setDisabled: function (on) {
        track.setAttribute('aria-disabled', on ? 'true' : 'false')
      },
    }
  }

  var sliderHandles = {}
  var xformHost = document.getElementById('xform-sliders')
  XFORMS.forEach(function (spec) {
    sliderHandles[spec.key] = makeSlider(xformHost, spec, 0, function (v) {
      var part = selected()
      if (!part) return
      if (spec.group === 'pos') {
        if (spec.key === 'x') part.pos[0] = v
        if (spec.key === 'y') part.pos[1] = v
        if (spec.key === 'z') part.pos[2] = v
      } else if (spec.group === 'rot') {
        if (spec.key === 'rx') part.rot[0] = v
        if (spec.key === 'ry') part.rot[1] = v
        if (spec.key === 'rz') part.rot[2] = v
      } else {
        if (spec.key === 'sx') part.scale[0] = v
        if (spec.key === 'sy') part.scale[1] = v
        if (spec.key === 'sz') part.scale[2] = v
      }
      var mesh = meshById[part.id]
      if (mesh) applyPartToMesh(part, mesh)
      saveState()
    })
  })

  var matHandles = {}
  var matHost = document.getElementById('mat-sliders')
  matHandles.roughness = makeSlider(
    matHost,
    { key: 'roughness', label: '粗糙', min: 0, max: 1 },
    0.7,
    function (v) {
      var part = selected()
      if (!part) return
      part.roughness = v
      var mesh = meshById[part.id]
      if (mesh) applyPartToMesh(part, mesh)
      saveState()
    },
  )
  matHandles.metalness = makeSlider(
    matHost,
    { key: 'metalness', label: '金属', min: 0, max: 1 },
    0.05,
    function (v) {
      var part = selected()
      if (!part) return
      part.metalness = v
      var mesh = meshById[part.id]
      if (mesh) applyPartToMesh(part, mesh)
      saveState()
    },
  )

  function syncSliders() {
    var part = selected()
    var disabled = !part
    XFORMS.forEach(function (spec) {
      var v = 0
      if (part) {
        if (spec.group === 'pos') v = spec.key === 'x' ? part.pos[0] : spec.key === 'y' ? part.pos[1] : part.pos[2]
        else if (spec.group === 'rot')
          v = spec.key === 'rx' ? part.rot[0] : spec.key === 'ry' ? part.rot[1] : part.rot[2]
        else v = spec.key === 'sx' ? part.scale[0] : spec.key === 'sy' ? part.scale[1] : part.scale[2]
      }
      sliderHandles[spec.key].set(v)
      sliderHandles[spec.key].setDisabled(disabled)
    })
    matHandles.roughness.set(part ? part.roughness : 0.7)
    matHandles.metalness.set(part ? part.metalness : 0.05)
    matHandles.roughness.setDisabled(disabled)
    matHandles.metalness.setDisabled(disabled)
  }

  function makeChips(parent, items, current, onPick, asSwatch) {
    parent.textContent = ''
    items.forEach(function (item) {
      var btn = document.createElement('button')
      btn.type = 'button'
      btn.className = asSwatch ? 'chip chip-swatch' : 'chip'
      if (!asSwatch) btn.textContent = item.label
      else {
        btn.style.background = '#' + item.hex.toString(16).padStart(6, '0')
        btn.setAttribute('aria-label', item.label)
        btn.title = item.label
      }
      btn.setAttribute('aria-pressed', item.id === current ? 'true' : 'false')
      btn.addEventListener('click', function () {
        onPick(item.id)
        Array.prototype.forEach.call(parent.children, function (el) {
          el.setAttribute('aria-pressed', el === btn ? 'true' : 'false')
        })
      })
      parent.appendChild(btn)
    })
  }

  function currentColorId() {
    var part = selected()
    if (!part) return ''
    for (var i = 0; i < COLORS.length; i++) if (COLORS[i].hex === part.color) return COLORS[i].id
    return ''
  }

  function syncColorChips() {
    makeChips(
      document.getElementById('color-chips'),
      COLORS,
      currentColorId(),
      function (id) {
        var part = selected()
        if (!part) return
        for (var i = 0; i < COLORS.length; i++) {
          if (COLORS[i].id === id) part.color = COLORS[i].hex
        }
        var mesh = meshById[part.id]
        if (mesh) applyPartToMesh(part, mesh)
        saveState()
      },
      true,
    )
  }

  function clearChipPress(host) {
    Array.prototype.forEach.call(host.children, function (el) {
      el.setAttribute('aria-pressed', 'false')
    })
  }
  var shapeHost = document.getElementById('shape-chips')
  var kitHost = document.getElementById('kit-chips')
  makeChips(shapeHost, SHAPES, '', function (id) {
    addPart(id)
    clearChipPress(shapeHost)
  })
  makeChips(kitHost, KITS, '', function (id) {
    addKit(id)
    clearChipPress(kitHost)
  })

  document.getElementById('btn-dup').addEventListener('click', function () {
    var part = selected()
    if (!part) {
      toast('先选一件积木', 'error')
      return
    }
    addPart(part.kind, {
      name: nextName(part.kind),
      pos: [part.pos[0] + 0.5, part.pos[1], part.pos[2]],
      rot: part.rot.slice(),
      scale: part.scale.slice(),
      color: part.color,
      roughness: part.roughness,
      metalness: part.metalness,
    })
  })
  document.getElementById('btn-del').addEventListener('click', function () {
    var part = selected()
    if (!part) return
    state.parts = state.parts.filter(function (p) {
      return p.id !== part.id
    })
    state.selectedId = state.parts.length ? state.parts[state.parts.length - 1].id : ''
    rebuildMeshes()
    renderList()
    syncSliders()
    syncColorChips()
    saveState()
  })
  var btnSnap = document.getElementById('btn-snap')
  btnSnap.setAttribute('aria-pressed', state.snap ? 'true' : 'false')
  btnSnap.addEventListener('click', function () {
    state.snap = !state.snap
    btnSnap.setAttribute('aria-pressed', state.snap ? 'true' : 'false')
    saveState()
  })
  document.getElementById('btn-clear').addEventListener('click', function () {
    state.parts = []
    state.selectedId = ''
    rebuildMeshes()
    renderList()
    syncSliders()
    syncColorChips()
    saveState()
  })
  document.getElementById('btn-reset').addEventListener('click', function () {
    state.parts = [defaultCrate()]
    state.selectedId = 'p1'
    state.nextId = 2
    rebuildMeshes()
    renderList()
    syncSliders()
    syncColorChips()
    saveState()
  })
  document.getElementById('btn-glb').addEventListener('click', exportGLB)
  document.getElementById('btn-obj').addEventListener('click', exportOBJ)
  document.getElementById('btn-share').addEventListener('click', exportGLB)

  function pickAt(clientX, clientY) {
    var rect = renderer.domElement.getBoundingClientRect()
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1
    raycaster.setFromCamera(pointer, camera)
    var hits = raycaster.intersectObjects(exportRoot.children, false)
    if (hits.length && hits[0].object.userData.partId) selectId(hits[0].object.userData.partId)
  }

  canvasHost.addEventListener('pointerdown', function (ev) {
    if (studio && studio.contains(ev.target)) return
    dragging = true
    dragMoved = false
    lastX = ev.clientX
    lastY = ev.clientY
    canvasHost.setPointerCapture(ev.pointerId)
  })
  canvasHost.addEventListener('pointermove', function (ev) {
    if (!dragging) return
    var dx = ev.clientX - lastX
    var dy = ev.clientY - lastY
    if (Math.abs(dx) + Math.abs(dy) > 4) dragMoved = true
    yaw -= dx * 0.008
    pitch += dy * 0.006
    pitch = Math.max(0.04, Math.min(1.1, pitch))
    lastX = ev.clientX
    lastY = ev.clientY
  })
  canvasHost.addEventListener('pointerup', function (ev) {
    if (dragging && !dragMoved) pickAt(ev.clientX, ev.clientY)
    dragging = false
  })
  canvasHost.addEventListener(
    'wheel',
    function (ev) {
      ev.preventDefault()
      dist = Math.max(3, Math.min(14, dist + ev.deltaY * 0.006))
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

  function applyEnv() {
    return PocketWebGLPretty.applySkyAndEnv(scene, renderer, {
      preset: 'noon',
      fogNear: 14,
      fogFar: 36,
    }).then(function () {
      return PocketWebGLPretty.loadPbrMaps({
        albedo: 'ground.stone.albedo',
        roughness: 'ground.stone.roughness',
        normal: 'ground.stone.normal',
        repeat: 6,
      })
    }).then(function (maps) {
      ground.material.map = maps.map || null
      ground.material.roughnessMap = maps.roughnessMap || null
      ground.material.normalMap = maps.normalMap || null
      ground.material.needsUpdate = true
    })
  }

  rebuildMeshes()
  renderList()
  syncSliders()
  syncColorChips()
  applyEnv().catch(function (e) {
    fail(e && e.message ? e.message : String(e))
  })

  function tick() {
    var cy = Math.cos(pitch)
    camera.position.set(Math.sin(yaw) * dist * cy, 0.35 + Math.sin(pitch) * dist, Math.cos(yaw) * dist * cy)
    camera.lookAt(0, 0.7, 0)
    renderer.render(scene, camera)
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
})()
