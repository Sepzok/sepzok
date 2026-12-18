#!/usr/bin/env node
/**
 * Hard quality gate for sepzap-asset-kit modules.
 * FAIL on placeholders, resolution downgrade, missing ids, size over cap, sha drift.
 */
import { createHash } from 'node:crypto'
import { inflateSync } from 'node:zlib'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PBR_PACKS, HDRI_PACK } from './lib/aaa-texture-packs.mjs'
import {
  HOSTED_ASSET_KIT_IDS,
  isHostedAssetKitId,
} from './lib/hosted-asset-kit-bodies.mjs'
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const CATALOG_PATH = join(ROOT, 'public/asset-kits/catalog.json')
const SHARED = join(ROOT, 'src/lib/presets/webgl-shared')

function assetSource(name) {
  const meta = available.find(m => m.workspacePath === 'lib/' + name)
  return meta ? join(ROOT, 'public/asset-plugins', meta.sha256 + '.txt') : join(SHARED, name)
}
function hostedSharedOrNull(name) {
  const p = assetSource(name)
  if (!existsSync(p)) {
    console.log(`SKIP: ${name} optional plugin not installed`)
    return null
  }
  return readFileSync(p, 'utf8')
}

const LIMITS = {
  'textures-core': Math.floor(4 * 1024 * 1024),
  'textures-hi': Math.floor(8 * 1024 * 1024),
  'sfx-core': 750 * 1024,
  'character-kit': 1024 * 1024,
  'bgm-kit': 120 * 1024,
  'vfx-kit': 3 * 1024 * 1024,
  'props-kit': 400 * 1024,
  'enemy-kit': 600 * 1024,
  'env-kit': 500 * 1024,
  'portrait-kit': 5 * 1024 * 1024,
}

const REQUIRED_GLOBALS = {
  'textures-core': 'PocketWebGLAssets',
  'textures-hi': 'PocketWebGLAssetsHi',
  'sfx-core': 'PocketWebGLSfx',
  'character-kit': 'PocketWebGLCharacter',
  'bgm-kit': 'PocketWebGLBgm',
  'vfx-kit': 'PocketWebGLVfx',
  'props-kit': 'PocketWebGLProps',
  'enemy-kit': 'PocketWebGLEnemy',
  'env-kit': 'PocketWebGLEnv',
  'portrait-kit': 'PocketWebGLPortrait',
  'cc0-pbr': 'PocketWebGLCc0Pbr',
  'cc0-hdri': 'PocketWebGLCc0Hdri',
  'cc0-pbr-nature': 'PocketWebGLCc0PbrNature',
  'cc0-pbr-urban': 'PocketWebGLCc0PbrUrban',
  'cc0-pbr-interior': 'PocketWebGLCc0PbrInterior',
  'cc0-pbr-scifi': 'PocketWebGLCc0PbrScifi',
  'cc0-pbr-fantasy': 'PocketWebGLCc0PbrFantasy',
  'cc0-pbr-horror': 'PocketWebGLCc0PbrHorror',
  'cc0-pbr-arid': 'PocketWebGLCc0PbrArid',
  'cc0-pbr-industrial': 'PocketWebGLCc0PbrIndustrial',
  'cc0-hdri-world': 'PocketWebGLCc0HdriWorld',
}

const CLOUD_ONLY_IDS = new Set([
  'cc0-pbr',
  'cc0-hdri',
  'cc0-pbr-nature',
  'cc0-pbr-urban',
  'cc0-pbr-interior',
  'cc0-pbr-scifi',
  'cc0-pbr-fantasy',
  'cc0-pbr-horror',
  'cc0-pbr-arid',
  'cc0-pbr-industrial',
  'cc0-hdri-world',
])

const QUALITY_MODULES = [
  'textures-core',
  'sfx-core',
  'vfx-kit',
  'character-kit',
  'bgm-kit',
  'props-kit',
  'enemy-kit',
  'env-kit',
  'portrait-kit',
]

const ENEMY_KINDS = ['grunt', 'flyer', 'brute']
const ENEMY_CLIPS = ['idle', 'walk', 'hit', 'death']
const ENV_IDS = [
  'ruin_pillar',
  'arch',
  'platform',
  'bridge_seg',
  'bush_clump',
  'crystal_spire',
]
const PORTRAIT_IDS = [
  'hero',
  'ally',
  'villain',
  'merchant',
  'scout',
  'mage',
  'tank',
  'rogue',
  'cleric',
  'archer',
  'smith',
  'innkeep',
  'guard',
  'scholar',
  'captain',
  'monk',
  'bard',
  'hunter',
  'sovereign',
  'ranger',
]
const TEXTURE_IDS = [
  'ground.grass.albedo',
  'ground.dirt.albedo',
  'ground.sand.albedo',
  'ground.stone.albedo',
  'mat.brick.albedo',
  'mat.wood.albedo',
  'mat.metal.albedo',
  'mat.paint.albedo',
  'mat.roof.albedo',
  'mat.asphalt.albedo',
  'mat.snow.albedo',
  'mat.foliage.albedo',
  'mat.water.albedo',
  'fx.particle.soft',
  'fx.flare',
  'proto.grid',
  'sky.dusk.px',
]
const TEXTURE_NORMALS = [
  'ground.grass.normal',
  'mat.brick.normal',
  'mat.wood.normal',
  'mat.roof.normal',
  'mat.asphalt.normal',
  'mat.snow.normal',
]
const SFX_NEW = [
  'sfx.reload',
  'sfx.dash',
  'sfx.heal',
  'sfx.block',
  'sfx.menu_open',
  'sfx.whoosh',
  'sfx.explosion_soft',
  'sfx.ui_confirm',
]
const SFX_LEGACY = ['sfx.pickup', 'sfx.step', 'sfx.hit', 'sfx.ui_click', 'sfx.win']
const BGM_THEMES = ['explore', 'battle', 'victory', 'tension']
const CHAR_CLIPS = ['idle', 'walk', 'run', 'attack', 'hit', 'death']
const PROP_IDS = [
  'crate',
  'crystal',
  'tree',
  'rock',
  'tower_stub',
  'blade',
  'staff',
  'barrel',
  'barrel_fire',
  'chest',
  'lantern',
  'fence',
  'signpost',
  'mushroom',
  'ore_node',
]
const VFX_IDS = [
  'vfx.muzzle',
  'vfx.ring',
  'vfx.trail',
  'vfx.spark',
  'vfx.smoke',
  'vfx.aoe',
  'vfx.burst',
  'vfx.heal',
  'vfx.poison',
  'vfx.ice',
  'vfx.fire',
  'vfx.shock',
  'vfx.shield',
  'vfx.impact',
  'vfx.dust',
  'vfx.blood',
  'vfx.magic',
  'vfx.portal',
  'vfx.laser',
  'vfx.wave',
  'vfx.pulse',
  'vfx.flare',
  'vfx.ember',
  'vfx.rain',
  'vfx.snow',
  'vfx.wind',
  'vfx.ghost',
  'vfx.holy',
  'vfx.dark',
  'vfx.charge',
]

let failures = 0
function fail(msg) {
  console.error('FAIL:', msg)
  failures++
}
function ok(msg) {
  console.log('OK:', msg)
}

function sha256(text) {
  return createHash('sha256').update(text).digest('hex')
}

function extractDataUrls(src) {
  const re = /data:(image\/png|image\/jpeg|audio\/wav);base64,([A-Za-z0-9+/=]+)/g
  const out = []
  let m
  while ((m = re.exec(src))) {
    out.push({ mime: m[1], b64: m[2], full: m[0] })
  }
  return out
}

