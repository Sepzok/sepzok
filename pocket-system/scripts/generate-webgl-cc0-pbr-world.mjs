#!/usr/bin/env node
/**
 * Generate genre PBR + world HDRI UMD modules from third_party/polyhaven-cc0-world.
 * Does not regenerate core cc0Pbr.js / cc0Hdri.js.
 */
import { existsSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  cc0Header,
  jpgDataUrl,
  readJson,
  writeSizedReport,
} from './lib/cc0-embed.mjs'
import { PBR_PACKS, HDRI_PACK } from './lib/aaa-texture-packs.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const VENDOR = join(ROOT, 'third_party/polyhaven-cc0-world')
const SHARED = join(ROOT, 'src/lib/presets/webgl-shared')
const QUALITIES = ['low', 'medium', 'high']
const MAP_KEYS = ['albedo', 'normal', 'rough']

function writePbrModule(packId, pack) {
  const manPath = join(VENDOR, 'pbr', packId, 'manifest.json')
  if (!existsSync(manPath)) {
    throw new Error(`missing ${manPath}. Run: node scripts/prepare-aaa-textures.mjs`)
  }
  const manifest = readJson(manPath)
  const materials = manifest.materials
  if (!materials?.length || materials.length < 8) {
    throw new Error(`${pack.kitId}: expected ≥8 materials, got ${materials?.length}`)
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
        table[id] = jpgDataUrl(join(VENDOR, 'pbr', packId, q, m.maps[key]))
      }
    }
    urlsByQ[q] = table
  }
  const sizes = manifest.sizes || { low: 256, medium: 512, high: 1024 }
  const pages = Object.fromEntries(materials.map((m) => [m.id, m.page]))
  const G = pack.global
  const body = `${cc0Header(pack.title + ' (Poly Haven)', 'generate-webgl-cc0-pbr-world.mjs', {
    licenseLabel: 'Poly Haven CC0 1.0', source: 'Poly Haven (polyhaven.com)',
    runtimeBan: 'dl.polyhaven.org / Poly Haven CDN URLs',
  })}
;(function (global) {
  var QUALITIES = ${JSON.stringify(QUALITIES)}
  var MATS = ${JSON.stringify(matIds)}
  var IDS = ${JSON.stringify(ids)}
  var SIZES = ${JSON.stringify(sizes)}
  var PAGES = ${JSON.stringify(pages)}
  var PACK = ${JSON.stringify(packId)}
  var URLS_BY_Q = ${JSON.stringify(urlsByQ)}
  var TEX_CACHE = Object.create(null)

  function resolveQuality(q) {
    var quality = q || 'medium'
    if (QUALITIES.indexOf(quality) < 0) {
      throw new Error('${G}: 未知 quality「' + quality + '」。可用：' + QUALITIES.join(' | '))
    }
    return quality
  }

  function url(id, opts) {
    if (typeof id !== 'string' || !id) throw new Error('${G}.url: id 必填')
    var quality = resolveQuality(opts && opts.quality)
    var u = URLS_BY_Q[quality][id]
    if (!u) {
      throw new Error('${G}: 未知 id「' + id + '」。可用：' + IDS.slice(0, 8).join(', ') + '…（共 ' + IDS.length + '）')
    }
    return u
  }

  function maps(matId, opts) {
    if (typeof matId !== 'string' || !matId) {
      throw new Error('${G}.maps: 材质 id 必填')
    }
    var short = matId.indexOf('cc0.pbr.') === 0 ? matId.slice(8) : matId
    short = short.split('.')[0]
    if (MATS.indexOf(short) < 0) {
      throw new Error('${G}.maps: 未知材质「' + matId + '」。可用：' + MATS.join(', '))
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

  function apply(material, matId, opts) {
    var THREE = (opts && opts.THREE) || global.THREE
    if (!THREE || !THREE.TextureLoader) throw new Error('${G}.apply: 需要全局 THREE')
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
    var name = String(matId)
    material.metalness = /metal|iron|rust|grate|plate|shut|container/i.test(name) ? 0.7 : 0.04
    material.needsUpdate = true
    return material
  }

  global.${G} = {
    version: 1,
    pack: PACK,
    license: 'CC0-1.0',
    attribution: 'Poly Haven',
    sourceUrl: 'https://polyhaven.com/textures',
    qualities: QUALITIES.slice(),
    ids: IDS.slice(),
    mats: MATS.slice(),
    sizes: SIZES,
    pages: PAGES,
    list: function () { return IDS.slice() },
    listMats: function () { return MATS.slice() },
    url: url,
    maps: maps,
    apply: apply,
  }
})(typeof globalThis !== 'undefined' ? globalThis : this)
`
  const out = join(SHARED, pack.source)
  writeFileSync(out, body, 'utf8')
  writeSizedReport(out, body)
}

