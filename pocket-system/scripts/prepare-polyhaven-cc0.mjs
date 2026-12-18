#!/usr/bin/env node
/**
 * Fetch Poly Haven CC0 PBR + HDRI, resize for sepzap-asset-kit.
 * Output: third_party/polyhaven-cc0/{pbr,hdri}/ + NOTICE
 *
 * Usage: node scripts/prepare-polyhaven-cc0.mjs
 *
 * Assets are CC0 1.0 (https://polyhaven.com/license).
 * Runtime kits must NOT fetch dl.polyhaven.org — vendor then embed.
 */
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  writeFileSync,
  rmSync,
  statSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const VENDOR = join(ROOT, 'third_party/polyhaven-cc0')
const CACHE = join(VENDOR, '_cache')
const UA = 'PocketSystem/1.0 (asset-kit vendor; https://github.com/)'
const API = 'https://api.polyhaven.com'

/** Sepzok mat id → Poly Haven texture id (verified 2026-08-15). */
const MATERIALS = [
  { id: 'grass', ph: 'forest_ground_04' },
  { id: 'dirt', ph: 'dirt' },
  { id: 'sand', ph: 'sand_01' },
  { id: 'stone', ph: 'rock_wall' },
  { id: 'brick', ph: 'brick_wall_02' },
  { id: 'wood', ph: 'wood_floor' },
  { id: 'metal', ph: 'metal_plate' },
  { id: 'paint', ph: 'concrete_floor_02' },
  { id: 'roof', ph: 'roof_07' },
  { id: 'asphalt', ph: 'asphalt_02' },
  { id: 'snow', ph: 'snow_02' },
  { id: 'foliage', ph: 'moss_01' },
  { id: 'cobble', ph: 'cobblestone_floor_01' },
  { id: 'castle', ph: 'castle_brick_02_red' },
  { id: 'bark', ph: 'bark_willow_02' },
  { id: 'rust', ph: 'rusty_metal_02' },
  { id: 'tiles', ph: 'blue_floor_tiles_01' },
]

const HDRIS = [
  { id: 'day', ph: 'kloppenheim_06_puresky' },
  { id: 'sunset', ph: 'venice_sunset' },
  { id: 'night', ph: 'moonless_golf' },
  { id: 'studio', ph: 'studio_small_08' },
  { id: 'forest', ph: 'forest_slope' },
  { id: 'overcast', ph: 'kloofendal_48d_partly_cloudy' },
  { id: 'snow', ph: 'winter_evening' },
]

const MAPS = [
  { key: 'albedo', ph: 'Diffuse', prefer: 'jpg' },
  { key: 'normal', ph: 'nor_gl', prefer: 'jpg' },
  { key: 'rough', ph: 'Rough', prefer: 'jpg' },
]

/** high=1k native; do not upscale. */
const PBR_SIZES = { low: 256, medium: 512, high: 1024 }
const HDRI_SIZES = {
  low: [1024, 512],
  medium: [2048, 1024],
  high: [4096, 2048],
}

function ensureDir(p) {
  mkdirSync(p, { recursive: true })
}

function requireFfmpeg() {
  const r = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' })
  if (r.status !== 0) {
    throw new Error('ffmpeg required to resize Poly Haven JPG')
  }
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } })
  if (!res.ok) {
    throw new Error(`GET ${url} → ${res.status}`)
  }
  return res.json()
}

async function download(url, dest) {
  if (existsSync(dest) && statSync(dest).size > 64) {
    console.log('cached', dest.replace(CACHE + '/', ''))
    return dest
  }
  ensureDir(dirname(dest))
  console.log('download', url)
  const res = await fetch(url, { headers: { 'User-Agent': UA } })
  if (!res.ok || !res.body) {
    throw new Error(`download failed ${res.status} ${url}`)
  }
  const tmp = dest + '.part'
  await pipeline(Readable.fromWeb(res.body), createWriteStream(tmp))
  rmSync(dest, { force: true })
  spawnSync('mv', [tmp, dest], { stdio: 'inherit' })
  return dest
}

function scaleJpg(src, dest, w, h, qv) {
  ensureDir(dirname(dest))
  const r = spawnSync(
    'ffmpeg',
    [
      '-y',
      '-i',
      src,
      '-vf',
      `scale=${w}:${h}:flags=lanczos`,
      '-q:v',
      String(qv),
      dest,
    ],
    { stdio: 'ignore' },
  )
  if (r.status !== 0 || !existsSync(dest)) {
    throw new Error(`ffmpeg scale failed: ${src} → ${w}x${h}`)
  }
}

function pickFile(block, prefer) {
  if (!block || typeof block !== 'object') return null
  if (block[prefer]?.url) return block[prefer]
  for (const fmt of ['jpg', 'png', 'exr']) {
    if (block[fmt]?.url) return block[fmt]
  }
  return null
}

