#!/usr/bin/env node
/**
 * Product-budget guard for SPA chunks.
 * index-*.js must not inline Rapier WASM (base64 magic AGFzbQE).
 * agent-*.js must not inline huge PNG / octet-stream data URLs.
 * public/asset-kits/modules must not ship on-device core kit bodies.
 * Cold-start static import graph (module entry + modulepreload) must not reach the direction catalog chunk.
 * Channels without ondevice.speech must not ship dist/sherpa-onnx/.
 *
 * Missing dist/assets is a skip unless --require (post-vite build).
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  readSpaProductBudgetMeta,
  SHERPA_PUBLIC_DIR,
} from './lib/sherpa-public-assets.mjs'
import {
  collectDirectionCatalogStaticGraphFailures,
  DIRECTION_CATALOG_BODY_MARKERS,
  isDirectionCatalogChunkBody,
} from './lib/direction-catalog-static-graph.mjs'

export { DIRECTION_CATALOG_BODY_MARKERS, isDirectionCatalogChunkBody }

export const WASM_MAGIC_B64 = 'AGFzbQE'
export const MAX_EMBEDDED_DATA_URL_CHARS = 12_000
export const CORE_ONDEVICE_MODULE_IDS = ['textures-core', 'sfx-core', 'character-kit']
/** Node APIs that white-screen Android WebView if they land in any SPA chunk. */
export const NODE_SPA_LEAK_MARKERS = [
  'createRequire',
  'resolve(`seek-bzip`)',
  'resolve("seek-bzip")',
  "resolve('seek-bzip')",
]

/** Preload / size heuristics retained for tests documenting catalog chunk identity. */
export const DIRECTION_TAXONOMY_PRELOAD_CHUNK_RE = /^directionTaxonomy-/
export const DIRECTION_CATALOG_PRELOAD_MIN_BYTES = 200_000

const DATA_URL_RE =
  /data:(?:image\/png|application\/octet-stream);base64,([A-Za-z0-9+/=]+)/g

const LINK_TAG_RE = /<link\b[^>]*>/gi
const MODULE_PRELOAD_REL_RE = /\brel=["']modulepreload["']/i
const HREF_ATTR_RE = /\bhref=["']([^"']+)["']/i

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

export function modulePreloadAssetNames(indexHtml) {
  const names = []
  LINK_TAG_RE.lastIndex = 0
  let match
  while ((match = LINK_TAG_RE.exec(indexHtml))) {
    const tag = match[0]
    if (!MODULE_PRELOAD_REL_RE.test(tag)) continue
    const hrefMatch = HREF_ATTR_RE.exec(tag)
    if (!hrefMatch) continue
    const base = basename(hrefMatch[1].split('?')[0])
    if (base) names.push(base)
  }
  return names
}

export function isDirectionCatalogPreloadChunk(name, bytes, text) {
  if (DIRECTION_TAXONOMY_PRELOAD_CHUNK_RE.test(name)) return true
  if (bytes < DIRECTION_CATALOG_PRELOAD_MIN_BYTES) return false
  return isDirectionCatalogChunkBody(text)
}

export function collectDirectionTaxonomyStaticGraphFailures(distRoot, indexHtml) {
  return collectDirectionCatalogStaticGraphFailures(distRoot, indexHtml).failures
}

export function collectSherpaPublicFailures(distRoot) {
  const sherpaDir = join(distRoot, SHERPA_PUBLIC_DIR)
  if (!existsSync(sherpaDir)) return []
  const meta = readSpaProductBudgetMeta(distRoot)
  if (meta.shipsSherpaPublic === false) {
    return [
      `${SHERPA_PUBLIC_DIR}/ must not ship when ondevice.speech is off (channel ${meta.channelId || 'unknown'})`,
    ]
  }
  return []
}

export function collectSpaProductBudgetFailures(root, opts = {}) {
  const failures = []
  const requireDist = opts.requireDist === true
  const distRoot = opts.distRoot ? resolve(opts.distRoot) : join(root, 'dist')

  for (const id of CORE_ONDEVICE_MODULE_IDS) {
    const pub = join(root, 'public/asset-kits/modules', `${id}.js`)
    if (existsSync(pub)) failures.push(`public APK tree must not ship ${id}.js`)
  }

  const distAssets = join(distRoot, 'assets')
  if (!existsSync(distAssets)) {
    if (requireDist) failures.push('dist/assets missing; run a production build first')
    return { skippedDist: true, failures, distRoot }
  }

  const files = readdirSync(distAssets).filter((name) => name.endsWith('.js'))
  const indexFiles = files.filter((name) => name.startsWith('index-'))
  if (requireDist && indexFiles.length === 0) {
    failures.push('dist/assets has no index-*.js')
  }
  for (const name of files) {
    const text = readFileSync(join(distAssets, name), 'utf8')
    for (const marker of NODE_SPA_LEAK_MARKERS) {
      if (text.includes(marker)) {
        failures.push(`${name} must not ship Node leak ${marker}`)
        break
      }
    }
  }
  for (const name of indexFiles) {
    const text = readFileSync(join(distAssets, name), 'utf8')
    if (text.includes(WASM_MAGIC_B64)) {
      failures.push(`${name} must not embed Rapier WASM (${WASM_MAGIC_B64})`)
    }
  }

  const agentFiles = files.filter((name) => name.startsWith('agent-'))
  for (const name of agentFiles) {
    const text = readFileSync(join(distAssets, name), 'utf8')
    DATA_URL_RE.lastIndex = 0
    let match
    while ((match = DATA_URL_RE.exec(text))) {
      if (match[1].length > MAX_EMBEDDED_DATA_URL_CHARS) {
        failures.push(
          `${name} must not embed huge data URLs (${match[1].length} chars > ${MAX_EMBEDDED_DATA_URL_CHARS})`,
        )
        break
      }
    }
  }

  const indexHtmlPath = join(distRoot, 'index.html')
  if (existsSync(indexHtmlPath)) {
    const indexHtml = readFileSync(indexHtmlPath, 'utf8')
    failures.push(...collectDirectionTaxonomyStaticGraphFailures(distRoot, indexHtml))
  } else if (requireDist) {
    failures.push('dist/index.html missing; run a production build first')
  }

  failures.push(...collectSherpaPublicFailures(distRoot))

  return { skippedDist: false, failures, distRoot }
}

export function assertSpaProductBudget(root, opts = {}) {
  const result = collectSpaProductBudgetFailures(root, opts)
  if (result.failures.length) {
    throw new Error(result.failures.join('\n'))
  }
  return result
}

function isDirectRun() {
  const argv1 = process.argv[1]
  if (!argv1) return false
  try {
    return import.meta.url === pathToFileURL(resolve(argv1)).href
  } catch {
    return false
  }
}

function readDistRootArg(argv) {
  const flag = argv.findIndex((a) => a === '--dist')
  if (flag >= 0 && argv[flag + 1]) return resolve(argv[flag + 1])
  return null
}

if (isDirectRun()) {
  const requireDist = process.argv.includes('--require')
  const distRoot = readDistRootArg(process.argv)
  try {
    const result = assertSpaProductBudget(ROOT, { requireDist, distRoot })
    if (result.skippedDist) {
      console.log('SKIP: dist/assets missing (source / public guards still applied)')
    } else {
      console.log(`ok: SPA dist chunks stay within product budget (${result.distRoot})`)
    }
  } catch (err) {
    console.error(`\ndist-spa-chunks: ${err instanceof Error ? err.message : err}\n`)
    process.exit(1)
  }
}