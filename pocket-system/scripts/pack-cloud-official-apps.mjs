#!/usr/bin/env node
/**
 * Pack non-bundled official templates into vendor/sepzok-samples.
 * Does not write public/packages (those stay APK-slim: homes + builtin demos).
 *
 *   node --import ./scripts/register-ts-resolve.mjs --experimental-strip-types \
 *     scripts/pack-cloud-official-apps.mjs           # non-heavy only
 *   … --heavy                                        # include WebGL (fat, gitignored)
 *   … --only-heavy                                   # WebGL only; does not rewrite tracked catalog.json
 *   … --only=actor2d-studio                          # one (or comma-separated) id; catalog row only
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  mergeOfficialCatalogApps,
  readTextIfExists,
  stampOfficialCatalogSha256,
  withCatalogSha256,
  withStableExportedAt,
  writeTextIfChanged,
} from './lib/stable-pack-write.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const officialDir = path.join(ROOT, 'vendor', 'sepzok-samples')
const heavy = process.argv.includes('--heavy')
const onlyHeavy = process.argv.includes('--only-heavy')
const onlyArg = process.argv.find((a) => a.startsWith('--only='))
const onlyIds = onlyArg
  ? new Set(
      onlyArg
        .slice('--only='.length)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    )
  : null

const { OFFICIAL_TEMPLATES } = await import(
  pathToFileURL(path.join(ROOT, 'src/lib/officialTemplates/catalog.ts')).href
)
const { resolveOfficialTemplateFilesFromDisk } = await import(
  pathToFileURL(
    path.join(ROOT, 'src/lib/officialTemplates/resolveFromDisk.ts'),
  ).href
)

if (onlyIds) {
  const known = new Set(OFFICIAL_TEMPLATES.map((t) => t.id))
  for (const id of onlyIds) {
    if (!known.has(id)) {
      throw new Error(`unknown --only id: ${id}`)
    }
  }
}

function toPackage(meta, resolved) {
  /** @type {Record<string, unknown>} */
  const app = {
    name: resolved.name,
    description: resolved.description,
    files: resolved.files,
    entry: resolved.entry || 'index.html',
    messages: [],
    role: resolved.role || 'app',
    presetId: meta.packageSlug || meta.id,
  }
  if (resolved.requestedCapabilities) {
    app.requestedCapabilities = resolved.requestedCapabilities
  }
  if (resolved.acceptShare) app.acceptShare = resolved.acceptShare
  if (resolved.preferredOrientation) {
    app.preferredOrientation = resolved.preferredOrientation
  }
  if (resolved.themeColor) app.themeColor = resolved.themeColor
  if (resolved.colorScheme) app.colorScheme = resolved.colorScheme
  if (resolved.ports) app.ports = resolved.ports
  if (resolved.packageKey) app.packageKey = resolved.packageKey
  return {
    format: 'sepzok-app',
    version: 1,
    exportedAt: new Date().toISOString(),
    app,
  }
}

fs.mkdirSync(officialDir, { recursive: true })
const catalogPath = path.join(officialDir, 'catalog.json')
const catalog = fs.existsSync(catalogPath)
  ? JSON.parse(fs.readFileSync(catalogPath, 'utf8'))
  : { apps: [] }
if (!Array.isArray(catalog.apps)) catalog.apps = []
const byId = new Map(catalog.apps.map((a) => [a.id, a]))

let packed = 0
for (const meta of OFFICIAL_TEMPLATES) {
  if (meta.source !== 'cloud' || meta.kind !== 'app' || meta.status !== 'ready') {
    continue
  }
  if (onlyIds && !onlyIds.has(meta.id)) continue
  if (meta.heavy && !heavy && !onlyHeavy) continue
  if (!meta.heavy && onlyHeavy) continue

  const resolved = resolveOfficialTemplateFilesFromDisk(meta.id)
  const fileName = `${meta.id}.sepzok.json`
  const outPath = path.join(officialDir, fileName)
  const pkg = withStableExportedAt(toPackage(meta, resolved), readTextIfExists(outPath))
  const body = `${JSON.stringify(pkg, null, 2)}\n`
  if (writeTextIfChanged(outPath, body)) {
    console.log(`packed ${fileName} (${body.length} bytes)`)
  }
  byId.set(
    meta.id,
    withCatalogSha256(
      {
        id: meta.id,
        name: meta.name,
        description: meta.description,
        version: meta.version || '1.0.0',
        file: fileName,
        kind: 'app',
      },
      body,
    ),
  )
  packed += 1
}

if (!onlyHeavy) {
  const updates = onlyIds
    ? [...byId.values()].filter((row) => onlyIds.has(row.id))
    : [...byId.values()]
  const merged = onlyIds
    ? mergeOfficialCatalogApps(catalog.apps, updates)
    : stampOfficialCatalogSha256(
        mergeOfficialCatalogApps(catalog.apps, updates),
        officialDir,
      )
  const catalogBody = `${JSON.stringify({ apps: merged }, null, 2)}\n`
  writeTextIfChanged(catalogPath, catalogBody)
}
console.log(
  JSON.stringify({
    packed,
    catalogApps: byId.size,
    heavy: heavy || onlyHeavy,
    only: onlyIds ? [...onlyIds] : null,
  }),
)