function writeHdriModule() {
  const manPath = join(VENDOR, 'hdri', 'manifest.json')
  if (!existsSync(manPath)) {
    throw new Error(`missing ${manPath}. Run: node scripts/prepare-aaa-textures.mjs`)
  }
  const manifest = readJson(manPath)
  const skies = manifest.skies
  if (!skies?.length || skies.length < 28) {
    throw new Error(`cc0-hdri-world: expected ≥28 skies, got ${skies?.length}`)
  }
  const ids = skies.map((s) => `cc0.hdri.${s.id}`)
  const urlsByQ = {}
  for (const q of QUALITIES) {
    const table = {}
    for (const s of skies) {
      table[`cc0.hdri.${s.id}`] = jpgDataUrl(join(VENDOR, 'hdri', q, s.file))
    }
    urlsByQ[q] = table
  }
  const G = HDRI_PACK.global
  const body = `${cc0Header(HDRI_PACK.title + ' (Poly Haven)', 'generate-webgl-cc0-pbr-world.mjs', {
    licenseLabel: 'Poly Haven CC0 1.0', source: 'Poly Haven (polyhaven.com)',
    runtimeBan: 'dl.polyhaven.org / Poly Haven CDN URLs',
  })}
;(function (global) {
  var QUALITIES = ${JSON.stringify(QUALITIES)}
  var IDS = ${JSON.stringify(ids)}
  var SIZES = ${JSON.stringify(manifest.sizes)}
  var URLS_BY_Q = ${JSON.stringify(urlsByQ)}
  var TEX_CACHE = Object.create(null)

  function resolveQuality(q) {
    var quality = q || 'medium'
    if (QUALITIES.indexOf(quality) < 0) {
      throw new Error('${G}: 未知 quality「' + quality + '」。可用：' + QUALITIES.join(' | '))
    }
    return quality
  }

  function url(id, opts) {
    if (typeof id !== 'string' || !id) throw new Error('${G}.url: id 必填')
    var quality = resolveQuality(opts && opts.quality)
    var u = URLS_BY_Q[quality][id]
    if (!u) throw new Error('${G}: 未知 id「' + id + '」。可用：' + IDS.join(', '))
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

  function applySky(scene, id, opts) {
    var THREE = (opts && opts.THREE) || global.THREE
    if (!THREE || !scene) throw new Error('${G}.applySky: 需要 THREE + scene')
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
    else if (tex.addEventListener) tex.addEventListener('update', bakeEnv)
    else {
      var prev = tex.onUpdate
      tex.onUpdate = function () {
        if (typeof prev === 'function') prev()
        bakeEnv()
      }
    }
    return tex
  }

  global.${G} = {
    version: 1,
    license: 'CC0-1.0',
    attribution: 'Poly Haven',
    sourceUrl: 'https://polyhaven.com/hdris',
    qualities: QUALITIES.slice(),
    ids: IDS.slice(),
    sizes: SIZES,
    list: function () { return IDS.slice() },
    url: url,
    applySky: applySky,
  }
})(typeof globalThis !== 'undefined' ? globalThis : this)
`
  const out = join(SHARED, HDRI_PACK.source)
  writeFileSync(out, body, 'utf8')
  writeSizedReport(out, body)
}

for (const [packId, pack] of Object.entries(PBR_PACKS)) {
  writePbrModule(packId, pack)
}
writeHdriModule()
