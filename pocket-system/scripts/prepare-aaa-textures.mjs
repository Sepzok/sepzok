#!/usr/bin/env node
/**
 * Fetch curated Poly Haven CC0 PBR + HDRI into third_party/polyhaven-cc0-world/.
 * Does NOT touch third_party/polyhaven-cc0 (other session / core kits).
 *
 * Usage: node scripts/prepare-aaa-textures.mjs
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
import {
  PBR_PACKS,
  HDRI_PACK,
  PBR_SIZES,
  HDRI_SIZES,
  assertUniqueIds,
} from './lib/aaa-texture-packs.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const VENDOR_REL = 'third_party/polyhaven-cc0-world'
const VENDOR = join(ROOT, VENDOR_REL)
const CACHE = join(VENDOR, '_cache')
const UA = 'PocketSystem/1.0 (asset-kit vendor; https://github.com/)'
const API = 'https://api.polyhaven.com'
const MAPS = [
  { key: 'albedo', ph: 'Diffuse', prefer: 'jpg' },
  { key: 'normal', ph: 'nor_gl', prefer: 'jpg' },
  { key: 'rough', ph: 'Rough', prefer: 'jpg' },
]

assertUniqueIds()

function ensureDir(p) {
  mkdirSync(p, { recursive: true })
}

function requireFfmpeg() {
  const r = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' })
  if (r.status !== 0) throw new Error('ffmpeg required to resize Poly Haven JPG')
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } })
  if (!res.ok) throw new Error(`GET ${url} → ${res.status}`)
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
  if (!res.ok || !res.body) throw new Error(`download failed ${res.status} ${url}`)
  const tmp = dest + '.part'
  await pipeline(Readable.fromWeb(res.body), createWriteStream(tmp))
  rmSync(dest, { force: true })
  spawnSync('mv', [tmp, dest], { stdio: 'inherit' })
  return dest
}

function scaleJpg(src, dest, w, h, qv) {
  ensureDir(dirname(dest))
  if (existsSync(dest) && statSync(dest).size > 64) return
  const r = spawnSync(
    'ffmpeg',
    ['-y', '-i', src, '-vf', `scale=${w}:${h}:flags=lanczos`, '-q:v', String(qv), dest],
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

function hasPbr1k(files) {
  return MAPS.every((map) => pickFile(files[map.ph]?.['1k'], map.prefer))
}

async function resolvePh(candidates, kind) {
  const errors = []
  for (const ph of candidates) {
    try {
      const files = await fetchJson(`${API}/files/${ph}`)
      if (kind === 'pbr' && !hasPbr1k(files)) {
        errors.push(`${ph}: missing 1k maps`)
        continue
      }
      if (kind === 'hdri' && !files.tonemapped?.url) {
        errors.push(`${ph}: missing tonemapped`)
        continue
      }
      return { ph, files }
    } catch (e) {
      errors.push(`${ph}: ${e.message}`)
    }
  }
  throw new Error(`no usable ${kind} in ${candidates.join(', ')} (${errors.join('; ')})`)
}

async function vendorPbr(packId, pack) {
  const pbrOut = join(VENDOR, 'pbr', packId)
  for (const q of Object.keys(PBR_SIZES)) ensureDir(join(pbrOut, q))
  const materials = []
  for (const mat of pack.mats) {
    const { ph, files } = await resolvePh([mat.ph, ...(mat.alts || [])], 'pbr')
    const maps = {}
    for (const map of MAPS) {
      const picked = pickFile(files[map.ph]['1k'], map.prefer)
      const ext = picked.url.includes('.png') ? 'png' : 'jpg'
      const src = await download(picked.url, join(CACHE, `${ph}_${map.key}_1k.${ext}`))
      for (const [q, size] of Object.entries(PBR_SIZES)) {
        const dest = join(pbrOut, q, `${mat.id}.${map.key}.jpg`)
        const qv = q === 'high' ? 3 : q === 'medium' ? 4 : 5
        scaleJpg(src, dest, size, size, qv)
      }
      maps[map.key] = `${mat.id}.${map.key}.jpg`
    }
    materials.push({
      id: mat.id,
      ph,
      wanted: mat.ph,
      substituted: ph !== mat.ph,
      page: `https://polyhaven.com/a/${ph}`,
      maps,
    })
    console.log(`pbr ${packId}/${mat.id} ← ${ph}${ph !== mat.ph ? ` (wanted ${mat.ph})` : ''}`)
  }
  writeFileSync(
    join(pbrOut, 'manifest.json'),
    JSON.stringify(
      {
        license: 'CC0-1.0',
        attribution: 'Poly Haven',
        sourceUrl: 'https://polyhaven.com/textures',
        packId,
        title: pack.title,
        genres: pack.genres,
        kitId: pack.kitId,
        global: pack.global,
        sizes: PBR_SIZES,
        materials,
      },
      null,
      2,
    ) + '\n',
  )
  return materials
}

async function vendorHdri() {
  const hdriOut = join(VENDOR, 'hdri')
  for (const q of Object.keys(HDRI_SIZES)) ensureDir(join(hdriOut, q))
  const skies = []
  for (const sky of HDRI_PACK.skies) {
    const { ph, files } = await resolvePh([sky.ph, ...(sky.alts || [])], 'hdri')
    const src = await download(files.tonemapped.url, join(CACHE, `${ph}_tonemapped.jpg`))
    for (const [q, [w, h]] of Object.entries(HDRI_SIZES)) {
      const dest = join(hdriOut, q, `${sky.id}.jpg`)
      const qv = q === 'high' ? 3 : q === 'medium' ? 4 : 5
      scaleJpg(src, dest, w, h, qv)
    }
    skies.push({
      id: sky.id,
      ph,
      wanted: sky.ph,
      substituted: ph !== sky.ph,
      genre: sky.genre,
      page: `https://polyhaven.com/a/${ph}`,
      file: `${sky.id}.jpg`,
    })
    console.log(`hdri ${sky.id} ← ${ph}${ph !== sky.ph ? ` (wanted ${sky.ph})` : ''}`)
  }
  writeFileSync(
    join(hdriOut, 'manifest.json'),
    JSON.stringify(
      {
        license: 'CC0-1.0',
        attribution: 'Poly Haven',
        sourceUrl: 'https://polyhaven.com/hdris',
        kitId: HDRI_PACK.kitId,
        global: HDRI_PACK.global,
        sizes: {
          low: { w: 1024, h: 512 },
          medium: { w: 2048, h: 1024 },
          high: { w: 4096, h: 2048 },
        },
        skies,
      },
      null,
      2,
    ) + '\n',
  )
  return skies
}

async function main() {
  requireFfmpeg()
  ensureDir(CACHE)
  const report = { packs: {}, skies: 0 }
  for (const [packId, pack] of Object.entries(PBR_PACKS)) {
    report.packs[packId] = (await vendorPbr(packId, pack)).length
  }
  const skies = await vendorHdri()
  report.skies = skies.length

  const notice = `# Poly Haven CC0 world packs (vendored)

Sources (CC0 1.0 — https://creativecommons.org/publicdomain/zero/1.0/):

Genre PBR packs (extra to core cc0-pbr):
${Object.entries(PBR_PACKS)
  .map(([id, p]) => `- ${id}: ${p.title} (${p.mats.map((m) => m.id).join(', ')})`)
  .join('\n')}

HDRI world (extra to core cc0-hdri):
${HDRI_PACK.skies.map((s) => `- ${s.id} (${s.genre})`).join('\n')}

License: https://polyhaven.com/license
This vendor tree is a local copy — Sepzok kits must not fetch dl.polyhaven.org at runtime.

Prepared: ${new Date().toISOString()}
`
  writeFileSync(join(VENDOR, 'NOTICE'), notice)
  writeFileSync(
    join(VENDOR, 'README.md'),
    `# Poly Haven CC0 world packs

Run \`node scripts/prepare-aaa-textures.mjs\` to refresh genre PBR + world HDRI.

Independent of \`third_party/polyhaven-cc0\` (core 17 mats / 7 skies).
\`_cache/\` is gitignored.
`,
  )
  writeFileSync(join(VENDOR, 'index.json'), JSON.stringify({ ok: true, ...report, vendor: VENDOR_REL }, null, 2) + '\n')
  console.log(JSON.stringify({ ok: true, ...report, vendor: VENDOR_REL }))
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