async function main() {
  requireFfmpeg()
  ensureDir(CACHE)
  const pbrOut = join(VENDOR, 'pbr')
  const hdriOut = join(VENDOR, 'hdri')
  rmSync(pbrOut, { recursive: true, force: true })
  rmSync(hdriOut, { recursive: true, force: true })
  for (const q of Object.keys(PBR_SIZES)) ensureDir(join(pbrOut, q))
  for (const q of Object.keys(HDRI_SIZES)) ensureDir(join(hdriOut, q))

  const matManifest = []
  for (const mat of MATERIALS) {
    const files = await fetchJson(`${API}/files/${mat.ph}`)
    const maps = {}
    for (const map of MAPS) {
      const resBlock = files[map.ph]?.['1k']
      const picked = pickFile(resBlock, map.prefer)
      if (!picked?.url) {
        throw new Error(`missing ${mat.ph} ${map.ph} 1k`)
      }
      const ext = picked.url.includes('.png') ? 'png' : 'jpg'
      const cacheName = `${mat.ph}_${map.key}_1k.${ext}`
      const src = await download(picked.url, join(CACHE, cacheName))
      for (const [q, size] of Object.entries(PBR_SIZES)) {
        const dest = join(pbrOut, q, `${mat.id}.${map.key}.jpg`)
        const qv = q === 'high' ? 3 : q === 'medium' ? 4 : 5
        scaleJpg(src, dest, size, size, qv)
      }
      maps[map.key] = `${mat.id}.${map.key}.jpg`
    }
    matManifest.push({
      id: mat.id,
      ph: mat.ph,
      page: `https://polyhaven.com/a/${mat.ph}`,
      maps,
    })
    console.log(`pbr ${mat.id} ← ${mat.ph}`)
  }

  const hdriManifest = []
  for (const sky of HDRIS) {
    const files = await fetchJson(`${API}/files/${sky.ph}`)
    const tm = files.tonemapped
    if (!tm?.url) throw new Error(`missing tonemapped JPG for ${sky.ph}`)
    const src = await download(tm.url, join(CACHE, `${sky.ph}_tonemapped.jpg`))
    for (const [q, [w, h]] of Object.entries(HDRI_SIZES)) {
      const dest = join(hdriOut, q, `${sky.id}.jpg`)
      const qv = q === 'high' ? 3 : q === 'medium' ? 4 : 5
      scaleJpg(src, dest, w, h, qv)
    }
    hdriManifest.push({
      id: sky.id,
      ph: sky.ph,
      page: `https://polyhaven.com/a/${sky.ph}`,
      file: `${sky.id}.jpg`,
    })
    console.log(`hdri ${sky.id} ← ${sky.ph}`)
  }

  writeFileSync(
    join(pbrOut, 'manifest.json'),
    JSON.stringify(
      {
        license: 'CC0-1.0',
        attribution: 'Poly Haven',
        sourceUrl: 'https://polyhaven.com/textures',
        sizes: PBR_SIZES,
        materials: matManifest,
      },
      null,
      2,
    ) + '\n',
  )
  writeFileSync(
    join(hdriOut, 'manifest.json'),
    JSON.stringify(
      {
        license: 'CC0-1.0',
        attribution: 'Poly Haven',
        sourceUrl: 'https://polyhaven.com/hdris',
        sizes: {
          low: { w: 1024, h: 512 },
          medium: { w: 2048, h: 1024 },
          high: { w: 4096, h: 2048 },
        },
        skies: hdriManifest,
      },
      null,
      2,
    ) + '\n',
  )

  const notice = `# Poly Haven CC0 assets (vendored subset)

Sources (CC0 1.0 — https://creativecommons.org/publicdomain/zero/1.0/):

PBR textures:
${matManifest.map((m) => `- ${m.id} ← ${m.page}`).join('\n')}

HDRI (tonemapped JPG, resized for mobile):
${hdriManifest.map((m) => `- ${m.id} ← ${m.page}`).join('\n')}

License: https://polyhaven.com/license
Credit appreciated but not required for the assets themselves.
This vendor tree is a local copy — Sepzok kits must not fetch dl.polyhaven.org at runtime.

Prepared: ${new Date().toISOString()}
`
  writeFileSync(join(VENDOR, 'NOTICE'), notice)
  writeFileSync(
    join(VENDOR, 'README.md'),
    `# Poly Haven CC0 vendor tree

Run \`node scripts/prepare-polyhaven-cc0.mjs\` to refresh \`pbr/\` and \`hdri/\`.

\`_cache/\` is gitignored. Resized JPG + NOTICE are committed for reproducible
cloud-only module builds (\`cc0-pbr\` / \`cc0-hdri\`).
`,
  )

  console.log(
    JSON.stringify({
      ok: true,
      materials: matManifest.length,
      skies: hdriManifest.length,
      vendor: VENDOR,
    }),
  )
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
