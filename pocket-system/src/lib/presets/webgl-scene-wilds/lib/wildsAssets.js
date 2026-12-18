/**
 * Wilds package-local assets — CanvasTexture skies / ground / POI materials.
 * No relative .png/.glb. Requires THREE when building textures.
 */
;(function (global) {
  var FACE_ORDER = ['px', 'nx', 'py', 'ny', 'pz', 'nz']

  function requireThree() {
    if (typeof THREE === 'undefined') {
      throw new Error('PocketWildsAssets: THREE 未加载')
    }
  }

  function paintSkyFace(face, theme, size) {
    var s = size || 128
    var c = document.createElement('canvas')
    c.width = c.height = s
    var g = c.getContext('2d')
    var grd
    if (face === 'py') {
      grd = g.createRadialGradient(s * 0.5, s * 0.55, 4, s * 0.5, s * 0.5, s * 0.7)
      grd.addColorStop(0, theme.sun)
      grd.addColorStop(0.35, theme.top)
      grd.addColorStop(1, theme.mid)
    } else if (face === 'ny') {
      grd = g.createLinearGradient(0, 0, 0, s)
      grd.addColorStop(0, theme.bot)
      grd.addColorStop(1, theme.ground)
    } else {
      grd = g.createLinearGradient(0, 0, 0, s)
      grd.addColorStop(0, theme.top)
      grd.addColorStop(0.55, theme.mid)
      grd.addColorStop(1, theme.bot)
    }
    g.fillStyle = grd
    g.fillRect(0, 0, s, s)
    // Soft noise flecks
    for (var i = 0; i < 40; i++) {
      g.fillStyle = theme.fleck
      g.globalAlpha = 0.04 + Math.random() * 0.06
      g.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 2, 1)
    }
    g.globalAlpha = 1
    if (theme.neonBands && face !== 'ny') {
      g.strokeStyle = theme.neonBands
      g.globalAlpha = 0.18
      g.lineWidth = 2
      for (var b = 0; b < 3; b++) {
        var y = s * (0.35 + b * 0.18)
        g.beginPath()
        g.moveTo(0, y)
        g.quadraticCurveTo(s * 0.5, y + (b - 1) * 8, s, y)
        g.stroke()
      }
      g.globalAlpha = 1
    }
    return c
  }

  var THEMES = {
    meadow: {
      top: '#6ec8ff',
      mid: '#c5e6a4',
      bot: '#5a8a58',
      ground: '#3a6a40',
      sun: '#fff2c8',
      fleck: '#ffffff',
    },
    neonDusk: {
      top: '#1a0a38',
      mid: '#3a1878',
      bot: '#0a2030',
      ground: '#061018',
      sun: '#66ffe0',
      fleck: '#c080ff',
      neonBands: '#44f0d0',
    },
  }

  function makeSkyCube(preset, size) {
    requireThree()
    var theme = THEMES[preset] || THEMES.meadow
    var faces = FACE_ORDER.map(function (f) {
      return paintSkyFace(f, theme, size || 128)
    })
    var cube = new THREE.CubeTexture(faces)
    if (THREE.sRGBEncoding != null) cube.encoding = THREE.sRGBEncoding
    cube.needsUpdate = true
    return cube
  }

  function makeGroundCanvas(kind) {
    var c = document.createElement('canvas')
    c.width = c.height = 256
    var g = c.getContext('2d')
    if (kind === 'meadow') {
      g.fillStyle = '#3d7a48'
      g.fillRect(0, 0, 256, 256)
      for (var i = 0; i < 900; i++) {
        var shade = 50 + ((i * 17) % 70)
        g.fillStyle = 'rgb(' + (shade - 10) + ',' + (shade + 40) + ',' + shade + ')'
        g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2)
      }
      g.strokeStyle = 'rgba(90,120,50,0.25)'
      for (var y = 0; y < 256; y += 16) {
        g.beginPath()
        g.moveTo(0, y + Math.sin(y) * 2)
        g.lineTo(256, y)
        g.stroke()
      }
    } else if (kind === 'neon') {
      g.fillStyle = '#1e2638'
      g.fillRect(0, 0, 256, 256)
      g.strokeStyle = 'rgba(40,255,210,0.18)'
      g.lineWidth = 1
      for (var gx = 0; gx <= 256; gx += 32) {
        g.beginPath()
        g.moveTo(gx, 0)
        g.lineTo(gx, 256)
        g.stroke()
        g.beginPath()
        g.moveTo(0, gx)
        g.lineTo(256, gx)
        g.stroke()
      }
      for (var n = 0; n < 40; n++) {
        g.fillStyle =
          Math.random() > 0.5
            ? 'rgba(180,80,255,0.25)'
            : 'rgba(40,240,210,0.2)'
        g.fillRect(Math.random() * 256, Math.random() * 256, 6, 2)
      }
    } else {
      g.fillStyle = '#5a4a32'
      g.fillRect(0, 0, 256, 256)
      for (i = 0; i < 600; i++) {
        shade = 70 + ((i * 13) % 50)
        g.fillStyle = 'rgb(' + shade + ',' + (shade - 10) + ',' + (shade - 25) + ')'
        g.fillRect(Math.random() * 256, Math.random() * 256, 3, 2)
      }
    }
    return c
  }

  function makeGroundTexture(kind) {
    requireThree()
    var tex = new THREE.CanvasTexture(makeGroundCanvas(kind))
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.repeat.set(18, 18)
    if (THREE.sRGBEncoding != null) tex.encoding = THREE.sRGBEncoding
    tex.needsUpdate = true
    return tex
  }

  function makeCollectMesh(kind) {
    requireThree()
    var neon = kind === 'neon'
    var mat = new THREE.MeshStandardMaterial({
      color: neon ? 0x88f0ff : 0xa8f070,
      emissive: neon ? 0x44e0ff : 0x60c040,
      emissiveIntensity: 0.7,
      roughness: 0.25,
      metalness: 0.55,
    })
    var mesh = new THREE.Mesh(
      neon
        ? new THREE.OctahedronGeometry(0.28, 0)
        : new THREE.IcosahedronGeometry(0.3, 0),
      mat,
    )
    mesh.castShadow = true
    return mesh
  }

  function makeEnemyMesh(kind) {
    requireThree()
    var g = new THREE.Group()
    if (kind === 'spirit') {
      var body = new THREE.Mesh(
        new THREE.SphereGeometry(0.45, 12, 12),
        new THREE.MeshStandardMaterial({
          color: 0xb8f0c8,
          emissive: 0x40a060,
          emissiveIntensity: 0.35,
          roughness: 0.4,
          transparent: true,
          opacity: 0.92,
        }),
      )
      body.position.y = 0.55
      g.add(body)
      var ear = new THREE.Mesh(
        new THREE.ConeGeometry(0.18, 0.4, 6),
        new THREE.MeshStandardMaterial({ color: 0x80d0a0, roughness: 0.5 }),
      )
      ear.position.set(0.2, 1.05, 0)
      g.add(ear)
      var ear2 = ear.clone()
      ear2.position.x = -0.2
      g.add(ear2)
    } else if (kind === 'drone') {
      var hull = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 0.28, 0.7),
        new THREE.MeshStandardMaterial({
          color: 0x2a3040,
          emissive: 0x22c8b0,
          emissiveIntensity: 0.55,
          metalness: 0.75,
          roughness: 0.3,
        }),
      )
      hull.position.y = 0.9
      g.add(hull)
      var eye = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 10, 10),
        new THREE.MeshStandardMaterial({
          color: 0xff66cc,
          emissive: 0xff44aa,
          emissiveIntensity: 0.9,
        }),
      )
      eye.position.set(0, 0.95, 0.36)
      g.add(eye)
      for (var w = 0; w < 4; w++) {
        var wing = new THREE.Mesh(
          new THREE.BoxGeometry(0.5, 0.04, 0.12),
          new THREE.MeshStandardMaterial({
            color: 0x88ffe0,
            emissive: 0x44e0c0,
            emissiveIntensity: 0.4,
          }),
        )
        var ang = (w / 4) * Math.PI * 2
        wing.position.set(Math.cos(ang) * 0.55, 0.95, Math.sin(ang) * 0.55)
        wing.rotation.y = ang
        g.add(wing)
      }
    } else {
      // elite
      var core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.7, 0),
        new THREE.MeshStandardMaterial({
          color: 0x201028,
          emissive: 0xc040ff,
          emissiveIntensity: 0.75,
          metalness: 0.8,
          roughness: 0.25,
        }),
      )
      core.position.y = 1.1
      g.add(core)
      var ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.95, 0.08, 8, 28),
        new THREE.MeshStandardMaterial({
          color: 0x44f0d0,
          emissive: 0x22e0c0,
          emissiveIntensity: 0.8,
        }),
      )
      ring.rotation.x = Math.PI / 2
      ring.position.y = 1.1
      g.add(ring)
    }
    return g
  }

  /**
   * Procedural biome ambient beds (WebAudio). Call unlock from gesture first.
   */
  function createBiomeAmbience() {
    var ctx = null
    var meadowGain = null
    var neonGain = null
    var nodes = []

    function ensure() {
      if (ctx) return
      try {
        var AC = global.AudioContext || global.webkitAudioContext
        if (!AC) return
        ctx = new AC()
        meadowGain = ctx.createGain()
        neonGain = ctx.createGain()
        meadowGain.gain.value = 0
        neonGain.gain.value = 0
        meadowGain.connect(ctx.destination)
        neonGain.connect(ctx.destination)

        // Meadow: soft wind noise + chirp LFO
        var bufferSize = 2 * ctx.sampleRate
        var noiseBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate)
        var data = noiseBuf.getChannelData(0)
        for (var i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1
        var noise = ctx.createBufferSource()
        noise.buffer = noiseBuf
        noise.loop = true
        var filter = ctx.createBiquadFilter()
        filter.type = 'bandpass'
        filter.frequency.value = 1800
        filter.Q.value = 0.6
        var nGain = ctx.createGain()
        nGain.gain.value = 0.035
        noise.connect(filter)
        filter.connect(nGain)
        nGain.connect(meadowGain)
        noise.start(0)
        nodes.push(noise)

        var hum = ctx.createOscillator()
        hum.type = 'sine'
        hum.frequency.value = 92
        var hGain = ctx.createGain()
        hGain.gain.value = 0.018
        hum.connect(hGain)
        hGain.connect(meadowGain)
        hum.start(0)
        nodes.push(hum)

        // Neon: low drone + pulse
        var d1 = ctx.createOscillator()
        d1.type = 'sawtooth'
        d1.frequency.value = 55
        var d2 = ctx.createOscillator()
        d2.type = 'sine'
        d2.frequency.value = 110.5
        var dFilter = ctx.createBiquadFilter()
        dFilter.type = 'lowpass'
        dFilter.frequency.value = 420
        var dGain = ctx.createGain()
        dGain.gain.value = 0.03
        d1.connect(dFilter)
        d2.connect(dFilter)
        dFilter.connect(dGain)
        dGain.connect(neonGain)
        d1.start(0)
        d2.start(0)
        nodes.push(d1, d2)
      } catch (e) {
        ctx = null
      }
    }

    return {
      unlock: function () {
        ensure()
        if (ctx && ctx.state === 'suspended') ctx.resume()
      },
      setBiome: function (neonWeight) {
        ensure()
        if (!ctx || !meadowGain || !neonGain) return
        var n = Math.max(0, Math.min(1, neonWeight))
        var t = ctx.currentTime
        meadowGain.gain.cancelScheduledValues(t)
        neonGain.gain.cancelScheduledValues(t)
        meadowGain.gain.linearRampToValueAtTime((1 - n) * 0.9, t + 0.35)
        neonGain.gain.linearRampToValueAtTime(n * 0.9, t + 0.35)
      },
      stop: function () {
        if (!ctx) return
        try {
          meadowGain.gain.value = 0
          neonGain.gain.value = 0
        } catch (e) {}
      },
    }
  }

  global.PocketWildsAssets = {
    version: 1,
    makeSkyCube: makeSkyCube,
    makeGroundTexture: makeGroundTexture,
    makeCollectMesh: makeCollectMesh,
    makeEnemyMesh: makeEnemyMesh,
    createBiomeAmbience: createBiomeAmbience,
    THEMES: THEMES,
  }
})(typeof globalThis !== 'undefined' ? globalThis : this)
