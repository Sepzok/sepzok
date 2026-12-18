/**
 * Open phone_host registry for module remote slots (not HostCapabilitySlot closed set).
 * Discovers module.json under RECORD_STORE_MODULES and sibling roots.
 */

import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { collectPhoneActionPolicies } from './phoneModulePolicy.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
/** pocket-system root (apps/sepzok-saas/lib → ../../..) */
const pocketRoot = path.resolve(here, '../../..')

/**
 * @typedef {{
 *   ready: () => boolean | Promise<boolean>,
 *   rpc: (method: string, body: Record<string, unknown>) => Promise<Record<string, unknown>> | Record<string, unknown>,
 *   descriptor: () => Record<string, unknown> | Promise<Record<string, unknown>>,
 * }} PhoneHostApi
 */

/**
 * @param {string} csv
 * @returns {string[]}
 */
export function parseModuleRootsCsv(csv) {
  return String(csv || '')
    .split(/[,:\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((p) => path.resolve(p))
}

/**
 * Sibling dirs of pocket-system with root module.json (same idea as dsh-desktop resolve).
 * @param {string} [siblingsParent]
 */
export function discoverSiblingModuleDirs(siblingsParent = path.dirname(pocketRoot)) {
  /** @type {string[]} */
  const out = []
  let entries = []
  try {
    entries = fs.readdirSync(siblingsParent, { withFileTypes: true })
  } catch {
    return out
  }
  for (const ent of entries) {
    if (!ent.isDirectory()) continue
    if (ent.name.startsWith('.')) continue
    const dir = path.join(siblingsParent, ent.name)
    if (fs.existsSync(path.join(dir, 'module.json'))) out.push(path.resolve(dir))
  }
  // in-tree sepzok module
  const inTree = path.join(pocketRoot, 'apps/dsh-desktop/modules/sepzok')
  if (fs.existsSync(path.join(inTree, 'module.json'))) {
    out.push(path.resolve(inTree))
  }
  return out
}

/**
 * @param {NodeJS.ProcessEnv} [env]
 */
export function resolvePhoneModuleRoots(env = process.env) {
  const fromEnv = parseModuleRootsCsv(env.RECORD_STORE_MODULES || '')
  const roots = fromEnv.length > 0 ? fromEnv : discoverSiblingModuleDirs()
  /** @type {string[]} */
  const uniq = []
  const seen = new Set()
  for (const r of roots) {
    const abs = path.resolve(r)
    if (seen.has(abs)) continue
    seen.add(abs)
    if (fs.existsSync(path.join(abs, 'module.json'))) uniq.push(abs)
  }
  return uniq
}

/**
 * @param {string} moduleRoot
 * @returns {Record<string, unknown> | null}
 */
export function readModuleJson(moduleRoot) {
  const p = path.join(moduleRoot, 'module.json')
  try {
    const raw = fs.readFileSync(p, 'utf8')
    const j = JSON.parse(raw)
    if (!j || typeof j !== 'object' || Array.isArray(j)) return null
    return /** @type {Record<string, unknown>} */ (j)
  } catch {
    return null
  }
}

/**
 * @param {string} moduleRoot
 * @param {Record<string, unknown>} man
 * @returns {Array<{ slot: string, entry: string, moduleRoot: string }>}
 */
export function listPhoneHostEntries(moduleRoot, man) {
  const phone = man.phone
  if (!phone || typeof phone !== 'object' || Array.isArray(phone)) return []
  const hosts = /** @type {Record<string, unknown>} */ (phone).hosts
  /** @type {Array<{ slot: string, entry: string, moduleRoot: string }>} */
  const out = []
  if (Array.isArray(hosts)) {
    for (const row of hosts) {
      if (!row || typeof row !== 'object') continue
      const r = /** @type {Record<string, unknown>} */ (row)
      const slot = String(r.slot || '').trim()
      const entry = String(r.entry || r.phone_host || '').trim()
      if (slot && entry) out.push({ slot, entry, moduleRoot })
    }
  }
  // Also allow phone_host on each remote action (same entry reused).
  const actions = /** @type {Record<string, unknown>} */ (phone).actions
  if (actions && typeof actions === 'object' && !Array.isArray(actions)) {
    for (const decl of Object.values(actions)) {
      if (!decl || typeof decl !== 'object') continue
      const d = /** @type {Record<string, unknown>} */ (decl)
      const surface = String(d.surface || '').trim().toLowerCase()
      if (surface !== 'remote') continue
      const slot = String(d.slot || '').trim()
      const entry = String(d.phone_host || d.entry || '').trim()
      if (slot && entry && !out.some((x) => x.slot === slot)) {
        out.push({ slot, entry, moduleRoot })
      }
    }
  }
  return out
}

/**
 * @param {{
 *   roots?: string[],
 *   env?: NodeJS.ProcessEnv,
 *   importImpl?: (url: string) => Promise<unknown>,
 * }} [opts]
 */
export async function createPhoneHostRegistry(opts = {}) {
  const roots = opts.roots || resolvePhoneModuleRoots(opts.env || process.env)
  const importImpl = opts.importImpl || ((url) => import(url))
  /** @type {Map<string, PhoneHostApi>} */
  const bySlot = new Map()
  /** @type {Record<string, unknown>[]} */
  const manifests = []

  for (const root of roots) {
    const man = readModuleJson(root)
    if (!man) continue
    manifests.push(man)
    for (const { slot, entry, moduleRoot } of listPhoneHostEntries(root, man)) {
      if (bySlot.has(slot)) continue
      const abs = path.resolve(moduleRoot, entry)
      try {
        const mod = await importImpl(pathToFileURL(abs).href)
        if (!mod || typeof mod !== 'object') continue
        const api = /** @type {PhoneHostApi} */ (
          /** @type {Record<string, unknown>} */ (mod).default || mod
        )
        if (typeof api.rpc !== 'function' || typeof api.descriptor !== 'function') {
          continue
        }
        bySlot.set(slot, {
          ready:
            typeof api.ready === 'function'
              ? api.ready.bind(api)
              : () => true,
          rpc: api.rpc.bind(api),
          descriptor: api.descriptor.bind(api),
        })
      } catch (err) {
        process.stderr.write(
          `sepzok-saas phone_host load failed ${slot} ${abs}: ${
            err instanceof Error ? err.message : String(err)
          }\n`,
        )
      }
    }
  }

  const phoneActions = collectPhoneActionPolicies(manifests)

  return {
    roots,
    phoneActions,
    slots() {
      return [...bySlot.keys()]
    },
    has(slot) {
      return bySlot.has(String(slot || '').trim())
    },
    /**
     * @param {string} slot
     */
    get(slot) {
      return bySlot.get(String(slot || '').trim()) || null
    },
    /**
     * Advert rows for GET host-capabilities (module slots only).
     */
    async listAdverts() {
      /** @type {Array<{ slot: string, ready: boolean, kind: string }>} */
      const rows = []
      for (const [slot, api] of bySlot) {
        let ready = false
        try {
          ready = Boolean(await api.ready())
        } catch {
          ready = false
        }
        rows.push({ slot, ready, kind: 'module_phone_host' })
      }
      return rows
    },
    /**
     * @param {string} slot
     * @param {string} method
     * @param {Record<string, unknown>} body
     */
    async rpc(slot, method, body) {
      const api = bySlot.get(String(slot || '').trim())
      if (!api) {
        const err = new Error('phone_host_slot_unknown')
        // @ts-expect-error
        err.status = 404
        throw err
      }
      const m = String(method || '').trim()
      if (!m) {
        const err = new Error('phone_host_method_required')
        // @ts-expect-error
        err.status = 400
        throw err
      }
      if (m === 'descriptor') {
        const d = await api.descriptor()
        return d && typeof d === 'object' ? d : {}
      }
      const out = await api.rpc(m, body && typeof body === 'object' ? body : {})
      return out && typeof out === 'object' ? out : {}
    },
  }
}
