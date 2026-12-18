#!/usr/bin/env node
/**
 * Generate src/lib/presets/webgl-shared/cc0Pbr.js from vendored Poly Haven PBR.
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
const VENDOR = join(ROOT, 'third_party/polyhaven-cc0/pbr')
const OUT = join(ROOT, 'src/lib/presets/webgl-shared/cc0Pbr.js')
const QUALITIES = ['low', 'medium', 'high']
const MAP_KEYS = ['albedo', 'normal', 'rough']

assertVendorReady(VENDOR, 'cc0-pbr', 'prepare-polyhaven-cc0.mjs')
const manifest = readJson(join(VENDOR, 'manifest.json'))
const materials = manifest.materials
if (!materials?.length || materials.length < 16) {
  throw new Error(`expected ≥16 CC0 PBR materials, got ${materials?.length}`)
}

const matIds = materials.map((m) => m.id)
const ids = []
const urlsByQ = {}
for (const q of QUALITIES) {
  const table = {}
  for (const m of materials) {
    for (const key of MAP_KEYS) {
      const id = `cc0.pbr.${m.id}.${key}`
      if (q === QUALITIES[0]) ids.push(id)
      table[id] = jpgDataUrl(join(VENDOR, q, m.maps[key]))
    }
  }
  urlsByQ[q] = table
}

const sizes = manifest.sizes || { low: 128, medium: 256, high: 512 }
const pages = Object.fromEntries(materials.map((m) => [m.id, m.page]))

const body = `${cc0Header('CC0 PBR (Poly Haven)', 'generate-webgl-cc0-pbr.mjs', {
  licenseLabel: 'Poly Haven CC0 1.0', source: 'Poly Haven (polyhaven.com)',
  runtimeBan: 'dl.polyhaven.org / Poly Haven CDN URLs',
})}
;(function (global) {
  var QUALITIES = ${JSON.stringify(QUALITIES)}
  var MATS = ${JSON.stringify(matIds)}
  var IDS = ${JSON.stringify(ids)}
  var SIZES = ${JSON.stringify(sizes)}
  var PAGES = ${JSON.stringify(pages)}
  var URLS_BY_Q = ${JSON.stringify(urlsByQ)}
  var TEX_CACHE = Object.create(null)

  function resolveQuality(q) {
    var quality = q || 'medium'
    if (QUALITIES.indexOf(quality) < 0) {
      throw new Error(
        'PocketWebGLCc0Pbr: 未知 quality「' +
          quality +
          '」。可用：' +
          QUALITIES.join(' | '),
      )
    }
    return quality
  }

  function url(id, opts) {
    if (typeof id !== 'string' || !id) {
      throw new Error('PocketWebGLCc0Pbr.url: id 必填')
    }
    var quality = resolveQuality(opts && opts.quality)
    var u = URLS_BY_Q[quality][id]
    if (!u) {
      throw new Error(
        'PocketWebGLCc0Pbr: 未知 id「' +
          id +
          '」。可用：' +
          IDS.slice(0, 8).join(', ') +
          '…（共 ' +
          IDS.length +
          '）',
      )
    }
    return u
  }

  function maps(matId, opts) {
    if (typeof matId !== 'string' || !matId) {
      throw new Error('PocketWebGLCc0Pbr.maps: 材质 id 必填（如 grass）')
    }
    var short = matId.indexOf('cc0.pbr.') === 0 ? matId.slice(8) : matId
    short = short.split('.')[0]
    if (MATS.indexOf(short) < 0) {
      throw new Error(
        'PocketWebGLCc0Pbr.maps: 未知材质「' +
          matId +
          '」。可用：' +
          MATS.join(', '),
      )
    }
    var quality = resolveQuality(opts && opts.quality)
    return {
      albedo: url('cc0.pbr.' + short + '.albedo', { quality: quality }),
      normal: url('cc0.pbr.' + short + '.normal', { quality: quality }),
      rough: url('cc0.pbr.' + short + '.rough', { quality: quality }),
    }
  }

  function loadTex(THREE, dataUrl, colorSpace) {
    var key = colorSpace + '::' + dataUrl.slice(0, 48)
    if (TEX_CACHE[key]) return TEX_CACHE[key]
    var loader = new THREE.TextureLoader()
    var tex = loader.load(dataUrl)
    tex.wrapS = THREE.RepeatWrapping
    tex.wrapT = THREE.RepeatWrapping
    if (colorSpace === 'srgb') {
      tex.colorSpace = THREE.SRGBColorSpace || THREE.sRGBEncoding
    } else if (THREE.NoColorSpace != null) {
      tex.colorSpace = THREE.NoColorSpace
    }
    tex.needsUpdate = true
    TEX_CACHE[key] = tex
    return tex
  }

  /**
   * Apply Poly Haven PBR maps onto a THREE.MeshStandardMaterial.
   * @param {object} material
   * @param {string} matId grass|dirt|…
   * @param {{ quality?: string, THREE?: object, repeat?: number }} [opts]
   */
  function apply(material, matId, opts) {
    var THREE = (opts && opts.THREE) || global.THREE
    if (!THREE || !THREE.TextureLoader) {
      throw new Error('PocketWebGLCc0Pbr.apply: 需要全局 THREE')
    }
    var quality = resolveQuality(opts && opts.quality)
    var m = maps(matId, { quality: quality })
    var albedo = loadTex(THREE, m.albedo, 'srgb')
    var normal = loadTex(THREE, m.normal, 'linear')
    var rough = loadTex(THREE, m.rough, 'linear')
    var repeat = typeof (opts && opts.repeat) === 'number' ? opts.repeat : 1
    if (repeat !== 1) {
      albedo.repeat.set(repeat, repeat)
      normal.repeat.set(repeat, repeat)
      rough.repeat.set(repeat, repeat)
    }
    material.map = albedo
    material.normalMap = normal
    material.roughnessMap = rough
    material.roughness = 1
    material.metalness = matId === 'metal' || String(matId).indexOf('metal') >= 0 ? 0.7 : 0.04
    material.needsUpdate = true
    return material
  }

  global.PocketWebGLCc0Pbr = {
    version: 1,
    license: 'CC0-1.0',
    attribution: 'Poly Haven',
    sourceUrl: 'https://polyhaven.com/textures',
    qualities: QUALITIES.slice(),
    ids: IDS.slice(),
    mats: MATS.slice(),
    sizes: SIZES,
    pages: PAGES,
    list: function () {
      return IDS.slice()
    },
    listMats: function () {
      return MATS.slice()
    },
    url: url,
    maps: maps,
    apply: apply,
  }
})(typeof globalThis !== 'undefined' ? globalThis : this)
`

writeFileSync(OUT, body, 'utf8')
writeSizedReport(OUT, body)