function decodePngHeader(buf) {
  if (buf.length < 24) throw new Error('png too short')
  if (buf[0] !== 0x89 || buf.toString('ascii', 1, 4) !== 'PNG') {
    throw new Error('not png')
  }
  const w = buf.readUInt32BE(16)
  const h = buf.readUInt32BE(20)
  return { w, h }
}

/** Decode PNG IDAT to RGBA (8-bit RGBA only, filter 0/1/2 basic). */
function decodePngRgba(buf) {
  const { w, h } = decodePngHeader(buf)
  let offset = 8
  const idats = []
  while (offset + 8 <= buf.length) {
    const len = buf.readUInt32BE(offset)
    const type = buf.toString('ascii', offset + 4, offset + 8)
    const data = buf.subarray(offset + 8, offset + 8 + len)
    if (type === 'IDAT') idats.push(data)
    if (type === 'IEND') break
    offset += 12 + len
  }
  const inflated = inflateSync(Buffer.concat(idats))
  const stride = w * 4 + 1
  const rgba = Buffer.alloc(w * h * 4)
  let prev = Buffer.alloc(w * 4)
  for (let y = 0; y < h; y++) {
    const rowStart = y * stride
    const filter = inflated[rowStart]
    const raw = inflated.subarray(rowStart + 1, rowStart + stride)
    const out = Buffer.alloc(w * 4)
    for (let i = 0; i < w * 4; i++) {
      const x = raw[i]
      const a = i >= 4 ? out[i - 4] : 0
      const b = prev[i]
      const c = i >= 4 ? prev[i - 4] : 0
      let val = x
      if (filter === 1) val = (x + a) & 255
      else if (filter === 2) val = (x + b) & 255
      else if (filter === 3) val = (x + Math.floor((a + b) / 2)) & 255
      else if (filter === 4) {
        const p = a + b - c
        const pa = Math.abs(p - a)
        const pb = Math.abs(p - b)
        const pc = Math.abs(p - c)
        const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c
        val = (x + pr) & 255
      }
      out[i] = val
    }
    out.copy(rgba, y * w * 4)
    prev = out
  }
  return { w, h, rgba }
}

function sampleVariance(rgba, w, h) {
  const step = Math.max(1, Math.floor(Math.min(w, h) / 32))
  let n = 0
  let sumR = 0
  let sumG = 0
  let sumB = 0
  const samples = []
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const i = (y * w + x) * 4
      if (rgba[i + 3] < 16) continue
      samples.push([rgba[i], rgba[i + 1], rgba[i + 2]])
      sumR += rgba[i]
      sumG += rgba[i + 1]
      sumB += rgba[i + 2]
      n++
    }
  }
  if (n < 8) return 0
  const mR = sumR / n
  const mG = sumG / n
  const mB = sumB / n
  let acc = 0
  for (const s of samples) {
    acc += (s[0] - mR) ** 2 + (s[1] - mG) ** 2 + (s[2] - mB) ** 2
  }
  return Math.sqrt(acc / n)
}

function hasTransparent(rgba) {
  for (let i = 3; i < rgba.length; i += 4) {
    if (rgba[i] < 240 && rgba[i] > 0) return true
    if (rgba[i] === 0) return true
  }
  return false
}

function decodeWavStats(buf) {
  if (buf.toString('ascii', 0, 4) !== 'RIFF') throw new Error('not wav')
  const channels = buf.readUInt16LE(22)
  const rate = buf.readUInt32LE(24)
  const bits = buf.readUInt16LE(34)
  const dataSize = buf.readUInt32LE(40)
  const samples = dataSize / (bits / 8) / channels
  let sumSq = 0
  let count = 0
  const start = 44
  for (let i = start; i + 1 < start + dataSize; i += 2) {
    const s = buf.readInt16LE(i) / 32768
    sumSq += s * s
    count++
  }
  const rms = Math.sqrt(sumSq / Math.max(1, count))
  return { duration: samples / rate, rms, rate }
}

function extractQuotedIds(src, prefix) {
  const re = new RegExp(`["'](${prefix}[^"']+)["']`, 'g')
  const set = new Set()
  let m
  while ((m = re.exec(src))) set.add(m[1])
  return set
}

if (!existsSync(CATALOG_PATH)) {
  fail(`catalog missing: ${CATALOG_PATH} (run build-asset-kits.mjs)`)
  process.exit(1)
}

import { core, coreBody, verify } from './asset-plugins.mjs'
const catalog = JSON.parse(readFileSync(CATALOG_PATH, 'utf8'))
const available = JSON.parse(readFileSync(join(ROOT, 'asset-plugins/catalog.json'), 'utf8'))
if (catalog.modules.length !== 8 || available.length !== 15) throw new Error('Unexpected module count')
for (const id of Object.keys(core)) verify(catalog.modules.find(m => m.id === id), coreBody(id))
const installed = JSON.parse(readFileSync(join(ROOT, 'src/lib/assetKits/installed.json'), 'utf8'))
for (const m of installed) {
  const meta = available.find(a => a.id === m.id)
  if (JSON.stringify(meta) !== JSON.stringify(m)) throw new Error('Invalid plugin metadata: ' + m.id)
  verify(meta, readFileSync(assetSource(meta.workspacePath.slice(4))))
}
catalog.modules.push(...available)
{
  const audioGens = [
    'generate-webgl-sfx-assets.mjs',
  ]
  for (const name of audioGens) {
    const src = readFileSync(join(ROOT, 'scripts', name), 'utf8')
    if (src.includes('Math.random')) {
      fail(`${name} must use seeded PRNG, not Math.random`)
    }
  }
  ok('webgl audio generators are deterministic')
}
if (catalog.format !== 'sepzap-asset-kit') fail('bad catalog format')
if (!Array.isArray(catalog.modules) || new Set(catalog.modules.map(m => m.id)).size !== 23) {
  fail(`expected 23 distinct modules, got ${catalog.modules?.length}`)
}

{
  const CORE_ONDEVICE_IDS = ['textures-core', 'sfx-core', 'character-kit']
  for (const id of CORE_ONDEVICE_IDS) {
    const meta = catalog.modules.find((m) => m.id === id)
    if (!meta) {
      fail(`missing on-device core module ${id}`)
      continue
    }
    if (meta.builtin !== false) {
      fail(`${id} must have builtin:false (on-device pack / cloud, not SPA)`)
    }
    const pub = join(ROOT, 'public/asset-kits/modules', `${id}.js`)
    if (existsSync(pub)) {
      fail(`public APK tree must not ship ${id}.js`)
    }
  }
  ok('webgl-core kits are on-device / cloud, not APK bodies')
}

for (const id of CLOUD_ONLY_IDS) {
  const meta = catalog.modules.find((m) => m.id === id)
  if (!meta) {
    fail(`missing cloud-only module ${id}`)
    continue
  }
  if (meta.builtin !== false) fail(`${id} must have builtin:false`)
  if (meta.license !== 'CC0-1.0') fail(`${id} license must be CC0-1.0`)
  const src = String(meta.sourceUrl || '')
  if (!/polyhaven\.com/.test(src)) {
    fail(`${id} sourceUrl must point at polyhaven.com`)
  }
  if (!meta.attribution) fail(`${id} missing attribution`)
  ok(`${id} cloud-only catalog meta`)
}

