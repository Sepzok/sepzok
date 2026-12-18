/**
 * Sepzok WebGL pretty pipeline (Three r128 UMD).
 * Requires: THREE, optionally PocketWebGLAssets (starterAssets.js).
 * HTML order: three → starterAssets → prettyPipeline → (GLTFLoader) → main
 */
;(function (global) {
  var FACE_ORDER = ['px', 'nx', 'py', 'ny', 'pz', 'nz']

  function requireThree() {
    if (typeof THREE === 'undefined') {
      throw new Error('PocketWebGLPretty: THREE 未加载，请先引入 lib/three.min.js')
    }
  }

  function configureRenderer(renderer, opts) {
    requireThree()
    if (!renderer) throw new Error('PocketWebGLPretty.configureRenderer: renderer 必填')
    var o = opts || {}
    renderer.shadowMap.enabled = o.shadowMap !== false
    if (THREE.PCFSoftShadowMap) renderer.shadowMap.type = THREE.PCFSoftShadowMap
    if ('outputEncoding' in renderer && THREE.sRGBEncoding != null) {
      renderer.outputEncoding = THREE.sRGBEncoding
    }
    if (THREE.ACESFilmicToneMapping != null) {
      renderer.toneMapping = THREE.ACESFilmicToneMapping
    }
    renderer.toneMappingExposure =
      typeof o.exposure === 'number' ? o.exposure : 1.05
    if ('physicallyCorrectLights' in renderer) {
      renderer.physicallyCorrectLights = o.physicallyCorrectLights !== false
    }
    return renderer
  }

  function cubeFromAssetPreset(preset) {
    requireThree()
    if (
      typeof PocketWebGLAssets === 'undefined' ||
      typeof PocketWebGLAssets.url !== 'function'
    ) {
      return Promise.reject(
        new Error(
          'PocketWebGLPretty: 缺少 PocketWebGLAssets（请先引入 lib/starterAssets.js）',
        ),
      )
    }
    var key = preset || 'dusk'
    var urls = FACE_ORDER.map(function (face) {
      return PocketWebGLAssets.url('sky.' + key + '.' + face)
    })
    return new Promise(function (resolve, reject) {
      var loader = new THREE.CubeTextureLoader()
      loader.load(
        urls,
        function (cube) {
          if (THREE.sRGBEncoding != null) cube.encoding = THREE.sRGBEncoding
          cube.needsUpdate = true
          resolve(cube)
        },
        undefined,
        function () {
          reject(new Error('PocketWebGLPretty: 天空盒加载失败 sky.' + key))
        },
      )
    })
  }

  /** Procedural cube sky (short-example / test fallback). */
  function makeProceduralSkyCube(preset) {
    requireThree()
    var themes = {
      dusk: { top: '#ff8c5a', mid: '#ffbe8c', bot: '#281c30' },
      noon: { top: '#5aa0ff', mid: '#b4d2ff', bot: '#5a6e46' },
      court: { top: '#081c2a', mid: '#144658', bot: '#061218' },
      meadow: { top: '#6ec8ff', mid: '#c8e8a8', bot: '#3a6a48' },
      neonDusk: { top: '#1a0a38', mid: '#3a1870', bot: '#061820' },
    }
    var t = themes[preset] || themes.dusk
    var faces = FACE_ORDER.map(function () {
      var c = document.createElement('canvas')
      c.width = c.height = 64
      var g = c.getContext('2d')
      var grd = g.createLinearGradient(0, 0, 0, 64)
      grd.addColorStop(0, t.top)
      grd.addColorStop(0.55, t.mid)
      grd.addColorStop(1, t.bot)
      g.fillStyle = grd
      g.fillRect(0, 0, 64, 64)
      return c
    })
    var cube = new THREE.CubeTexture(faces)
    if (THREE.sRGBEncoding != null) cube.encoding = THREE.sRGBEncoding
    cube.needsUpdate = true
    return cube
  }

  function fogColorForPreset(preset) {
    var map = {
      dusk: 0xc4886a,
      noon: 0xa8c4e8,
      court: 0x0a2430,
      meadow: 0xb8d4a8,
      neonDusk: 0x1a2848,
    }
    return map[preset] || map.dusk
  }

  function installSkyEnv(scene, renderer, cube, preset, o) {
    scene.background = cube
    var pmrem = new THREE.PMREMGenerator(renderer)
    if (typeof pmrem.compileCubemapShader === 'function') {
      pmrem.compileCubemapShader()
    }
    var envRT = pmrem.fromCubemap(cube)
    scene.environment = envRT.texture
    pmrem.dispose()
    if (!o.skipFog) {
      var fogCol = fogColorForPreset(preset)
      if (o.fogExp2) {
        scene.fog = new THREE.FogExp2(
          fogCol,
          typeof o.fogDensity === 'number' ? o.fogDensity : 0.04,
        )
      } else {
        scene.fog = new THREE.Fog(
          fogCol,
          typeof o.fogNear === 'number' ? o.fogNear : 10,
          typeof o.fogFar === 'number' ? o.fogFar : 28,
        )
      }
    }
    return { cube: cube, envRT: envRT, preset: preset }
  }

  /**
   * @returns {Promise<{ cube: THREE.CubeTexture, envRT: *, preset: string }>}
   */
  function applySkyAndEnv(scene, renderer, opts) {
    requireThree()
    if (!scene || !renderer) {
      return Promise.reject(
        new Error('PocketWebGLPretty.applySkyAndEnv: scene 与 renderer 必填'),
      )
    }
    var o = opts || {}
    var preset = o.preset || 'dusk'
    return cubeFromAssetPreset(preset)
      .catch(function (e) {
        if (o.fallbackProcedural) {
          return makeProceduralSkyCube(preset)
        }
        throw e
      })
      .then(function (cube) {
        return installSkyEnv(scene, renderer, cube, preset, o)
      })
  }

  function disposeEnv(handle) {
    if (!handle) return
    if (handle.envRT && handle.envRT.dispose) handle.envRT.dispose()
    if (handle.cube && handle.cube.dispose) handle.cube.dispose()
  }

  function loadTexture(id, isColor) {
    requireThree()
    if (
      typeof PocketWebGLAssets === 'undefined' ||
      typeof PocketWebGLAssets.url !== 'function'
    ) {
      throw new Error(
        'PocketWebGLPretty.loadTexture: 缺少 PocketWebGLAssets（lib/starterAssets.js）',
      )
    }
    return new Promise(function (resolve, reject) {
      var loader = new THREE.TextureLoader()
      loader.load(
        PocketWebGLAssets.url(id),
        function (tex) {
          tex.wrapS = tex.wrapT = THREE.RepeatWrapping
          if (isColor && THREE.sRGBEncoding != null) {
            tex.encoding = THREE.sRGBEncoding
          }
          tex.needsUpdate = true
          resolve(tex)
        },
        undefined,
        function (err) {
          reject(
            new Error(
              '贴图加载失败 ' +
                id +
                ': ' +
                (err && err.message ? err.message : String(err || '')),
            ),
          )
        },
      )
    })
  }

  /**
   * @param {{ albedo?: string, roughness?: string, normal?: string, repeat?: number }} ids
   * @returns {Promise<{ map?: THREE.Texture, roughnessMap?: THREE.Texture, normalMap?: THREE.Texture }>}
   */
  function loadPbrMaps(ids) {
    var spec = ids || {}
    var repeat = typeof spec.repeat === 'number' ? spec.repeat : 1
    var jobs = []
    var out = {}
    if (spec.albedo) {
      jobs.push(
        loadTexture(spec.albedo, true).then(function (t) {
          t.repeat.set(repeat, repeat)
          out.map = t
        }),
      )
    }
    if (spec.roughness) {
      jobs.push(
        loadTexture(spec.roughness, false).then(function (t) {
          t.repeat.set(repeat, repeat)
          out.roughnessMap = t
        }),
      )
    }
    if (spec.normal) {
      jobs.push(
        loadTexture(spec.normal, false).then(function (t) {
          t.repeat.set(repeat, repeat)
          out.normalMap = t
        }),
      )
    }
    return Promise.all(jobs).then(function () {
      return out
    })
  }

  /** Canvas fallback for short platform examples (not preset primary path). */
  function makePbrCanvasMaps(kind) {
    requireThree()
    var c = document.createElement('canvas')
    c.width = c.height = 128
    var g = c.getContext('2d')
    if (kind === 'brushedMetal') {
      for (var y = 0; y < 128; y++) {
        var v = 140 + ((y * 17) % 40)
        g.fillStyle = 'rgb(' + v + ',' + (v + 2) + ',' + (v + 6) + ')'
        g.fillRect(0, y, 128, 1)
      }
    } else if (kind === 'stoneFloor') {
      g.fillStyle = '#4a5560'
      g.fillRect(0, 0, 128, 128)
      g.strokeStyle = '#2d3744'
      for (var i = 0; i <= 4; i++) {
        var p = (i / 4) * 128
        g.beginPath()
        g.moveTo(p, 0)
        g.lineTo(p, 128)
        g.moveTo(0, p)
        g.lineTo(128, p)
        g.stroke()
      }
    } else {
      g.fillStyle = kind === 'candyClearcoat' ? '#e11d48' : '#2563eb'
      g.fillRect(0, 0, 128, 128)
      g.fillStyle = 'rgba(255,255,255,0.15)'
      g.fillRect(16, 16, 96, 96)
    }
    var tex = new THREE.CanvasTexture(c)
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    if (THREE.sRGBEncoding != null) tex.encoding = THREE.sRGBEncoding
    return { map: tex }
  }

  global.PocketWebGLPretty = {
    configureRenderer: configureRenderer,
    applySkyAndEnv: applySkyAndEnv,
    disposeEnv: disposeEnv,
    loadTexture: loadTexture,
    loadPbrMaps: loadPbrMaps,
    makePbrCanvasMaps: makePbrCanvasMaps,
    makeProceduralSkyCube: makeProceduralSkyCube,
  }
})(typeof globalThis !== 'undefined' ? globalThis : this)
