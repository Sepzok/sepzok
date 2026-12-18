/**
 * Idempotent pack writes: skip the disk if payload is unchanged.
 * Generated package json used to stamp exportedAt = now() on every build, which
 * dirtied 80+ tracked files on every packages:build / shell:release.
 */
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const SHA256_HEX = /^[a-f0-9]{64}$/i

export function sha256Hex(body) {
  return createHash('sha256').update(body).digest('hex')
}

export function isCatalogSha256(value) {
  return typeof value === 'string' && SHA256_HEX.test(value)
}

/** Catalog row plus sha256 of the pack bytes the client will download. */
export function withCatalogSha256(row, packBody) {
  return { ...row, sha256: sha256Hex(packBody) }
}

/**
 * Fill sha256 from on-disk pack bytes. Skip missing fat packs (gitignored WebGL).
 */
export function stampOfficialCatalogSha256(apps, officialDir) {
  return (apps || []).map((row) => {
    if (!row || typeof row.file !== 'string' || !row.file) return row
    const filePath = path.join(officialDir, row.file)
    if (!fs.existsSync(filePath)) return row
    return withCatalogSha256(row, fs.readFileSync(filePath, 'utf8'))
  })
}

export function writeTextIfChanged(filePath, body) {
  if (fs.existsSync(filePath)) {
    const prev = fs.readFileSync(filePath, 'utf8')
    if (prev === body) return false
  } else {
    fs.mkdirSync(path.dirname(filePath), { recursive: true })
  }
  fs.writeFileSync(filePath, body, 'utf8')
  return true
}

function stripExportedAt(pkg) {
  if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) return pkg
  const { exportedAt: _ignored, ...rest } = pkg
  return rest
}

export function samePackPayload(a, b) {
  return JSON.stringify(stripExportedAt(a)) === JSON.stringify(stripExportedAt(b))
}

/**
 * If an on-disk pack already has the same app payload, keep that object
 * (including exportedAt) so a rebuild does not touch git.
 */
export function withStableExportedAt(pkg, existingRaw) {
  if (!existingRaw) return pkg
  try {
    const prev = JSON.parse(existingRaw)
    if (samePackPayload(pkg, prev)) return prev
  } catch {
    /* rewrite */
  }
  return pkg
}

export function readTextIfExists(filePath) {
  return fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : ''
}

/**
 * Update/insert catalog rows by id. Preserve existing order and extra rows
 * (WebGL fat packs, apps not in build-packages PRESETS). Never delete.
 */
export function mergeOfficialCatalogApps(existing, updates) {
  const byId = new Map()
  const order = []
  for (const row of existing || []) {
    const id = row && typeof row.id === 'string' ? row.id : ''
    if (!id) continue
    if (!byId.has(id)) order.push(id)
    byId.set(id, row)
  }
  for (const row of updates || []) {
    const id = row && typeof row.id === 'string' ? row.id : ''
    if (!id) continue
    const prev = byId.get(id)
    if (!prev) order.push(id)
    const next = { ...row }
    // Packer always emits 1.0.0; keep a previously published store version.
    if (
      prev &&
      typeof prev.version === 'string' &&
      prev.version &&
      next.version === '1.0.0' &&
      prev.version !== '1.0.0'
    ) {
      next.version = prev.version
    }
    // Keep a published checksum when this writer omitted one (homes / extras).
    // Do not keep a stale hash if the update already computed a new one.
    if (prev && isCatalogSha256(prev.sha256) && !isCatalogSha256(next.sha256)) {
      next.sha256 = prev.sha256
    }
    byId.set(id, next)
  }
  return order.map((id) => byId.get(id))
}
