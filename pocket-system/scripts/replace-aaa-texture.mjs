#!/usr/bin/env node
/**
 * Replace one vendored world-pack material after visual QA.
 * Usage: node scripts/replace-aaa-texture.mjs <packId> <matId> <newPolyHavenId>
 */
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
  statSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'
import { PBR_SIZES, HDRI_SIZES } from './lib/aaa-texture-packs.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const VENDOR = join(ROOT, 'third_party/polyhaven-cc0-world')
const CACHE = join(VENDOR, '_cache')
const UA = 'PocketSystem/1.0 (asset-kit vendor; https://github.com/)'
const API = 'https://api.polyhaven.com'
const MAPS = [
  { key: 'albedo', ph: 'Diffuse', prefer: 'jpg' },
  { key: 'normal', ph: 'nor_gl', prefer: 'jpg' },
  { key: 'rough', ph: 'Rough', prefer: 'jpg' },
]

const [packId, matId, newPh] = process.argv.slice(2)
if (!packId || !matId || !newPh) {
  console.error('usage: node scripts/replace-aaa-texture.mjs <packId|hdri> <matOrSkyId> <newPolyHavenId>')
  process.exit(1)
}

function pickFile(block, prefer) {
  if (!block || typeof block !== 'object') return null
  if (block[prefer]?.url) return block[prefer]
  for (const fmt of ['jpg', 'png', 'exr']) {
    if (block[fmt]?.url) return block[fmt]
  }
  return null
}

async function download(url, dest) {
  if (existsSync(dest) && statSync(dest).size > 64) return dest
  mkdirSync(dirname(dest), { recursive: true })
  const res = await fetch(url, { headers: { 'User-Agent': UA } })
  if (!res.ok || !res.body) throw new Error(`download failed ${res.status} ${url}`)
  const tmp = dest + '.part'
  await pipeline(Readable.fromWeb(res.body), createWriteStream(tmp))
  rmSync(dest, { force: true })
  spawnSync('mv', [tmp, dest], { stdio: 'inherit' })
  return dest
}

function scaleJpg(src, dest, w, h, qv) {
  mkdirSync(dirname(dest), { recursive: true })
  rmSync(dest, { force: true })
  const r = spawnSync(
    'ffmpeg',
    ['-y', '-i', src, '-vf', `scale=${w}:${h}:flags=lanczos`, '-q:v', String(qv), dest],
    { stdio: 'ignore' },
  )
  if (r.status !== 0 || !existsSync(dest)) throw new Error(`ffmpeg scale failed ${dest}`)
}

if (packId === 'hdri') {
  const manPath = join(VENDOR, 'hdri', 'manifest.json')
  const manifest = JSON.parse(readFileSync(manPath, 'utf8'))
  const sky = manifest.skies.find((s) => s.id === matId)
  if (!sky) throw new Error(`no sky ${matId}`)
  const files = await (await fetch(`${API}/files/${newPh}`, { headers: { 'User-Agent': UA } })).json()
  if (!files.tonemapped?.url) throw new Error(`missing tonemapped ${newPh}`)
  const src = await download(files.tonemapped.url, join(CACHE, `${newPh}_tonemapped.jpg`))
  for (const [q, [w, h]] of Object.entries(HDRI_SIZES)) {
    const dest = join(VENDOR, 'hdri', q, `${matId}.jpg`)
    const qv = q === 'high' ? 3 : q === 'medium' ? 4 : 5
    scaleJpg(src, dest, w, h, qv)
  }
  sky.ph = newPh
  sky.wanted = sky.wanted || sky.ph
  sky.substituted = true
  sky.replacedAfterQa = true
  sky.page = `https://polyhaven.com/a/${newPh}`
  writeFileSync(manPath, JSON.stringify(manifest, null, 2) + '\n')
  console.log(JSON.stringify({ ok: true, packId: 'hdri', id: matId, ph: newPh }))
  process.exit(0)
}

const manPath = join(VENDOR, 'pbr', packId, 'manifest.json')
const manifest = JSON.parse(readFileSync(manPath, 'utf8'))
const mat = manifest.materials.find((m) => m.id === matId)
if (!mat) throw new Error(`no material ${matId} in ${packId}`)

const files = await (await fetch(`${API}/files/${newPh}`, { headers: { 'User-Agent': UA } })).json()
for (const map of MAPS) {
  const picked = pickFile(files[map.ph]?.['1k'], map.prefer)
  if (!picked?.url) throw new Error(`missing ${newPh} ${map.ph} 1k`)
  const ext = picked.url.includes('.png') ? 'png' : 'jpg'
  const src = await download(picked.url, join(CACHE, `${newPh}_${map.key}_1k.${ext}`))
  for (const [q, size] of Object.entries(PBR_SIZES)) {
    const dest = join(VENDOR, 'pbr', packId, q, `${matId}.${map.key}.jpg`)
    const qv = q === 'high' ? 3 : q === 'medium' ? 4 : 5
    scaleJpg(src, dest, size, size, qv)
  }
}

mat.ph = newPh
mat.wanted = mat.wanted || mat.ph
mat.substituted = true
mat.replacedAfterQa = true
mat.page = `https://polyhaven.com/a/${newPh}`
writeFileSync(manPath, JSON.stringify(manifest, null, 2) + '\n')
console.log(JSON.stringify({ ok: true, packId, matId, ph: newPh }))
