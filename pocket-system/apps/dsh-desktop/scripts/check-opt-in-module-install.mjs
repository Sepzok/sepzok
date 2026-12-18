#!/usr/bin/env node
/**
 * Opt-in Session Views modules (module.json installScope: "opt_in") stay out of
 * every space until someone installs them in that space.
 *
 * Offline: scan sibling module.json + product scripts.
 * Live (--live): fail if an opt-in module is installed in any space unless that
 * space id is listed in ALLOW_OPT_IN_INSTALL_SPACES (comma-separated).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { discoverSiblingModuleDirs } from './resolve-product-session-modules.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const desktopRoot = join(here, '..')
const pocketRoot = join(desktopRoot, '../..')
const siblingsRoot = join(pocketRoot, '..')

const SEPZOK_ENSURE_SPACE_IDS = new Set(['sepzok:light-apps', 'sepzok:saas'])

export function readModuleJson(dir) {
  const path = join(dir, 'module.json')
  if (!existsSync(path)) return null
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return null
  }
}

/** Product modules that must not be bulk-installed into every space. */
export function listOptInModuleIds(root = siblingsRoot) {
  /** @type {string[]} */
  const ids = []
  for (const dir of discoverSiblingModuleDirs(root)) {
    const doc = readModuleJson(dir)
    if (!doc || typeof doc.id !== 'string' || !doc.id) continue
    if (doc.installScope === 'opt_in') ids.push(doc.id)
  }
  const sepzok = readModuleJson(join(desktopRoot, 'modules/sepzok'))
  if (sepzok?.installScope === 'opt_in' && sepzok.id) ids.push(String(sepzok.id))
  return [...new Set(ids)].sort()
}

/**
 * Scripts under apps/dsh-desktop/scripts may only auto-install sepzok, and only
 * against the contrib space ids (or a named SPACE_ID that is one of them).
 */
export function forbiddenScriptInstalls(scriptDir = join(desktopRoot, 'scripts')) {
  /** @type {{ file: string, detail: string }[]} */
  const bad = []
  if (!existsSync(scriptDir)) return bad
  for (const name of readdirSync(scriptDir)) {
    if (!name.endsWith('.mjs') && !name.endsWith('.js')) continue
    const path = join(scriptDir, name)
    const text = readFileSync(path, 'utf8')
    const installs = [...text.matchAll(/\/v1\/modules\/([A-Za-z0-9_-]+)\/install/g)]
    for (const match of installs) {
      const moduleId = match[1]
      if (moduleId === 'sepzok') continue
      bad.push({ file: path, detail: `auto-installs ${moduleId}` })
    }
    if (/\/v1\/modules\/sepzok\/install/.test(text)) {
      const mentionsEnsureSet =
        text.includes('sepzok:light-apps') || text.includes('SEPZOK_ENSURE_SPACE_IDS')
      const spaceConst = text.match(/SPACE_ID\s*=\s*['"]([^'"]+)['"]/)
      const spaceOk =
        spaceConst && SEPZOK_ENSURE_SPACE_IDS.has(spaceConst[1]) ? true : mentionsEnsureSet
      if (!spaceOk) {
        bad.push({
          file: path,
          detail: 'installs sepzok without an allowlisted space id',
        })
      }
    }
  }
  return bad
}

export function appMenusEnsureIsScoped(sourcePath = join(desktopRoot, 'src/client/appMenus.ts')) {
  const text = readFileSync(sourcePath, 'utf8')
  if (!text.includes("SEPZOK_ENSURE_SPACE_IDS = new Set(['sepzok:light-apps', 'sepzok:saas'])")) {
    return 'SEPZOK_ENSURE_SPACE_IDS must list only sepzok:light-apps and sepzok:saas'
  }
  if (!/if\s*\(\s*spaceId\s*\|\|\s*SEPZOK_ENSURE_SPACE_IDS\.has\(\s*id\s*\)\s*\)/.test(text)) {
    return 'ensureSepzokModuleInstalled must stay behind spaceId || SEPZOK_ENSURE_SPACE_IDS.has(id)'
  }
  return ''
}

async function liveInstalledOptIn(moduleIds, baseUrl, allowSpaces) {
  const headers = {
    'x-user-id': 'admin',
    'x-user-groups': 'base.group_system,base.group_user',
  }
  const spacesRes = await fetch(`${baseUrl}/v1/spaces`, { headers })
  if (!spacesRes.ok) throw new Error(`list spaces failed: ${spacesRes.status}`)
  const spacesBody = await spacesRes.json()
  const spaces = Array.isArray(spacesBody)
    ? spacesBody
    : spacesBody.spaces || spacesBody.items || []
  /** @type {{ spaceId: string, moduleId: string }[]} */
  const hits = []
  for (const space of spaces) {
    const spaceId = String(space?.id || '').trim()
    if (!spaceId) continue
    if (allowSpaces.has(spaceId)) continue
    const res = await fetch(`${baseUrl}/v1/modules`, {
      headers: { ...headers, 'x-space-id': spaceId },
    })
    if (!res.ok) continue
    const body = await res.json()
    const rows = Array.isArray(body) ? body : body.modules || body.items || []
    for (const row of rows) {
      const id = String(row?.id || '')
      if (moduleIds.includes(id) && row?.state === 'installed') {
        hits.push({ spaceId, moduleId: id })
      }
    }
  }
  return hits
}

async function main() {
  const live = process.argv.includes('--live')
  const optIn = listOptInModuleIds()
  const scriptBad = forbiddenScriptInstalls()
  for (const row of scriptBad) {
    console.error(`FAIL: ${row.file}: ${row.detail}`)
  }
  const menusBad = appMenusEnsureIsScoped()
  if (menusBad) console.error(`FAIL: ${menusBad}`)
  if (scriptBad.length || menusBad) process.exit(2)

  if (live) {
    const baseUrl = String(process.env.RECORD_STORE_URL || 'http://127.0.0.1:4531').replace(
      /\/$/,
      '',
    )
    const allow = new Set(
      String(process.env.ALLOW_OPT_IN_INSTALL_SPACES || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    )
    const hits = await liveInstalledOptIn(optIn, baseUrl, allow)
    if (hits.length) {
      for (const hit of hits) {
        console.error(
          `FAIL: opt-in module ${hit.moduleId} is installed in space ${hit.spaceId} (catalog is enough; install only where the user asked)`,
        )
      }
      process.exit(2)
    }
    console.log(
      `ok: opt-in modules (${optIn.join(', ')}) not installed outside allowlist (${[...allow].join(',') || 'none'})`,
    )
    return
  }

  console.log(`ok: opt-in modules ${optIn.join(', ')}; product scripts do not bulk-install them`)
}

const isDirect =
  process.argv[1] &&
  fileURLToPath(import.meta.url) === process.argv[1]

if (isDirect) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err)
    process.exit(1)
  })
}