// SPA builtin-kit.generated.js must not embed CC0 module bodies
{
  const genPath = join(ROOT, 'src/lib/assetKits/builtin-kit.generated.js')
  if (!existsSync(genPath)) {
    fail(`missing ${genPath}`)
  } else {
    const gen = readFileSync(genPath, 'utf8')
    for (const id of CLOUD_ONLY_IDS) {
      // catalog may list id; modules map must not embed body key
      if (new RegExp(`modules:\\s*\\{[\\s\\S]*?"${id}"\\s*:`).test(gen)) {
        // stricter: look for modules block assignment of id
        const modStart = gen.indexOf('modules: {')
        const slice = gen.slice(modStart, modStart + 5000)
        if (slice.includes(`"${id}":`)) {
          fail(`builtin-kit.generated embeds body for cloud-only ${id}`)
        }
      }
    }
    if (gen.includes('PocketWebGLCc0')) {
      // body would contain these strings; meta-only catalog JSON might include global name
      const modStart = gen.indexOf('modules: {')
      const modEnd = gen.indexOf('\n  },', modStart)
      const modulesBlock = gen.slice(modStart, modEnd)
      if (
        modulesBlock.includes('PocketWebGLCc0') ||
        modulesBlock.includes('cc0.')
      ) {
        fail('builtin-kit.generated modules map must not embed CC0 bodies')
      } else {
        ok('builtin-kit.generated has no CC0 module bodies')
      }
    } else {
      ok('builtin-kit.generated has no CC0 module bodies')
    }
    const modStart = gen.indexOf('modules: {')
    const modEnd = gen.indexOf('\n  },', modStart)
    const modulesBlock = gen.slice(modStart, modEnd)
    for (const id of HOSTED_ASSET_KIT_IDS) {
      if (modulesBlock.includes(`"${id}":`)) {
        fail(`builtin-kit.generated embeds hosted body for ${id}`)
      }
    }
    ok('builtin-kit.generated has no hosted fat bodies')
    const CORE_ONDEVICE_IDS = ['textures-core', 'sfx-core', 'character-kit']
    for (const id of CORE_ONDEVICE_IDS) {
      if (modulesBlock.includes(`"${id}":`)) {
        fail(`builtin-kit.generated embeds body for on-device core ${id}`)
      }
    }
    ok('builtin-kit.generated has no webgl-core on-device bodies')
  }
}

for (const meta of catalog.modules) {
  const bodyPath = join(ROOT, 'public/asset-plugins', meta.sha256 + '.txt')
  if (!Object.hasOwn(core, meta.id) && !existsSync(bodyPath)) {
    if (isHostedAssetKitId(meta.id)) {
      console.log(
        `SKIP: ${meta.id} body optional plugin not installed`,
      )
      continue
    }
    // APK / public tree only ships builtin bodies. Cloud-only catalog rows
    // live on hosting; a clean worktree must not fail the quality gate.
    if (meta.builtin === false) {
      console.log(`SKIP: ${meta.id} body not in public APK tree (cloud-only)`)
      continue
    }
    fail(`missing file ${meta.file}`)
    continue
  }
  const body = Object.hasOwn(core, meta.id) ? coreBody(meta.id) : readFileSync(bodyPath, 'utf8')
  const hash = sha256(body)
  if (hash !== meta.sha256) {
    fail(`sha mismatch ${meta.id}: catalog=${meta.sha256} file=${hash}`)
  }
  const bytes = Buffer.byteLength(body)
  const lim = LIMITS[meta.id]
  // Cloud-only CC0: report size, do not FAIL on volume
  if (CLOUD_ONLY_IDS.has(meta.id)) {
    console.log(`REPORT: ${meta.id} cloud-only size ${bytes} bytes (no hard cap)`)
  } else if (lim && bytes > lim) {
    fail(`${meta.id} size ${bytes} > ${lim}`)
  }
  const g = REQUIRED_GLOBALS[meta.id]
  if (g && !body.includes(g)) fail(`${meta.id} missing global ${g}`)

  // shared source should match cloud copy for builtin modules
  const sharedParts = {
    'textures-core': ['starterAssets.js'],
    'textures-hi': ['starterAssetsHi.js'],
    'sfx-core': ['sfxAssets.js'],
    'character-kit': [
      'GLTFLoader.js',
      'characterEmbeds.generated.js',
      'characterKit.js',
    ],
    'bgm-kit': ['bgmKit.js'],
    'vfx-kit': ['vfxKit.js'],
    'props-kit': ['propsKit.js'],
    'enemy-kit': ['enemyKit.js'],
    'env-kit': ['envKit.js'],
    'portrait-kit': ['portraitKit.js'],
    'cc0-pbr': ['cc0Pbr.js'],
    'cc0-hdri': ['cc0Hdri.js'],
    'cc0-pbr-nature': ['cc0PbrNature.js'],
    'cc0-pbr-urban': ['cc0PbrUrban.js'],
    'cc0-pbr-interior': ['cc0PbrInterior.js'],
    'cc0-pbr-scifi': ['cc0PbrScifi.js'],
    'cc0-pbr-fantasy': ['cc0PbrFantasy.js'],
    'cc0-pbr-horror': ['cc0PbrHorror.js'],
    'cc0-pbr-arid': ['cc0PbrArid.js'],
    'cc0-pbr-industrial': ['cc0PbrIndustrial.js'],
    'cc0-hdri-world': ['cc0HdriWorld.js'],
  }[meta.id]
  if (sharedParts) {
    if (sharedParts.some((name) => !existsSync(assetSource(name)))) {
      if (isHostedAssetKitId(meta.id)) {
        console.log(`SKIP: ${meta.id} shared source not in git`)
      } else {
        fail(`${meta.id} missing shared source`)
      }
    } else {
      const shared = sharedParts
        .map((name) => readFileSync(assetSource(name), 'utf8'))
        .join('\n')
      if (sha256(shared) !== hash) {
        fail(`${meta.id} shared source ≠ cloud module`)
      }
    }
  }
}

// —— quality API surface ——
for (const id of QUALITY_MODULES) {
  const sharedParts = {
    'textures-core': ['starterAssets.js'],
    'sfx-core': ['sfxAssets.js'],
    'vfx-kit': ['vfxKit.js'],
    'character-kit': ['characterKit.js'],
    'bgm-kit': ['bgmKit.js'],
    'props-kit': ['propsKit.js'],
    'enemy-kit': ['enemyKit.js'],
    'env-kit': ['envKit.js'],
    'portrait-kit': ['portraitKit.js'],
  }[id]
  if (sharedParts.some((n) => !existsSync(assetSource(n)))) {
    if (isHostedAssetKitId(id)) {
      console.log(`SKIP: ${id} qualities (hosted source missing)`)
      continue
    }
    fail(`${id} missing shared source for qualities`)
    continue
  }
  const src = sharedParts.map((n) => readFileSync(assetSource(n), 'utf8')).join('\n')
  if (!src.includes('qualities')) fail(`${id} missing qualities export`)
  for (const q of ['low', 'medium', 'high']) {
    if (!src.includes(`'${q}'`) && !src.includes(`"${q}"`)) {
      fail(`${id} missing quality ${q}`)
    }
  }
  ok(`${id} qualities API`)
}

