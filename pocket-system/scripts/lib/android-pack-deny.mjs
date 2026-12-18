/**
 * Install-package deny rules for paths that must stay on hosting / runtime download.
 * help/doc_assets always allows illustrated.json. An open channel that lists
 * help-media may also keep screenshots and videos. site/ stays out of the package.
 */

import { execFileSync } from 'node:child_process'
import { readdir, rm, stat, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

/** Relative path under help/doc_assets (posix). `media` also allows screenshots and videos. */
export function isAllowedHelpDocAssetRel(relPosix, options = {}) {
  const norm = String(relPosix || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
  if (norm.includes('..')) return false
  if (/(^|\/)illustrated\.json$/i.test(norm)) return true
  if (!options.media) return false
  if (/(^|\/)site\//.test(norm)) return false
  return (
    /(?:^|\/)screenshots\/[^/]+\.(?:png|jpe?g)$/i.test(norm) ||
    /(?:^|\/)videos\/[^/]+\.(?:webm|mp4)$/i.test(norm)
  )
}

/**
 * @param {string} entryName zip or assets-relative path
 * @returns {string | null} violation reason
 */
export function helpDocAssetViolation(entryName, options = {}) {
  const norm = String(entryName || '').replace(/\\/g, '/')
  const markers = ['assets/help/doc_assets/', 'help/doc_assets/']
  let rest = null
  for (const marker of markers) {
    const idx = norm.indexOf(marker)
    if (idx >= 0) {
      rest = norm.slice(idx + marker.length)
      break
    }
  }
  if (rest == null) return null
  if (!rest || rest.endsWith('/')) return null
  if (isAllowedHelpDocAssetRel(rest, options)) return null
  return `help doc asset not on install allowlist: ${norm}`
}

async function walkFiles(absDir, out) {
  let entries
  try {
    entries = await readdir(absDir, { withFileTypes: true })
  } catch (err) {
    if (err && typeof err === 'object' && 'code' in err && err.code === 'ENOENT') {
      return
    }
    throw err
  }
  for (const entry of entries) {
    const abs = path.join(absDir, entry.name)
    if (entry.isDirectory()) {
      await walkFiles(abs, out)
      continue
    }
    if (entry.isFile()) out.push(abs)
  }
}

/**
 * @param {string} assetsRoot Android assets/ or iOS www/ (contains help/doc_assets)
 * @returns {Promise<string[]>} violation messages
 */
export async function violationsInDir(assetsRoot, options = {}) {
  const docRoot = path.join(assetsRoot, 'help', 'doc_assets')
  try {
    await stat(docRoot)
  } catch (err) {
    if (err && typeof err === 'object' && 'code' in err && err.code === 'ENOENT') {
      return []
    }
    throw err
  }
  const files = []
  await walkFiles(docRoot, files)
  const hits = []
  for (const abs of files) {
    const rel = path.relative(docRoot, abs).split(path.sep).join('/')
    if (isAllowedHelpDocAssetRel(rel, options)) continue
    hits.push(
      helpDocAssetViolation(`help/doc_assets/${rel}`) ||
        `help doc asset not on install allowlist: help/doc_assets/${rel}`,
    )
  }
  return hits
}

async function pruneEmptyDirs(absDir) {
  let entries
  try {
    entries = await readdir(absDir, { withFileTypes: true })
  } catch (err) {
    if (err && typeof err === 'object' && 'code' in err && err.code === 'ENOENT') {
      return true
    }
    throw err
  }
  let empty = true
  for (const entry of entries) {
    const abs = path.join(absDir, entry.name)
    if (entry.isDirectory()) {
      const childEmpty = await pruneEmptyDirs(abs)
      if (childEmpty) {
        await rm(abs, { recursive: true, force: true })
      } else {
        empty = false
      }
    } else {
      empty = false
    }
  }
  return empty
}

/**
 * Delete every file under help/doc_assets that is not illustrated.json; prune empty dirs.
 * @param {string} assetsRoot
 * @returns {Promise<{ removed: number }>}
 */
export async function stripHelpDocAssets(assetsRoot, options = {}) {
  const docRoot = path.join(assetsRoot, 'help', 'doc_assets')
  try {
    await stat(docRoot)
  } catch (err) {
    if (err && typeof err === 'object' && 'code' in err && err.code === 'ENOENT') {
      return { removed: 0 }
    }
    throw err
  }
  const files = []
  await walkFiles(docRoot, files)
  let removed = 0
  for (const abs of files) {
    const rel = path.relative(docRoot, abs).split(path.sep).join('/')
    if (isAllowedHelpDocAssetRel(rel, options)) continue
    await rm(abs, { force: true })
    removed += 1
  }
  await pruneEmptyDirs(docRoot)
  return { removed }
}

/**
 * Strip then return remaining violations (should be empty).
 * @param {string} assetsRoot
 */
export async function stripAndAssertHelpDocAssets(assetsRoot, options = {}) {
  await stripHelpDocAssets(assetsRoot, options)
  return violationsInDir(assetsRoot, options)
}

function listZipNames(apkPath) {
  const out = execFileSync('unzip', ['-Z1', apkPath], {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  })
  return out
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}

/**
 * @param {string} apkPath
 * @param {string} [label]
 * @returns {Promise<string[]>}
 */
export async function violationsInApk(apkPath, label = apkPath, options = {}) {
  const hits = []
  const names = listZipNames(apkPath)
  for (const name of names) {
    const why = helpDocAssetViolation(name, options)
    if (why) hits.push(`${label}: ${why}`)
  }
  for (const name of names) {
    const norm = name.replace(/\\/g, '/')
    if (!/(?:^|\/)assets\/.+\.apk$/i.test(norm)) continue
    const nestedBuf = execFileSync('unzip', ['-p', apkPath, name], {
      maxBuffer: 64 * 1024 * 1024,
    })
    const nestedDir = await mkdtemp(path.join(tmpdir(), 'pack-deny-nested-'))
    const nestedPath = path.join(nestedDir, 'nested.apk')
    try {
      await writeFile(nestedPath, nestedBuf)
      const nestedHits = await violationsInApk(nestedPath, `${label}!${norm}`, options)
      hits.push(...nestedHits)
    } finally {
      await rm(nestedDir, { recursive: true, force: true })
    }
  }
  return hits
}
