#!/usr/bin/env node
/**
 * Verify staging preview HTML videoRel / videoSrc files exist on disk.
 * Scans tnd/staging entry folders (preview/index.html).
 * Broken refs → fail. Entries without video are OK.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..')
const DEFAULT_STAGING = join(REPO, 'tnd/staging')

/**
 * @param {string} html
 * @returns {string[]}
 */
export function extractPreviewVideoRefs(html) {
  const src = String(html || '')
  /** @type {Set<string>} */
  const out = new Set()
  const re =
    /"(?:videoRel|videoSrc)"\s*:\s*"([^"]+\.(?:webm|mp4|mov))"/gi
  let m
  while ((m = re.exec(src))) {
    const rel = String(m[1] || '').trim()
    if (rel) out.add(rel)
  }
  return [...out]
}

/**
 * videoSrc is usually relative to preview/; videoRel to entry root.
 * @param {string} previewDir
 * @param {string} entryDir
 * @param {string} ref
 * @returns {string | null} existing path, or preferred missing path for error
 */
export function resolvePreviewVideoPath(previewDir, entryDir, ref) {
  const raw = String(ref || '').trim()
  if (!raw) return null
  if (
    raw.startsWith('http://') ||
    raw.startsWith('https://') ||
    raw.startsWith('data:')
  ) {
    return null
  }
  const candidates = [
    resolve(previewDir, raw),
    resolve(entryDir, raw),
  ]
  for (const abs of candidates) {
    if (existsSync(abs)) return abs
  }
  return candidates[0]
}

/**
 * @param {string} [stagingRoot]
 * @returns {{ ok: true, checked: number } | { ok: false, findings: Array<{ entry: string, ref: string, path: string }> }}
 */
export function checkFlowdocPreview(stagingRoot = DEFAULT_STAGING) {
  /** @type {Array<{ entry: string, ref: string, path: string }>} */
  const findings = []
  let checked = 0
  if (!existsSync(stagingRoot)) {
    return { ok: true, checked: 0 }
  }
  for (const name of readdirSync(stagingRoot)) {
    if (name.startsWith('.')) continue
    const entryDir = join(stagingRoot, name)
    let st
    try {
      st = statSync(entryDir)
    } catch {
      continue
    }
    if (!st.isDirectory()) continue
    const previewHtml = join(entryDir, 'preview', 'index.html')
    if (!existsSync(previewHtml)) continue
    const html = readFileSync(previewHtml, 'utf8')
    const refs = extractPreviewVideoRefs(html)
    const previewDir = dirname(previewHtml)
    for (const ref of refs) {
      checked += 1
      const abs = resolvePreviewVideoPath(previewDir, entryDir, ref)
      if (!abs) continue
      if (!existsSync(abs)) {
        findings.push({ entry: name, ref, path: abs })
      }
    }
  }
  if (findings.length) return { ok: false, findings }
  return { ok: true, checked }
}

function main() {
  const result = checkFlowdocPreview()
  if (!result.ok) {
    for (const f of result.findings) {
      process.stderr.write(
        `missing video  entry=${f.entry}  ref=${f.ref}  path=${f.path}\n`,
      )
    }
    process.stderr.write(
      `check:flowdoc-preview FAIL  missing=${result.findings.length}\n`,
    )
    process.exit(1)
  }
  process.stdout.write(
    `check:flowdoc-preview ok  checked=${result.checked}\n`,
  )
}

const entry = process.argv[1]
if (entry && import.meta.url === pathToFileURL(entry).href) {
  main()
}
