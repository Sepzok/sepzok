import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { INDEX_HTML_ENTRY, injectPlayerBootInline } from './player-boot-inline.mjs'

const playerRuntime = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'player-runtime-package.json'), 'utf8'),
)
import { ZIP_DEFLATED, readZipEntries, writeZipEntries } from './apk-zip.mjs'
import { arscLauncherZipPaths, launcherSizeForEntry } from './player-arsc-icons.mjs'
import {
  isStrippedAssetEntry,
  normalizeStripAssetPrefixes,
} from './player-strip-prefixes.mjs'
import {
  PLACEHOLDER_VERSION_CODE,
  containsPackageToken,
  hasPlayerPackagePlaceholder,
  placeholderLengthIn,
  protectedActionsUnchanged,
  replaceIntLe,
  rewritePlayerIdentity,
  rewriteVersionName,
} from './player-package-rewriter.mjs'

export const ARSC_ENTRY = 'resources.arsc'
export const MANIFEST_ENTRY = 'AndroidManifest.xml'
export const BUNDLED_ENTRY = playerRuntime.bundledEntry
export const META_ENTRY = 'assets/player/export-meta.json'

function jsonString(value) {
  return JSON.stringify(String(value ?? ''))
}

export function exportMeta(request, strippedAssetPrefixes = []) {
  return Buffer.from(
    '{' +
      `"id":${jsonString(request.appId)},` +
      `"name":${jsonString(request.name)},` +
      `"packageName":${jsonString(request.packageName)},` +
      `"versionCode":${Number(request.versionCode) || 0},` +
      `"versionName":${jsonString(request.versionName)},` +
      `"strippedAssetPrefixes":${JSON.stringify(strippedAssetPrefixes)}` +
      '}',
    'utf8',
  )
}

export function normalizeEntryName(raw) {
  const nameOnZip = String(raw || '').trim()
  if (!nameOnZip || nameOnZip.endsWith('/')) return null
  if (nameOnZip.startsWith('META-INF/')) return null
  if (nameOnZip === BUNDLED_ENTRY || nameOnZip === META_ENTRY) return null
  return nameOnZip
}

export function rewritePlayerZipEntry(nameOnZip, raw, request, launcherPaths, replaceLauncher) {
  if (nameOnZip === INDEX_HTML_ENTRY) {
    return injectPlayerBootInline(raw, request.packageJson)
  }
  const launcherSize = launcherSizeForEntry(nameOnZip, raw, launcherPaths)
  if (launcherSize != null) {
    return Buffer.from(replaceLauncher(nameOnZip, raw, launcherSize))
  }
  if (nameOnZip.endsWith('.dex')) return Buffer.from(raw)
  if (nameOnZip !== MANIFEST_ENTRY && nameOnZip !== ARSC_ENTRY) return Buffer.from(raw)
  if (nameOnZip === MANIFEST_ENTRY && !hasPlayerPackagePlaceholder(raw)) {
    throw new Error('安装包模板包名对不上，请先更新应用')
  }
  const hadPackagePlaceholder = hasPlayerPackagePlaceholder(raw)
  let next = rewritePlayerIdentity(raw, request.packageName, request.name, true)
  next = rewriteVersionName(next, request.versionName)
  if (nameOnZip === MANIFEST_ENTRY) {
    next = replaceIntLe(next, PLACEHOLDER_VERSION_CODE, request.versionCode)
  }
  if (hadPackagePlaceholder) {
    if (hasPlayerPackagePlaceholder(next)) {
      throw new Error('安装包模板包名无法改写')
    }
    if (!containsPackageToken(next, request.packageName)) {
      throw new Error('安装包模板包名无法改写')
    }
  }
  return next
}

export function detectPlaceholderLength(templateBuffer) {
  const entries = readZipEntries(templateBuffer)
  for (const entry of entries) {
    const nameOnZip = normalizeEntryName(entry.name)
    if (nameOnZip !== MANIFEST_ENTRY && nameOnZip !== ARSC_ENTRY) continue
    const len = placeholderLengthIn(entry.data)
    if (len != null) return len
  }
  throw new Error('安装包模板包名对不上，请先更新应用')
}

export function rewritePlayerTemplateZip(templateBuffer, request, replaceLauncher) {
  const bundled = Buffer.from(request.packageJson, 'utf8')
  const strip = normalizeStripAssetPrefixes(request.stripAssetPrefixes)
  const meta = exportMeta(request, strip)
  const entries = readZipEntries(templateBuffer)
  const seen = new Set()
  let arsc = null
  let hasNamedLauncher = false
  for (const entry of entries) {
    const nameOnZip = normalizeEntryName(entry.name)
    if (!nameOnZip || seen.has(nameOnZip)) continue
    if (isStrippedAssetEntry(nameOnZip, strip)) continue
    seen.add(nameOnZip)
    if (nameOnZip === ARSC_ENTRY) arsc = entry.data
    else if (launcherSizeForEntry(nameOnZip, entry.data, new Set()) != null) {
      hasNamedLauncher = true
    }
  }
  const launcherPaths = arscLauncherZipPaths(arsc)
  if (launcherPaths.size === 0 && !hasNamedLauncher) {
    throw new Error('安装包模板没有启动图标，请先检查应用更新')
  }
  seen.clear()
  const outEntries = []
  let replaced = 0
  for (const entry of entries) {
    const nameOnZip = normalizeEntryName(entry.name)
    if (!nameOnZip || seen.has(nameOnZip)) continue
    if (isStrippedAssetEntry(nameOnZip, strip)) continue
    seen.add(nameOnZip)
    const rewritten = rewritePlayerZipEntry(
      nameOnZip,
      entry.data,
      request,
      launcherPaths,
      replaceLauncher,
    )
    if (!protectedActionsUnchanged(entry.data, rewritten)) {
      throw new Error('打包改写了闹钟标识，已中止')
    }
    if (launcherSizeForEntry(nameOnZip, entry.data, launcherPaths) != null) {
      replaced += 1
    }
    outEntries.push({
      name: nameOnZip,
      method: entry.method,
      data: rewritten,
    })
  }
  outEntries.push({ name: BUNDLED_ENTRY, method: ZIP_DEFLATED, data: bundled })
  outEntries.push({ name: META_ENTRY, method: ZIP_DEFLATED, data: meta })
  if (replaced === 0) {
    throw new Error('应用图标无法写入安装包')
  }
  return {
    zip: writeZipEntries(outEntries),
    replacedIcons: replaced,
  }
}
