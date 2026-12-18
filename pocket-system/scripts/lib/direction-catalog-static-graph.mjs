import { existsSync, readFileSync } from 'node:fs'
import { basename, dirname, join, normalize } from 'node:path'

/** Source / dev markers for the generated direction catalog body. */
export const DIRECTION_CATALOG_BODY_MARKERS = [
  'DIRECTION_TAXONOMY_VERSION',
  'DIRECTION_NODES',
]

/** Minified prod chunks keep inlined node ids from gen-direction-taxonomy.mjs. */
export const DIRECTION_CATALOG_INLINE_ID_RE = /app-d0-应用-\d/
export const DIRECTION_CATALOG_MIN_BYTES = 200_000

const MODULE_SCRIPT_SRC_RE =
  /<script\b[^>]*\btype=["']module["'][^>]*\bsrc=["']([^"']+)["']/i
const LINK_TAG_RE = /<link\b[^>]*>/gi
const MODULE_PRELOAD_REL_RE = /\brel=["']modulepreload["']/i
const HREF_ATTR_RE = /\bhref=["']([^"']+)["']/i
const STATIC_IMPORT_RE =
  /(?:from|import)\s*["'](\.\/[^"']+\.js)["']/g

export function isDirectionCatalogChunkBody(text, bytes = text.length) {
  if (DIRECTION_CATALOG_BODY_MARKERS.every((marker) => text.includes(marker))) {
    return true
  }
  if (bytes < DIRECTION_CATALOG_MIN_BYTES) return false
  return (
    DIRECTION_CATALOG_INLINE_ID_RE.test(text) &&
    text.includes('labelZh') &&
    text.includes('parentId')
  )
}

export function entryModuleAssetPaths(distRoot, indexHtml) {
  const roots = []
  const scriptMatch = MODULE_SCRIPT_SRC_RE.exec(indexHtml)
  if (scriptMatch) {
    const rel = scriptMatch[1].replace(/^\//, '')
    const abs = join(distRoot, rel)
    if (existsSync(abs)) roots.push(abs)
  }
  LINK_TAG_RE.lastIndex = 0
  let match
  while ((match = LINK_TAG_RE.exec(indexHtml))) {
    const tag = match[0]
    if (!MODULE_PRELOAD_REL_RE.test(tag)) continue
    const hrefMatch = HREF_ATTR_RE.exec(tag)
    if (!hrefMatch) continue
    const rel = hrefMatch[1].split('?')[0].replace(/^\//, '')
    const abs = join(distRoot, rel)
    if (existsSync(abs)) roots.push(abs)
  }
  return [...new Set(roots)]
}

export function staticJsImports(absPath) {
  const text = readFileSync(absPath, 'utf8')
  const deps = []
  STATIC_IMPORT_RE.lastIndex = 0
  let m
  while ((m = STATIC_IMPORT_RE.exec(text))) {
    deps.push(normalize(join(dirname(absPath), m[1])))
  }
  return deps
}

/**
 * @returns {{ failures: string[], reachable: string[] }}
 */
export function collectDirectionCatalogStaticGraphFailures(distRoot, indexHtml) {
  const failures = []
  const assetsDir = join(distRoot, 'assets')
  const roots = entryModuleAssetPaths(distRoot, indexHtml)
  if (!roots.length) {
    failures.push('index.html has no resolvable module entry or modulepreload roots')
    return { failures, reachable: [] }
  }
  const seen = new Set()
  const parent = new Map()
  const queue = [...roots]
  for (const r of roots) seen.add(r)

  while (queue.length) {
    const file = queue.shift()
    for (const dep of staticJsImports(file)) {
      if (!dep.startsWith(assetsDir)) continue
      if (!existsSync(dep)) continue
      if (!parent.has(dep)) parent.set(dep, file)
      if (seen.has(dep)) continue
      seen.add(dep)
      queue.push(dep)
    }
  }

  const catalogChunks = [...seen].filter((p) => {
    const text = readFileSync(p, 'utf8')
  const bytes = text.length
    return isDirectionCatalogChunkBody(text, bytes)
  })

  if (catalogChunks.length) {
    for (const cat of catalogChunks) {
      const chain = []
      let node = cat
      while (node) {
        chain.unshift(basename(node))
        node = parent.get(node)
      }
      failures.push(
        `cold-start static import graph must not reach direction catalog chunk ${basename(cat)}; chain: ${chain.join(' -> ')}`,
      )
    }
  }

  return { failures, reachable: [...seen].map((p) => basename(p)) }
}