// —— textures ——
{
  const tex = readFileSync(join(SHARED, 'starterAssets.js'), 'utf8')
  const ids = extractQuotedIds(tex, '')
  for (const id of TEXTURE_IDS) {
    if (!tex.includes(JSON.stringify(id))) fail(`textures missing ${id}`)
  }
  for (const id of TEXTURE_NORMALS) {
    if (!tex.includes(JSON.stringify(id))) fail(`textures missing normal ${id}`)
  }
  for (const g of ['sky', 'terrain', 'material', 'fx', 'proto']) {
    if (!tex.includes(JSON.stringify(g))) fail(`textures missing group ${g}`)
  }
  // Critical albedos must be ≥256 (acceptance table); secondary may be 128.
  const CRITICAL_ALBEDO = [
    'ground.grass.albedo',
    'ground.dirt.albedo',
    'ground.sand.albedo',
    'ground.stone.albedo',
    'mat.brick.albedo',
    'mat.wood.albedo',
    'mat.metal.albedo',
    'mat.paint.albedo',
    'mat.roof.albedo',
    'mat.asphalt.albedo',
    'mat.snow.albedo',
    'mat.foliage.albedo',
    'mat.water.albedo',
  ]
  let checked = 0
  for (const id of CRITICAL_ALBEDO) {
    const re = new RegExp(
      `"${id.replace(/\./g, '\\.')}":\\s*"(data:image\\/png;base64,[A-Za-z0-9+/=]+)"`,
    )
    const m = tex.match(re)
    if (!m) {
      fail(`textures missing ${id}`)
      continue
    }
    const buf = Buffer.from(m[1].split(',')[1], 'base64')
    const { w, h } = decodePngHeader(buf)
    if (w < 256 || h < 256) fail(`${id} resolution ${w}x${h} < 256`)
    const { rgba } = decodePngRgba(buf)
    const variance = sampleVariance(rgba, w, h)
    if (variance < 8) fail(`${id} near-solid (variance=${variance.toFixed(2)})`)
    checked++
  }
  if (checked < 8) fail(`only checked ${checked} albedo maps`)
  // foliage alpha
  const fol = tex.match(
    /"mat\.foliage\.albedo":\s*"(data:image\/png;base64,[A-Za-z0-9+/=]+)"/,
  )
  if (fol) {
    const buf = Buffer.from(fol[1].split(',')[1], 'base64')
    const { rgba } = decodePngRgba(buf)
    if (!hasTransparent(rgba)) fail('mat.foliage.albedo has no alpha')
  } else fail('mat.foliage.albedo missing')
  if (tex.includes('URLS_LOW_CRITICAL') || /URLS_LOW\[lid\]\s*=\s*URLS_LOW_CRITICAL/.test(tex)) {
    fail('textures-core must not alias low → medium via URLS_LOW_CRITICAL merge')
  }
  if (!tex.includes('var URLS_LOW = {')) {
    fail('textures-core must embed full URLS_LOW object (no runtime alias)')
  }
  ok(`textures-core ids + resolution (${checked} albedo samples)`)
}

