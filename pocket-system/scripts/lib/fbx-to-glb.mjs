/**
 * FBX → glb via Facebook FBX2glTF (npx fbx2gltf, not a repo dependency).
 * Cloud functions do not run this — native binary is host-local.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { platform } from 'node:os'

export const ART_MEDIA_GLB_MAX_BYTES = 32 * 1024 * 1024
export const ROCKETBOX_REPO = 'https://github.com/microsoft/Microsoft-Rocketbox'
export const ROCKETBOX_RAW =
  'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master'

/** @param {string} name */
export function rocketboxAvatarSlug(name) {
  const s = String(name || '')
    .trim()
    .replace(/\.fbx$/i, '')
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(s)) {
    throw new Error('Rocketbox 角色名仅允许字母数字下划线，例如 Male_Adult_01')
  }
  return s
}

/** @param {string} slug */
export function rocketboxAvatarFolder(slug) {
  const id = rocketboxAvatarSlug(slug)
  if (id.startsWith('Male_Adult_') || id.startsWith('Female_Adult_') || id.startsWith('Female_Party_')) {
    return `Assets/Avatars/Adults/${id}`
  }
  if (id.startsWith('Male_Child_') || id.startsWith('Female_Child_')) {
    return `Assets/Avatars/Children/${id}`
  }
  return `Assets/Avatars/Professions/${id}`
}

/** @param {string} slug */
export function rocketboxFbxUrl(slug) {
  const id = rocketboxAvatarSlug(slug)
  return `${ROCKETBOX_RAW}/${rocketboxAvatarFolder(id)}/Export/${id}.fbx`
}

/** @param {string} destGlb */
export function assertGlbFitsArtMedia(destGlb) {
  const bytes = statSync(destGlb).size
  if (bytes > ART_MEDIA_GLB_MAX_BYTES) {
    throw new Error(
      `glb ${bytes} 字节超过美术库 ${ART_MEDIA_GLB_MAX_BYTES} 上限，请去掉贴图或压缩后再传`,
    )
  }
  return bytes
}

function fbx2gltfBinName() {
  const p = platform()
  if (p === 'darwin') return join('bin', 'Darwin', 'FBX2glTF')
  if (p === 'linux') return join('bin', 'Linux', 'FBX2glTF')
  if (p === 'win32') return join('bin', 'Windows_NT', 'FBX2glTF.exe')
  throw new Error(`FBX2glTF 不支持平台 ${p}`)
}

/**
 * @param {string} root repo root
 */
export function resolveFbx2gltfBinary(root) {
  const fromEnv = process.env.FBX2GLTF?.trim()
  if (fromEnv && existsSync(fromEnv)) return fromEnv
  const vendored = join(root, 'node_modules', 'fbx2gltf', fbx2gltfBinName())
  if (existsSync(vendored)) return vendored
  return null
}

/**
 * @param {string} root
 */
export function ensureFbx2gltfBinary(root) {
  const existing = resolveFbx2gltfBinary(root)
  if (existing) return existing
  const cache = join(root, 'third_party', 'fbx2gltf', '_npm')
  mkdirSync(cache, { recursive: true })
  const cached = join(cache, 'node_modules', 'fbx2gltf', fbx2gltfBinName())
  if (!existsSync(cached)) {
    const r = spawnSync(
      'npm',
      ['install', '--omit=dev', '--no-save', '--prefix', cache, 'fbx2gltf@0.9.7-p1'],
      { stdio: 'inherit', cwd: root },
    )
    if (r.status !== 0) {
      throw new Error('安装 fbx2gltf 失败（需要本机 npm）')
    }
  }
  if (!existsSync(cached)) {
    throw new Error(`未找到 FBX2glTF 二进制：${cached}`)
  }
  return cached
}

/**
 * @param {{ bin: string, srcFbx: string, destGlb: string, extraArgs?: string[] }} opts
 */
export function convertFbxToGlb(opts) {
  const dest = opts.destGlb
  if (!dest.toLowerCase().endsWith('.glb')) {
    throw new Error('输出路径必须以 .glb 结尾')
  }
  if (!existsSync(opts.srcFbx)) {
    throw new Error(`找不到 FBX：${opts.srcFbx}`)
  }
  mkdirSync(dirname(dest), { recursive: true })
  const args = [
    '--binary',
    '--input',
    opts.srcFbx,
    '--output',
    dest.replace(/\.glb$/i, ''),
    ...(opts.extraArgs || []),
  ]
  const r = spawnSync(opts.bin, args, { stdio: 'inherit' })
  if (r.status !== 0) {
    throw new Error(`FBX2glTF 失败（exit ${r.status}）`)
  }
  if (!existsSync(dest)) {
    throw new Error(`FBX2glTF 未写出 ${dest}`)
  }
  return dest
}

