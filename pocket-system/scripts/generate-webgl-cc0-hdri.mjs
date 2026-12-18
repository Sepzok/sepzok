#!/usr/bin/env node
/**
 * Generate src/lib/presets/webgl-shared/cc0Hdri.js from vendored Poly Haven skies.
 */
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  assertVendorReady,
  cc0Header,
  jpgDataUrl,
  readJson,
  writeSizedReport,
} from './lib/cc0-embed.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const VENDOR = join(ROOT, 'third_party/polyhaven-cc0/hdri')
const OUT = join(ROOT, 'src/lib/presets/webgl-shared/cc0Hdri.js')
const QUALITIES = ['low', 'medium', 'high']

assertVendorReady(VENDOR, 'cc0-hdri', 'prepare-polyhaven-cc0.mjs')
const manifest = readJson(join(VENDOR, 'manifest.json'))
const skies = manifest.skies
if (!skies?.length || skies.length < 7) {
  throw new Error(`expected ≥7 CC0 HDRI skies, got ${skies?.length}`)
}

const ids = skies.map((s) => `cc0.hdri.${s.id}`)
const sizes = manifest.sizes
const urlsByQ = {}
for (const q of QUALITIES) {
  const table = {}
  for (const s of skies) {
    table[`cc0.hdri.${s.id}`] = jpgDataUrl(join(VENDOR, q, s.file))
  }
  urlsByQ[q] = table
}

const body = `${cc0Header('CC0 HDRI (Poly Haven)', 'generate-webgl-cc0-hdri.mjs', {
  licenseLabel: 'Poly Haven CC0 1.0', source: 'Poly Haven (polyhaven.com)',
  runtimeBan: 'dl.polyhaven.org / Poly Haven CDN URLs',
})}
;(function (global) {
  var QUALITIES = ${JSON.stringify(QUALITIES)}
  var IDS = ${JSON.stringify(ids)}
  var SIZES = ${JSON.stringify(sizes)}
  var URLS_BY_Q = ${JSON.stringify(urlsByQ)}
  var TEX_CACHE = Object.create(null)

  function resolveQuality(q) {
    var quality = q || 'medium'
    if (QUALITIES.indexOf(quality) < 0) {
      throw new Error(
        'PocketWebGLCc0Hdri: 未知 quality「' +
          quality +
          '」。可用：' +
          QUALITIES.join(' | '),
      )
    }
    return quality
  }

  function url(id, opts) {
    if (typeof id !== 'string' || !id) {
      throw new Error('PocketWebGLCc0Hdri.url: id 必填')
    }
    var quality = resolveQuality(opts && opts.quality)
    var u = URLS_BY_Q[quality][id]
    if (!u) {
      throw new Error(
        'PocketWebGLCc0Hdri: 未知 id「' + id + '」。可用：' + IDS.join(', '),
      )
    }
    return u
  }

  function getTexture(THREE, id, quality) {
    var key = quality + '::' + id
    if (TEX_CACHE[key]) return TEX_CACHE[key]
    var loader = new THREE.TextureLoader()
    var tex = loader.load(url(id, { quality: quality }))
    tex.mapping = THREE.EquirectangularReflectionMapping
    tex.colorSpace = THREE.SRGBColorSpace || THREE.sRGBEncoding
    tex.needsUpdate = true
    TEX_CACHE[key] = tex
    return tex
  }

  /**
   * Set scene.background (and optional PMREM environment) from a tonemapped sky.
   * @param {object} scene
   * @param {string} id cc0.hdri.day|sunset|…
   * @param {{ quality?: string, THREE?: object, renderer?: object, environment?: boolean }} [opts]
   */
  function applySky(scene, id, opts) {
    var THREE = (opts && opts.THREE) || global.THREE
    if (!THREE || !scene) {
      throw new Error('PocketWebGLCc0Hdri.applySky: 需要 THREE + scene')
    }
    var quality = resolveQuality(opts && opts.quality)
    var tex = getTexture(THREE, id, quality)
    scene.background = tex
    var useEnv = !opts || opts.environment !== false
    var renderer = opts && opts.renderer
    function bakeEnv() {
      if (!useEnv || !renderer || !THREE.PMREMGenerator) return
      if (!tex.image || !tex.image.width) return
      var pmrem = new THREE.PMREMGenerator(renderer)
      scene.environment = pmrem.fromEquirectangular(tex).texture
      pmrem.dispose()
    }
    if (tex.image && tex.image.width) bakeEnv()
    else if (tex.addEventListener) {
      tex.addEventListener('update', bakeEnv)
    } else {
      var prev = tex.onUpdate
      tex.onUpdate = function () {
        if (typeof prev === 'function') prev()
        bakeEnv()
      }
    }
    return tex
  }

  global.PocketWebGLCc0Hdri = {
    version: 1,
    license: 'CC0-1.0',
    attribution: 'Poly Haven',
    sourceUrl: 'https://polyhaven.com/hdris',
    qualities: QUALITIES.slice(),
    ids: IDS.slice(),
    sizes: SIZES,
    list: function () {
      return IDS.slice()
    },
    url: url,
    applySky: applySky,
  }
})(typeof globalThis !== 'undefined' ? globalThis : this)
`

writeFileSync(OUT, body, 'utf8')
writeSizedReport(OUT, body)
