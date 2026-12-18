#!/usr/bin/env node
/**
 * Convert FBX → glb for the Ops art-media channel (≤32 MiB).
 *
 *   node scripts/convert-fbx-to-glb.mjs path/to.fbx [out.glb]
 *   node scripts/convert-fbx-to-glb.mjs --rocketbox Male_Adult_01
 *
 * Uses Facebook FBX2glTF via npm package fbx2gltf (cached under third_party/).
 * Rocketbox official TGAs are compressed with sips and patched into the glb.
 * Does not run inside CloudBase SCF.
 */
import { createWriteStream, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join, basename, resolve } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'
import {
  ART_MEDIA_GLB_MAX_BYTES,
  assertGlbFitsArtMedia,
  compressImageWithSips,
  convertFbxToGlb,
  ensureFbx2gltfBinary,
  replaceGlbNamedImages,
  repoRootFromHere,
  rocketboxAvatarSlug,
  rocketboxFbxUrl,
  rocketboxGlbImageMap,
  rocketboxTextureUrl,
} from './lib/fbx-to-glb.mjs'

const ROOT = repoRootFromHere()

function usage() {
  console.error(`用法：
  node scripts/convert-fbx-to-glb.mjs <in.fbx> [out.glb]
  node scripts/convert-fbx-to-glb.mjs --rocketbox Male_Adult_01
`)
  process.exit(2)
}

async function download(url, dest) {
  mkdirSync(dirname(dest), { recursive: true })
  const res = await fetch(url, { headers: { 'User-Agent': 'pocket-art-media-fbx' } })
  if (!res.ok || !res.body) {
    throw new Error(`下载失败 HTTP ${res.status}：${url}`)
  }
  await pipeline(Readable.fromWeb(res.body), createWriteStream(dest))
}

/**
 * @param {string} slug
 * @param {string} meshGlb
 * @param {string} destGlb
 */
async function embedRocketboxTextures(slug, meshGlb, destGlb) {
  const map = rocketboxGlbImageMap(slug)
  if (!map) {
    console.warn(`无 ${slug} 贴图对照，保持网格 glb`)
    return meshGlb
  }
  const cache = join(ROOT, 'third_party', 'rocketbox', '_cache', slug, 'Textures')
  /** @type {Record<string, { mime: string, bytes: Buffer }>} */
  const images = {}
  for (const [name, spec] of Object.entries(map)) {
    const tga = join(cache, spec.file)
    if (!existsSync(tga)) {
      const url = rocketboxTextureUrl(slug, spec.file)
      console.log(`下载 ${url}`)
      await download(url, tga)
    }
    const isNormal = spec.kind === 'normal'
    const ext = isNormal ? 'png' : 'jpg'
    const compressed = join(cache, `${spec.file.replace(/\.tga$/i, '')}.${ext}`)
    if (!existsSync(compressed)) {
      compressImageWithSips(tga, compressed, {
        maxEdge: isNormal ? 512 : 1024,
        format: isNormal ? 'png' : 'jpeg',
      })
    }
    images[name] = {
      mime: isNormal ? 'image/png' : 'image/jpeg',
      bytes: readFileSync(compressed),
    }
  }
  const { bytes, replaced } = replaceGlbNamedImages(meshGlb, destGlb, images)
  console.log(`嵌入 ${replaced} 张压缩贴图 → ${bytes} 字节`)
  return destGlb
}

async function main(argv) {
  const rocketIdx = argv.indexOf('--rocketbox')
  let src
  let dest
  let slug = ''
  if (rocketIdx >= 0) {
    slug = rocketboxAvatarSlug(argv[rocketIdx + 1] || '')
    const cache = join(ROOT, 'third_party', 'rocketbox', '_cache', `${slug}.fbx`)
    if (!existsSync(cache)) {
      const url = rocketboxFbxUrl(slug)
      console.log(`下载 ${url}`)
      await download(url, cache)
    }
    src = cache
    dest = resolve(
      argv[rocketIdx + 2] || join(ROOT, 'third_party', 'rocketbox', `${slug}.glb`),
    )
  } else {
    if (!argv[0]) usage()
    src = resolve(argv[0])
    dest = resolve(argv[1] || src.replace(/\.fbx$/i, '.glb'))
  }

  const bin = ensureFbx2gltfBinary(ROOT)
  console.log(`FBX2glTF ${bin}`)
  const meshDest = slug
    ? dest.replace(/\.glb$/i, '.mesh.glb')
    : dest
  convertFbxToGlb({ bin, srcFbx: src, destGlb: meshDest })
  if (slug) {
    await embedRocketboxTextures(slug, meshDest, dest)
  }
  const bytes = assertGlbFitsArtMedia(dest)
  console.log(
    JSON.stringify({
      ok: true,
      src,
      dest,
      bytes,
      maxBytes: ART_MEDIA_GLB_MAX_BYTES,
      artMediaIdHint: basename(dest)
        .replace(/\.glb$/i, '')
        .toLowerCase()
        .replace(/_/g, '-'),
    }),
  )
}

main(process.argv.slice(2)).catch((err) => {
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
})