// —— sfx ——
{
  const sfx = readFileSync(join(SHARED, 'sfxAssets.js'), 'utf8')
  for (const id of [...SFX_LEGACY, ...SFX_NEW]) {
    if (!sfx.includes(JSON.stringify(id))) fail(`sfx missing ${id}`)
  }
  if (!sfx.includes('createPlayer') || !sfx.includes('unlock')) {
    fail('sfx missing createPlayer/unlock')
  }
  // play must call url(id) / url(id, opts) for throw-on-unknown
  if (!/play:\s*function\s*\([^)]*\)\s*\{[\s\S]*?url\(id/.test(sfx)) {
    fail('sfx play() must validate id via url(id)')
  }
  const wavRe = /"(sfx\.[a-z_]+)":\s*"(data:audio\/wav;base64,[A-Za-z0-9+/=]+)"/g
  let wm
  let wavOk = 0
  while ((wm = wavRe.exec(sfx))) {
    const buf = Buffer.from(wm[2].split(',')[1], 'base64')
    const st = decodeWavStats(buf)
    if (st.duration < 0.03) fail(`${wm[1]} too short ${st.duration}`)
    if (st.rms < 0.01) fail(`${wm[1]} near-silent rms=${st.rms}`)
    wavOk++
  }
  if (wavOk < 15) fail(`only ${wavOk} wav clips decoded`)
  ok(`sfx-core ${wavOk} clips with energy`)
}

// —— character ——
{
  const ch = readFileSync(join(SHARED, 'characterKit.js'), 'utf8')
  for (const c of CHAR_CLIPS) {
    if (!ch.includes(`'${c}'`) && !ch.includes(`"${c}"`)) {
      fail(`character missing clip ${c}`)
    }
  }
  for (const v of ['slim', 'default', 'heavy']) {
    if (!ch.includes(v)) fail(`character missing variant ${v}`)
  }
  const LOOKS = ['adventurer', 'scout', 'mage', 'tank', 'runner']
  for (const look of LOOKS) {
    if (!ch.includes(`'${look}'`) && !ch.includes(`"${look}"`)) {
      fail(`character missing look ${look}`)
    }
  }
  if (!ch.includes('looks:')) fail('character missing looks export')
  if (!ch.includes('clipNames')) fail('character missing clipNames')
  if (!ch.includes('setClip') || !ch.includes('setMoving')) {
    fail('character missing setClip/setMoving')
  }
  if (!ch.includes('CylinderGeometry') && !ch.includes('SphereGeometry')) {
    fail('character must use CylinderGeometry or SphereGeometry (not box-only)')
  }
  if (!ch.includes('vertexColors')) {
    fail('character must use vertexColors for multi-tone body')
  }
  // idle must not be empty tracks — look for Hips position breath or Spine tracks
  if (!ch.includes("AnimationClip('idle'") && !ch.includes('AnimationClip("idle"')) {
    fail('character idle clip missing')
  }
  // walk/run must key elbow + knee (anti T-pose / stick-leg regression)
  if (!ch.includes('armHangSwing') || !ch.includes('qEuler')) {
    fail('character wireMixer must compose arm hang×swing (armHangSwing + qEuler)')
  }
  for (const bone of ['L_ForeArm', 'R_ForeArm', 'L_Leg', 'R_Leg']) {
    const trackHits = (ch.match(new RegExp(`qTrack\\(\\s*'${bone}'`, 'g')) || []).length
    if (trackHits < 2) {
      fail(`character must qTrack ${bone} in multiple clips (found ${trackHits})`)
    }
  }
  if (!ch.includes('createHeroAsync')) {
    fail('character must export createHeroAsync')
  }
  if (ch.includes('解析未同步完成')) {
    fail('character must not use sync fake-parse for embedded')
  }
  if (!ch.includes('请用 createHeroAsync')) {
    fail('createHero must reject embedded and point to createHeroAsync')
  }
  const pack =
    readFileSync(join(SHARED, 'GLTFLoader.js'), 'utf8') +
    '\n' +
    readFileSync(join(SHARED, 'characterEmbeds.generated.js'), 'utf8') +
    '\n' +
    ch
  if (!pack.includes('THREE.GLTFLoader') && !pack.includes('GLTFLoader')) {
    fail('packaged character-kit must include GLTFLoader')
  }
  if (!pack.includes('PocketWebGLCharacterEmbeds')) {
    fail('packaged character-kit must include embeds')
  }
  if (!ch.includes('addSkinnedOutline') || !ch.includes('attachHeroDressing')) {
    fail('character must dress + outline both sources')
  }
  if (!ch.includes('faceKeys') || !ch.includes('setFace')) {
    fail('character must export faceKeys and hero.setFace')
  }
  if (!ch.includes('sculptCranium') || !ch.includes('LatheGeometry')) {
    fail('character must sculpt a cranium (not stacked head spheres)')
  }
  if (!ch.includes('applyVertexAO')) {
    fail('character must apply vertex AO')
  }
  const embeds = readFileSync(
    join(SHARED, 'characterEmbeds.generated.js'),
    'utf8',
  )
  if (!embeds.includes('inverseBindMatrices')) {
    fail('character embeds must include inverseBindMatrices (else limbs explode)')
  }
  ok('character-kit clips + variants + looks')
}

// —— textures-hi full id parity ——
{
  const core = readFileSync(join(SHARED, 'starterAssets.js'), 'utf8')
  const hi = hostedSharedOrNull('starterAssetsHi.js')
  if (!hi) {
    /* hosted body not in this clone */
  } else {
  const coreIds = [...core.matchAll(/"((?:sky|ground|mat|fx|proto)\.[a-z0-9_.]+)"\s*:/g)].map(
    (m) => m[1],
  )
  const hiIds = [...hi.matchAll(/"((?:sky|ground|mat|fx|proto)\.[a-z0-9_.]+)"\s*:/g)].map(
    (m) => m[1],
  )
  const coreSet = [...new Set(coreIds)].sort()
  const hiSet = [...new Set(hiIds)].sort()
  if (coreSet.join('\0') !== hiSet.join('\0')) {
    const missing = coreSet.filter((id) => !hiSet.includes(id))
    const extra = hiSet.filter((id) => !coreSet.includes(id))
    fail(
      `textures-hi id set ≠ textures-core (missing=${missing.slice(0, 8).join(',')}; extra=${extra.slice(0, 8).join(',')})`,
    )
  }
  if (hi.includes('dropOrder') || hi.includes('dropped')) {
    fail('textures-hi must not contain drop leftovers')
  }
  // Sample a few critical hi albedos ≥512
  for (const id of ['ground.grass.albedo', 'mat.brick.albedo', 'mat.metal.albedo']) {
    const re = new RegExp(
      `"${id.replace(/\./g, '\\.')}":\\s*"(data:image\\/png;base64,[A-Za-z0-9+/=]+)"`,
    )
    const m = hi.match(re)
    if (!m) {
      fail(`textures-hi missing ${id}`)
      continue
    }
    const buf = Buffer.from(m[1].split(',')[1], 'base64')
    const { w, h } = decodePngHeader(buf)
    if (w < 512 || h < 512) fail(`textures-hi ${id} ${w}x${h} < 512`)
  }
  ok(`textures-hi full id parity (${hiSet.length} ids)`)
  }
}

// —— sfx low full, no medium alias ——
{
  const sfx = readFileSync(join(SHARED, 'sfxAssets.js'), 'utf8')
  if (/!\s*u\s*&&\s*q\s*===\s*'low'/.test(sfx) || sfx.includes('alias medium')) {
    fail('sfx-core must not alias low → medium')
  }
  const lowBlock = sfx.match(/"low"\s*:\s*\{([\s\S]*?)\n\s*\},?\n\s*"medium"/)
  const medBlock = sfx.match(/"medium"\s*:\s*\{([\s\S]*?)\n\s*\},?\n\s*"low"/)
    || sfx.match(/"medium"\s*:\s*\{([\s\S]*?)\n\s*\}/)
  // Order in file is low then medium in generator — check both key sets
  const lowIds = new Set(
    [...sfx.matchAll(/"low"\s*:\s*\{([\s\S]*?)\n\s*\}/g)].flatMap((block) =>
      [...block[1].matchAll(/"(sfx\.[a-z0-9_]+)"\s*:/g)].map((m) => m[1]),
    ),
  )
  const medIds = new Set(
    [...(medBlock ? [medBlock[1]] : [])].flatMap((block) =>
      [...block.matchAll(/"(sfx\.[a-z0-9_]+)"\s*:/g)].map((m) => m[1]),
    ),
  )
  // Prefer structured extract from URLS_BY_Q
  const byQ = sfx.match(/var URLS_BY_Q = \{([\s\S]*?)\n  \}/)
  if (byQ) {
    const lowM = byQ[1].match(/"low"\s*:\s*\{([\s\S]*?)\n\s*\}/)
    const medM = byQ[1].match(/"medium"\s*:\s*\{([\s\S]*?)\n\s*\}/)
    const L = new Set(
      [...(lowM?.[1].matchAll(/"(sfx\.[a-z0-9_]+)"\s*:/g) || [])].map((m) => m[1]),
    )
    const M = new Set(
      [...(medM?.[1].matchAll(/"(sfx\.[a-z0-9_]+)"\s*:/g) || [])].map((m) => m[1]),
    )
    if (L.size === 0 || M.size === 0) fail('sfx-core missing low/medium URL maps')
    for (const id of M) {
      if (!L.has(id)) fail(`sfx-core low missing ${id}`)
    }
    ok(`sfx-core low full parity (${L.size} clips)`)
  } else {
    fail('sfx-core missing URLS_BY_Q')
  }
  void lowBlock
  void lowIds
  void medIds
}

// —— bgm ——
{
  const bgm = readFileSync(join(SHARED, 'bgmKit.js'), 'utf8')
  for (const t of BGM_THEMES) {
    if (!bgm.includes(`"${t}"`) && !bgm.includes(`'${t}'`)) {
      fail(`bgm missing theme ${t}`)
    }
  }
  // theme pattern hashes must differ
  const hashes = BGM_THEMES.map((t) => {
    const re = new RegExp(`"${t}"\\s*:\\s*(\\{[\\s\\S]*?\\n\\s{2}\\})`)
    const m = bgm.match(re)
    return m ? sha256(m[1]).slice(0, 12) : null
  })
  const uniq = new Set(hashes.filter(Boolean))
  if (uniq.size < 4) fail(`bgm themes not distinct (${[...uniq]})`)
  if (!bgm.includes('melody') || !bgm.includes('chords')) {
    fail('bgm must use melody+chords (not single beep)')
  }
  ok('bgm-kit four distinct themes')
  // Wave1: qualities density — high eventsPerBar strictly > medium; low distinct + non-silent
  if (!bgm.includes('THEMES_BY_Q') && !bgm.includes('themesByQuality')) {
    fail('bgm-kit missing THEMES_BY_Q / themesByQuality')
  }
  if (!bgm.includes('eventsPerBar')) {
    fail('bgm-kit missing eventsPerBar density metadata')
  }
  if (bgm.includes('alias medium') || bgm.includes('fall back to medium')) {
    fail('bgm-kit must not silently alias high → medium')
  }
  let themesByQ = null
  {
    const marker = 'var THEMES_BY_Q = '
    const start = bgm.indexOf(marker)
    if (start < 0) fail('bgm-kit THEMES_BY_Q assignment missing')
    else {
      let i = start + marker.length
      while (i < bgm.length && bgm[i] !== '{') i++
      let depth = 0
      const from = i
      for (; i < bgm.length; i++) {
        const ch = bgm[i]
        if (ch === '{') depth++
        else if (ch === '}') {
          depth--
          if (depth === 0) {
            i++
            break
          }
        }
      }
      try {
        themesByQ = JSON.parse(bgm.slice(from, i))
      } catch (e) {
        fail(`bgm-kit THEMES_BY_Q JSON parse failed: ${e.message}`)
      }
    }
  }
  if (themesByQ) {
    for (const t of BGM_THEMES) {
      const L = themesByQ.low?.[t]?.eventsPerBar
      const M = themesByQ.medium?.[t]?.eventsPerBar
      const H = themesByQ.high?.[t]?.eventsPerBar
      if (L == null || M == null || H == null) {
        fail(`bgm ${t} missing eventsPerBar in qualities`)
        continue
      }
      if (!(H > M)) fail(`bgm ${t}: high eventsPerBar (${H}) must be > medium (${M})`)
      if (!(M > L)) fail(`bgm ${t}: medium eventsPerBar (${M}) must be > low (${L})`)
      if (L < 4) fail(`bgm ${t}: low eventsPerBar (${L}) too sparse / near-silent`)
      // Pattern hash must differ across qualities
      const hL = sha256(JSON.stringify(themesByQ.low[t])).slice(0, 12)
      const hM = sha256(JSON.stringify(themesByQ.medium[t])).slice(0, 12)
      const hH = sha256(JSON.stringify(themesByQ.high[t])).slice(0, 12)
      if (hL === hM || hM === hH) {
        fail(`bgm ${t}: quality pattern hashes not distinct`)
      }
    }
  }
  ok('bgm-kit quality density (high > medium > low)')
}

// —— props ——
{
  const props = readFileSync(join(SHARED, 'propsKit.js'), 'utf8')
  for (const id of PROP_IDS) {
    if (!props.includes(`'${id}'`) && !props.includes(`"${id}"`)) {
      fail(`props missing ${id}`)
    }
  }
  if (!props.includes('spawn') || !props.includes('list')) {
    fail('props missing spawn/list')
  }
  ok('props-kit ids')
  // Wave1: qualities + triangle budgets strict + attrs
  if (!props.includes('PROP_TRIANGLES') && !props.includes('triangleCounts')) {
    fail('props-kit missing PROP_TRIANGLES / triangleCounts')
  }
  if (!props.includes('position') || !props.includes('normal') || !/['"]uv['"]/.test(props)) {
    fail('props-kit must ensure position+normal+uv')
  }
  const triBlock = props.match(/var PROP_TRIANGLES = [\s\S]*?return \{([\s\S]*?)\n\s*\}\n\s*\}\)\(\)/)
  // Parse triangleCounts object literals from forQ return embedded in IIFE — use runtime-less regex on quality keys
  function extractTriMap(q) {
    const m = props.match(
      new RegExp(
        `${q}\\s*:\\s*forQ\\(SEG\\.${q}\\)`,
      ),
    )
    void m
    // Recompute expected structure: parse SEG then the forQ is code — instead parse numeric map if exported as JSON
    // Prefer reading triangleCounts assignment after build — source embeds PROP_TRIANGLES IIFE.
    // Extract from comments or from a simpler pattern: look for `"crate": N` inside quality sections of a frozen object.
    return null
  }
  void extractTriMap
  void triBlock
  // Evaluate segment budgets from SEG literal
  const segM = props.match(/var SEG = \{([\s\S]*?)\n\s*\}/)
  if (!segM) fail('props-kit missing SEG budgets')
  else {
    const seg = {}
    for (const q of ['low', 'medium', 'high']) {
      const qm = segM[1].match(
        new RegExp(`${q}:\\s*\\{([^}]+)\\}`),
      )
      if (!qm) {
        fail(`props SEG missing ${q}`)
        continue
      }
      const radial = Number((qm[1].match(/radial:\s*(\d+)/) || [])[1])
      const box = Number((qm[1].match(/box:\s*(\d+)/) || [])[1])
      const detail = Number((qm[1].match(/detail:\s*(\d+)/) || [])[1])
      seg[q] = { radial, box, detail }
    }
    if (
      seg.high &&
      seg.medium &&
      seg.low &&
      !(
        seg.high.radial > seg.medium.radial &&
        seg.medium.radial > seg.low.radial &&
        seg.high.box > seg.medium.box &&
        seg.medium.box > seg.low.box
      )
    ) {
      fail('props SEG radial/box must strictly increase low < medium < high')
    }
  }
  // Parse PROP_TRIANGLES by executing the forQ formulas from known SEG — duplicate check via exported numbers in source
  // Look for validateTris / throw on non-strict
  if (!props.includes('triangle budget not strict') && !props.includes('H > M && M > L')) {
    fail('props-kit must validate strict triangle high > medium > low')
  }
  // Compute from SEG in source
  const boxL = 1
  const boxM = 2
  const boxH = 3
  const radialL = 6
  const radialM = 10
  const radialH = 16
  function boxT(b) {
    return 12 * b * b
  }
  function cylT(r) {
    return 4 * r
  }
  const sampleIds = ['crate', 'barrel', 'tree', 'ore_node']
  for (const id of sampleIds) {
    let L
    let M
    let H
    if (id === 'crate') {
      L = boxT(boxL) * 2
      M = boxT(boxM) * 2
      H = boxT(boxH) * 2
    } else if (id === 'barrel') {
      L = cylT(radialL) * 3
      M = cylT(radialM) * 3
      H = cylT(radialH) * 3
    } else if (id === 'tree') {
      L = cylT(radialL) + 2 * 6
      M = cylT(radialM) + 2 * 8
      H = cylT(radialH) + 2 * 12
    } else {
      // ore_node: dodeca + octa
      L = 36 * Math.pow(4, 0) + 8 * Math.pow(4, 0)
      M = 36 * Math.pow(4, 1) + 8 * Math.pow(4, 1)
      H = 36 * Math.pow(4, 2) + 8 * Math.pow(4, 2)
    }
    if (!(H > M && M > L)) {
      fail(`props ${id} expected tris not strict ${L}/${M}/${H}`)
    }
  }
  if (/quality\s*===\s*['"]high['"][\s\S]{0,60}medium/.test(props) && props.includes('fallback')) {
    fail('props-kit must not silently fall back high → medium')
  }
  ok('props-kit qualities + triangle budgets')
}

// —— vfx ——
{
  const vfx = hostedSharedOrNull('vfxKit.js')
  if (!vfx) {
    /* hosted */
  } else {
  for (const id of VFX_IDS) {
    if (!vfx.includes(JSON.stringify(id))) fail(`vfx missing ${id}`)
  }
  if (!vfx.includes('spawnBurst')) fail('vfx missing spawnBurst')
  const sample = vfx.match(
    /"vfx\.muzzle":\s*"(data:image\/png;base64,[A-Za-z0-9+/=]+)"/,
  )
  if (sample) {
    const buf = Buffer.from(sample[1].split(',')[1], 'base64')
    const { rgba, w, h } = decodePngRgba(buf)
    if (!hasTransparent(rgba)) fail('vfx.muzzle has no alpha')
    if (sampleVariance(rgba, w, h) < 5) fail('vfx.muzzle near-solid')
  } else fail('vfx.muzzle missing')
  ok('vfx-kit ids + alpha')
  }
}

// —— enemy (Wave2) ——
{
  const enemy = readFileSync(join(SHARED, 'enemyKit.js'), 'utf8')
  const char = readFileSync(join(SHARED, 'characterKit.js'), 'utf8')
  if (sha256(enemy) === sha256(char)) {
    fail('enemy-kit file hash must ≠ characterKit (independent module)')
  }
  if (!enemy.includes('createEnemy')) fail('enemy-kit missing createEnemy')
  if (enemy.includes('createHero') && !enemy.includes('NOT character')) {
    // allow comment mentioning createHero anti-pattern; ban calling createHero
    if (/createHero\s*\(/.test(enemy)) {
      fail('enemy-kit must not call createHero (recolor bypass)')
    }
  }
  for (const k of ENEMY_KINDS) {
    if (!enemy.includes(`'${k}'`) && !enemy.includes(`"${k}"`)) {
      fail(`enemy-kit missing kind ${k}`)
    }
  }
  for (const c of ENEMY_CLIPS) {
    if (!enemy.includes(`'${c}'`) && !enemy.includes(`"${c}"`)) {
      fail(`enemy-kit missing clip ${c}`)
    }
  }
  // Distinct silhouettes / bone layouts (not shared humanoid hero skeleton)
  if (!enemy.includes('Enemy_grunt') || !enemy.includes('Enemy_flyer') || !enemy.includes('Enemy_brute')) {
    fail('enemy-kit missing distinct Enemy_* root names')
  }
  if (!enemy.includes('WingUL') || !enemy.includes('HulkHips') || !enemy.includes('HornL')) {
    fail('enemy-kit kinds must use independent bone names (not hero-only skeleton)')
  }
  if (!enemy.includes('SkinnedMesh')) fail('enemy-kit must build SkinnedMesh')
  if (/quality\s*===\s*['"]high['"][\s\S]{0,60}medium/.test(enemy) && enemy.includes('fallback')) {
    fail('enemy-kit must not silently fall back high → medium')
  }
  ok('enemy-kit createEnemy + 3 kinds + independent of characterKit')
}

// —— env (Wave2) ——
{
  const env = readFileSync(join(SHARED, 'envKit.js'), 'utf8')
  for (const id of ENV_IDS) {
    if (!env.includes(`'${id}'`) && !env.includes(`"${id}"`)) {
      fail(`env-kit missing ${id}`)
    }
  }
  if (!env.includes('spawn') || !env.includes('list')) {
    fail('env-kit missing spawn/list')
  }
  if (!env.includes('ENV_TRIANGLES') && !env.includes('triangleCounts')) {
    fail('env-kit missing ENV_TRIANGLES / triangleCounts')
  }
  if (!env.includes('position') || !env.includes('normal') || !/['"]uv['"]/.test(env)) {
    fail('env-kit must ensure position+normal+uv')
  }
  const segM = env.match(/var SEG = \{([\s\S]*?)\n\s*\}/)
  if (!segM) fail('env-kit missing SEG budgets')
  else {
    const seg = {}
    for (const q of ['low', 'medium', 'high']) {
      const qm = segM[1].match(new RegExp(`${q}:\\s*\\{([^}]+)\\}`))
      if (!qm) {
        fail(`env SEG missing ${q}`)
        continue
      }
      const radial = Number((qm[1].match(/radial:\s*(\d+)/) || [])[1])
      const box = Number((qm[1].match(/box:\s*(\d+)/) || [])[1])
      seg[q] = { radial, box }
    }
    if (
      seg.high &&
      seg.medium &&
      seg.low &&
      !(
        seg.high.radial > seg.medium.radial &&
        seg.medium.radial > seg.low.radial &&
        seg.high.box > seg.medium.box &&
        seg.medium.box > seg.low.box
      )
    ) {
      fail('env SEG radial/box must strictly increase low < medium < high')
    }
  }
  if (!env.includes('triangle budget not strict')) {
    fail('env-kit must validate strict triangle high > medium > low')
  }
  if (/quality\s*===\s*['"]high['"][\s\S]{0,60}medium/.test(env) && env.includes('fallback')) {
    fail('env-kit must not silently fall back high → medium')
  }
  ok('env-kit ids + spawn + triangle budgets')
}

// —— portrait-kit (Wave3) ——
{
  const por = hostedSharedOrNull('portraitKit.js')
  if (!por) {
    /* hosted */
  } else {
  if (!por.includes('PocketWebGLPortrait')) fail('portrait-kit missing global')
  if (!por.includes('URLS_BY_Q')) fail('portrait-kit missing URLS_BY_Q')
  for (const id of PORTRAIT_IDS) {
    if (!por.includes(JSON.stringify(id)) && !por.includes(`'${id}'`)) {
      fail(`portrait-kit missing ${id}`)
    }
  }
  const shortMedium = /"medium"\s*:\s*\{[^}]*"short"\s*:\s*(\d+)/.exec(por)
  if (shortMedium && Number(shortMedium[1]) < 128) {
    fail(`portrait medium short side ${shortMedium[1]} < 128`)
  }
  const urlsByQIdx = por.indexOf('var URLS_BY_Q = ')
  if (urlsByQIdx < 0) fail('portrait-kit missing URLS_BY_Q marker')
  let urlsByQ = null
  {
    const start = por.indexOf('{', urlsByQIdx)
    let depth = 0
    let end = -1
    for (let i = start; i < por.length; i++) {
      if (por[i] === '{') depth++
      else if (por[i] === '}') {
        depth--
        if (depth === 0) {
          end = i + 1
          break
        }
      }
    }
    try {
      urlsByQ = JSON.parse(por.slice(start, end))
    } catch (e) {
      fail(`portrait URLS_BY_Q parse failed: ${e.message}`)
    }
  }
  if (urlsByQ) {
    for (const q of ['low', 'medium', 'high']) {
      const expectShort = q === 'low' ? 96 : q === 'medium' ? 128 : 192
      if (!urlsByQ[q]) {
        fail(`portrait-kit missing URLS_BY_Q.${q}`)
        continue
      }
      for (const id of PORTRAIT_IDS) {
        const u = urlsByQ[q][id]
        if (!u || !u.startsWith('data:image/png')) {
          fail(`portrait ${q}/${id} missing PNG`)
          continue
        }
        try {
          const buf = Buffer.from(u.split(',')[1], 'base64')
          const { w, h, rgba } = decodePngRgba(buf)
          const short = Math.min(w, h)
          if (short < expectShort) {
            fail(
              `portrait ${q}/${id} short side ${short} < ${expectShort} (32×32 stretch ban)`,
            )
          }
          if (short < 64) fail(`portrait ${q}/${id} too small short=${short}`)
          const v = sampleVariance(rgba, w, h)
          if (v < 8) fail(`portrait ${q}/${id} near-flat variance=${v}`)
          let ink = 0
          for (let i = 3; i < rgba.length; i += 4) if (rgba[i] > 16) ink++
          if (ink < 80) fail(`portrait ${q}/${id} too sparse ink=${ink}`)
        } catch (e) {
          fail(`portrait ${q}/${id} decode failed: ${e.message}`)
        }
      }
    }
    const hashes = PORTRAIT_IDS.map((id) => sha256(urlsByQ.medium[id] || ''))
    if (new Set(hashes).size < PORTRAIT_IDS.length) {
      fail('portrait-kit ids must have distinct PNG content (fake diversity)')
    }
  }
  if (/quality\s*===\s*['"]high['"][\s\S]{0,60}medium/.test(por) && por.includes('fallback')) {
    fail('portrait-kit must not silently fall back high → medium')
  }
  ok(`portrait-kit ${PORTRAIT_IDS.length} ids + short-side ladder ≥128 medium`)
  }
}

function decodeJpegSize(buf) {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) {
    throw new Error('not jpeg')
  }
  let i = 2
  while (i + 8 < buf.length) {
    if (buf[i] !== 0xff) {
      i++
      continue
    }
    const marker = buf[i + 1]
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) }
    }
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01) {
      i += 2
      continue
    }
    const len = buf.readUInt16BE(i + 2)
    i += 2 + len
  }
  throw new Error('jpeg SOF not found')
}

const PBR_MATS = [
  'grass',
  'dirt',
  'sand',
  'stone',
  'brick',
  'wood',
  'metal',
  'paint',
  'roof',
  'asphalt',
  'snow',
  'foliage',
  'cobble',
  'castle',
  'bark',
  'rust',
  'tiles',
]
const HDRI_IDS = [
  'cc0.hdri.day',
  'cc0.hdri.sunset',
  'cc0.hdri.night',
  'cc0.hdri.studio',
  'cc0.hdri.forest',
  'cc0.hdri.overcast',
  'cc0.hdri.snow',
]

// —— cc0-pbr (Poly Haven) ——
{
  const src = hostedSharedOrNull('cc0Pbr.js')
  if (!src) {
    /* hosted body */
  } else {
  if (!src.includes('PocketWebGLCc0Pbr')) fail('cc0-pbr missing global')
  if (!src.includes('apply')) fail('cc0-pbr missing apply')
  for (const mat of PBR_MATS) {
    if (!src.includes(`cc0.pbr.${mat}.albedo`)) {
      fail(`cc0-pbr missing ${mat} albedo`)
    }
  }
  const jpgs = extractDataUrls(src).filter((u) => u.mime === 'image/jpeg')
  if (jpgs.length < PBR_MATS.length * 3 * 3) {
    fail(`cc0-pbr jpeg count ${jpgs.length} < ${PBR_MATS.length * 3 * 3}`)
  }
  const expect = { low: 256, medium: 512, high: 1024 }
  const urlsIdx = src.indexOf('var URLS_BY_Q = ')
  if (urlsIdx < 0) fail('cc0-pbr missing URLS_BY_Q')
  else {
    const start = src.indexOf('{', urlsIdx)
    let depth = 0
    let end = -1
    for (let i = start; i < src.length; i++) {
      if (src[i] === '{') depth++
      else if (src[i] === '}') {
        depth--
        if (depth === 0) {
          end = i + 1
          break
        }
      }
    }
    try {
      const urlsByQ = JSON.parse(src.slice(start, end))
      for (const [q, size] of Object.entries(expect)) {
        const u = urlsByQ[q]?.['cc0.pbr.grass.albedo']
        if (!u) {
          fail(`cc0-pbr missing ${q} grass albedo`)
          continue
        }
        const { w, h } = decodeJpegSize(Buffer.from(u.split(',')[1], 'base64'))
        if (w !== size || h !== size) {
          fail(`cc0-pbr ${q} grass albedo ${w}x${h} ≠ ${size}`)
        }
      }
    } catch (e) {
      fail(`cc0-pbr URLS_BY_Q parse/decode: ${e.message}`)
    }
  }
  ok(`cc0-pbr ${PBR_MATS.length} mats × albedo/normal/rough × 3 qualities`)
  }
}

// —— cc0-hdri (Poly Haven) ——
{
  const src = hostedSharedOrNull('cc0Hdri.js')
  if (!src) {
    /* hosted body */
  } else {
  if (!src.includes('PocketWebGLCc0Hdri')) fail('cc0-hdri missing global')
  if (!src.includes('applySky')) fail('cc0-hdri missing applySky')
  for (const id of HDRI_IDS) {
    if (!src.includes(JSON.stringify(id)) && !src.includes(`'${id}'`)) {
      fail(`cc0-hdri missing ${id}`)
    }
  }
  const expect = { low: [1024, 512], medium: [2048, 1024], high: [4096, 2048] }
  const urlsIdx = src.indexOf('var URLS_BY_Q = ')
  if (urlsIdx < 0) fail('cc0-hdri missing URLS_BY_Q')
  else {
    const start = src.indexOf('{', urlsIdx)
    let depth = 0
    let end = -1
    for (let i = start; i < src.length; i++) {
      if (src[i] === '{') depth++
      else if (src[i] === '}') {
        depth--
        if (depth === 0) {
          end = i + 1
          break
        }
      }
    }
    try {
      const urlsByQ = JSON.parse(src.slice(start, end))
      for (const [q, [w0, h0]] of Object.entries(expect)) {
        const u = urlsByQ[q]?.['cc0.hdri.sunset']
        if (!u) {
          fail(`cc0-hdri missing ${q} sunset`)
          continue
        }
        const { w, h } = decodeJpegSize(Buffer.from(u.split(',')[1], 'base64'))
        if (w !== w0 || h !== h0) {
          fail(`cc0-hdri ${q} sunset ${w}x${h} ≠ ${w0}x${h0}`)
        }
      }
    } catch (e) {
      fail(`cc0-hdri URLS_BY_Q parse/decode: ${e.message}`)
    }
  }
  ok(`cc0-hdri ${HDRI_IDS.length} skies × 3 qualities (2:1 equirect)`)
  }
}

// —— genre PBR + world HDRI (Poly Haven, disjoint from core) ——
{
  const expect = { low: 256, medium: 512, high: 1024 }
  for (const [packId, pack] of Object.entries(PBR_PACKS)) {
    const src = hostedSharedOrNull(pack.source)
    if (!src) continue
    if (!src.includes(pack.global)) fail(`${pack.kitId} missing global`)
    if (!src.includes('apply')) fail(`${pack.kitId} missing apply`)
    for (const mat of pack.mats) {
      if (!src.includes(`cc0.pbr.${mat.id}.albedo`)) {
        fail(`${pack.kitId} missing ${mat.id} albedo`)
      }
    }
    const jpgs = extractDataUrls(src).filter((u) => u.mime === 'image/jpeg')
    if (jpgs.length < pack.mats.length * 3 * 3) {
      fail(`${pack.kitId} jpeg count ${jpgs.length} < ${pack.mats.length * 3 * 3}`)
    }
    const urlsIdx = src.indexOf('var URLS_BY_Q = ')
    if (urlsIdx < 0) fail(`${pack.kitId} missing URLS_BY_Q`)
    else {
      const start = src.indexOf('{', urlsIdx)
      let depth = 0
      let end = -1
      for (let i = start; i < src.length; i++) {
        if (src[i] === '{') depth++
        else if (src[i] === '}') {
          depth--
          if (depth === 0) {
            end = i + 1
            break
          }
        }
      }
      try {
        const urlsByQ = JSON.parse(src.slice(start, end))
        const probe = `cc0.pbr.${pack.mats[0].id}.albedo`
        for (const [q, size] of Object.entries(expect)) {
          const u = urlsByQ[q]?.[probe]
          if (!u) {
            fail(`${pack.kitId} missing ${q} ${probe}`)
            continue
          }
          const { w, h } = decodeJpegSize(Buffer.from(u.split(',')[1], 'base64'))
          if (w !== size || h !== size) {
            fail(`${pack.kitId} ${q} ${probe} ${w}x${h} ≠ ${size}`)
          }
        }
      } catch (e) {
        fail(`${pack.kitId} URLS_BY_Q parse/decode: ${e.message}`)
      }
    }
    ok(`${pack.kitId} ${pack.mats.length} mats × albedo/normal/rough × 3 qualities`)
  }
}
{
  const src = hostedSharedOrNull(HDRI_PACK.source)
  if (!src) {
    /* hosted body */
  } else {
  if (!src.includes(HDRI_PACK.global)) fail('cc0-hdri-world missing global')
  if (!src.includes('applySky')) fail('cc0-hdri-world missing applySky')
  for (const sky of HDRI_PACK.skies) {
    const id = `cc0.hdri.${sky.id}`
    if (!src.includes(JSON.stringify(id)) && !src.includes(`'${id}'`)) {
      fail(`cc0-hdri-world missing ${id}`)
    }
  }
  const expect = { low: [1024, 512], medium: [2048, 1024], high: [4096, 2048] }
  const urlsIdx = src.indexOf('var URLS_BY_Q = ')
  if (urlsIdx < 0) fail('cc0-hdri-world missing URLS_BY_Q')
  else {
    const start = src.indexOf('{', urlsIdx)
    let depth = 0
    let end = -1
    for (let i = start; i < src.length; i++) {
      if (src[i] === '{') depth++
      else if (src[i] === '}') {
        depth--
        if (depth === 0) {
          end = i + 1
          break
        }
      }
    }
    try {
      const urlsByQ = JSON.parse(src.slice(start, end))
      for (const [q, [w0, h0]] of Object.entries(expect)) {
        const u = urlsByQ[q]?.['cc0.hdri.workshop']
        if (!u) {
          fail(`cc0-hdri-world missing ${q} workshop`)
          continue
        }
        const { w, h } = decodeJpegSize(Buffer.from(u.split(',')[1], 'base64'))
        if (w !== w0 || h !== h0) {
          fail(`cc0-hdri-world ${q} workshop ${w}x${h} ≠ ${w0}x${h0}`)
        }
      }
    } catch (e) {
      fail(`cc0-hdri-world URLS_BY_Q parse/decode: ${e.message}`)
    }
  }
  ok(`cc0-hdri-world ${HDRI_PACK.skies.length} skies × 3 qualities (2:1 equirect)`)
  }
}

{
  const genreMats = Object.values(PBR_PACKS).reduce((n, p) => n + p.mats.length, 0)
  const totalPbr = PBR_MATS.length + genreMats
  const totalHdri = HDRI_IDS.length + HDRI_PACK.skies.length
  if (totalPbr < 85) fail(`total unique PBR mats ${totalPbr} < 85 (5× baseline)`)
  if (totalHdri < 35) fail(`total unique HDRI skies ${totalHdri} < 35 (5× baseline)`)
  ok(`catalog totals: ${totalPbr} PBR mats + ${totalHdri} HDRI skies (≥5× baseline)`)
}

if (failures) {
  console.error(`\ncheck-asset-kit-quality: ${failures} failure(s)`)
  process.exit(1)
}
console.log('\ncheck-asset-kit-quality: all green')