export function repoRootFromHere() {
  return join(dirname(fileURLToPath(import.meta.url)), '..', '..')
}

/** Male_Adult_01 glb placeholder image names → official TGA. */
export const ROCKETBOX_MALE_ADULT_01_IMAGES = {
  'Map #1': { file: 'm002_body_color.tga', kind: 'color' },
  'Map #3': { file: 'm002_body_normal.tga', kind: 'normal' },
  'Map #5': { file: 'm002_head_color.tga', kind: 'color' },
  'Map #7': { file: 'm002_head_normal.tga', kind: 'normal' },
  'Map #9': { file: 'm002_opacity_color.tga', kind: 'color' },
}

/** @param {string} slug */
export function rocketboxGlbImageMap(slug) {
  const id = rocketboxAvatarSlug(slug)
  if (id === 'Male_Adult_01') return ROCKETBOX_MALE_ADULT_01_IMAGES
  return null
}

/** @param {string} slug @param {string} file */
export function rocketboxTextureUrl(slug, file) {
  const id = rocketboxAvatarSlug(slug)
  return `${ROCKETBOX_RAW}/${rocketboxAvatarFolder(id)}/Textures/${file}`
}

/**
 * @param {string} src
 * @param {string} dest
 * @param {{ maxEdge?: number, format?: 'jpeg' | 'png' }} [opts]
 */
export function compressImageWithSips(src, dest, opts = {}) {
  const maxEdge = Number(opts.maxEdge) || 1024
  const format = opts.format === 'png' ? 'png' : 'jpeg'
  mkdirSync(dirname(dest), { recursive: true })
  const r = spawnSync(
    'sips',
    ['-s', 'format', format, '-Z', String(maxEdge), src, '--out', dest],
    { encoding: 'utf8' },
  )
  if (r.status !== 0 || !existsSync(dest)) {
    throw new Error(
      `sips 压缩失败：${src} → ${dest}${r.stderr ? `\n${r.stderr}` : ''}`,
    )
  }
  return dest
}

/**
 * Replace named glb images (data URI) and rewrite the JSON chunk.
 * @param {string} srcGlb
 * @param {string} destGlb
 * @param {Record<string, { mime: string, bytes: Buffer }>} imagesByName
 */
export function replaceGlbNamedImages(srcGlb, destGlb, imagesByName) {
  const buf = readFileSync(srcGlb)
  if (buf.toString('utf8', 0, 4) !== 'glTF') {
    throw new Error(`不是 glb：${srcGlb}`)
  }
  const jsonLen = buf.readUInt32LE(12)
  const jsonText = buf
    .subarray(20, 20 + jsonLen)
    .toString('utf8')
    .replace(/\0+$/, '')
  const doc = JSON.parse(jsonText)
  let replaced = 0
  for (const img of doc.images || []) {
    const spec = imagesByName[img.name]
    if (!spec) continue
    img.uri = `data:${spec.mime};base64,${spec.bytes.toString('base64')}`
    delete img.bufferView
    delete img.mimeType
    replaced += 1
  }
  if (replaced === 0) {
    throw new Error('glb 中没有匹配的 image name，无法嵌入贴图')
  }
  const jsonOut = Buffer.from(JSON.stringify(doc), 'utf8')
  const jsonPad = (4 - (jsonOut.length % 4)) % 4
  const jsonChunk = Buffer.alloc(8 + jsonOut.length + jsonPad)
  jsonChunk.writeUInt32LE(jsonOut.length + jsonPad, 0)
  jsonChunk.write('JSON', 4, 4, 'utf8')
  jsonOut.copy(jsonChunk, 8)
  jsonChunk.fill(0x20, 8 + jsonOut.length)

  const binStart = 20 + jsonLen
  let binChunk = Buffer.alloc(0)
  if (binStart + 8 <= buf.length) {
    const binLen = buf.readUInt32LE(binStart)
    binChunk = buf.subarray(binStart, binStart + 8 + binLen)
  }
  const total = 12 + jsonChunk.length + binChunk.length
  const out = Buffer.alloc(total)
  out.write('glTF', 0, 4, 'utf8')
  out.writeUInt32LE(2, 4)
  out.writeUInt32LE(total, 8)
  jsonChunk.copy(out, 12)
  binChunk.copy(out, 12 + jsonChunk.length)
  mkdirSync(dirname(destGlb), { recursive: true })
  writeFileSync(destGlb, out)
  return { bytes: total, replaced }
}
