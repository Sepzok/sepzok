/**
 * Merge HTML fragments from plugin manifests into kernel legal documents.
 * Kernel pages use slot markers only; product-specific disclosure lives in plugins.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { loadCommercialCatalog, resolveAssemblyRoot } from './assembly-root.mjs'
import { pluginLegalPatchPluginIds } from './plugin-guards.mjs'
import { loadAllPlugins, loadChannelsByRoot, pluginRoots } from './plugin-roots.mjs'

const APPEND_SLOT_RE = /<!--\s*sepzok-legal-slot:([a-z0-9-]+)\s*-->/g
const REPLACE_SLOT_RE =
  /<!--\s*sepzok-legal-slot:([a-z0-9-]+):begin\s*-->([\s\S]*?)<!--\s*sepzok-legal-slot:\1:end\s*-->/g

/** @typedef {{ doc: string, pack: string, slot: string, file: string, when?: { capability?: string, state?: 'on' | 'off', profiles?: string[] } }} LegalPatchDecl */

/**
 * @param {object} channel
 * @param {object | null} commercial
 */
export function pluginIdsForLegalPatches(channel, commercial, roots) {
  const ids = new Set(channel.plugins || [])
  if (roots) {
    for (const id of pluginLegalPatchPluginIds(channel, roots)) ids.add(id)
  }
  return [...ids]
}

/**
 * @param {LegalPatchDecl} patch
 * @param {object} channel
 */
export function patchMatchesChannel(patch, channel) {
  const when = patch.when
  if (!when) return true
  if (when.profiles?.length && !when.profiles.includes(channel.id)) return false
  if (when.capability) {
    const state = channel.capabilities?.[when.capability]
    if (when.state === 'on' && state !== 'on') return false
    if (when.state === 'off' && state === 'on') return false
  }
  return true
}

/**
 * @param {string} html
 * @param {Record<string, string[]>} bySlot
 */
export function applyLegalSlotPatches(html, bySlot) {
  let out = html.replace(APPEND_SLOT_RE, (match, slot) => {
    const frags = bySlot[slot]
    if (!frags?.length) return ''
    return frags.join('\n')
  })
  out = out.replace(REPLACE_SLOT_RE, (match, slot, fallback) => {
    const frags = bySlot[slot]
    if (!frags?.length) return fallback
    return frags.join('\n')
  })
  return out
}

/**
 * @param {any} manifest
 * @returns {LegalPatchDecl[]}
 */
export function legalPatchesFromManifest(manifest) {
  const rows = manifest?.contributes?.legalPatches
  if (!Array.isArray(rows)) return []
  return rows.filter((row) => row && typeof row === 'object')
}

/**
 * @param {object} input
 * @param {string} input.openRoot
 * @param {string | null} [input.assemblyRoot]
 * @param {object} channel
 * @param {object | null} [input.commercial]
 */
export function collectLegalPatchesByDoc(input, channel, commercial = loadCommercialCatalog(input.assemblyRoot ?? resolveAssemblyRoot())) {
  const plugins = loadAllPlugins({
    openRoot: input.openRoot,
    assemblyRoot: input.assemblyRoot ?? resolveAssemblyRoot(),
    includeExternal: true,
  })
  const active = pluginIdsForLegalPatches(channel, commercial, {
    openRoot: input.openRoot,
    assemblyRoot: input.assemblyRoot ?? resolveAssemblyRoot(),
  })
  /** @type {Record<string, Record<string, string[]>>} */
  const byDocPack = {}
  for (const pluginId of active) {
    const manifest = plugins.get(pluginId)
    if (!manifest) continue
    for (const patch of legalPatchesFromManifest(manifest)) {
      if (!patchMatchesChannel(patch, channel)) continue
      const dir = manifest.dir
      const fragmentPath = join(dir, patch.file)
      if (!existsSync(fragmentPath)) {
        throw new Error(`${pluginId} legal patch ${patch.file} is missing at ${fragmentPath}`)
      }
      const key = `${patch.pack}/${patch.doc}`
      if (!byDocPack[key]) byDocPack[key] = {}
      if (!byDocPack[key][patch.slot]) byDocPack[key][patch.slot] = []
      byDocPack[key][patch.slot].push(readFileSync(fragmentPath, 'utf8').trim())
    }
  }
  return byDocPack
}

/**
 * @param {object} input
 * @param {string} input.openRoot
 * @param {string} input.legalRoot
 * @param {string} input.outRoot
 * @param {object} channel
 */
export function materializePatchedLegalTree(input) {
  materializePatchedLegalForChannels({
    openRoot: input.openRoot,
    assemblyRoot: input.assemblyRoot,
    legalRoot: input.legalRoot,
    outRoot: input.outRoot,
    channelIds: [input.channel.id],
  })
}

/**
 * @param {object} input
 * @param {string} input.openRoot
 * @param {string | null} [input.assemblyRoot]
 * @param {string} input.legalRoot
 * @param {string} input.outRoot
 * @param {string[]} input.channelIds
 */
export function materializePatchedLegalForChannels(input) {
  rmSync(input.outRoot, { recursive: true, force: true })
  cpSync(input.legalRoot, input.outRoot, { recursive: true })
  const commercial = loadCommercialCatalog(input.assemblyRoot ?? resolveAssemblyRoot())
  for (const channelId of input.channelIds) {
    const channel = loadChannelById(input.openRoot, channelId)
    const pack = channel.legalPack
    if (!pack) throw new Error(`${channelId} has no legalPack`)
    const byDocPack = collectLegalPatchesByDoc(input, channel, commercial)
    const packDir = join(input.outRoot, pack)
    if (!existsSync(packDir)) {
      throw new Error(`${channelId} legalPack ${pack} missing at ${packDir}`)
    }
    // Always resolve every HTML in the pack: empty bySlot still clears append markers
    // and replace-slot fallbacks. Skipping unpatched docs would leave slot comments in
    // store / no-op channels (e.g. android-cn-store with appUpdate off).
    for (const name of readdirSync(packDir)) {
      if (!name.endsWith('.html')) continue
      const doc = name.slice(0, -'.html'.length)
      const file = join(packDir, name)
      const slots = byDocPack[`${pack}/${doc}`] || {}
      const src = readFileSync(file, 'utf8')
      writeFileSync(file, applyLegalSlotPatches(src, slots), 'utf8')
    }
    for (const key of Object.keys(byDocPack)) {
      const [packName, doc] = key.split('/')
      if (packName !== pack) continue
      const file = join(packDir, `${doc}.html`)
      if (!existsSync(file)) {
        throw new Error(`legal patch targets missing file ${file}`)
      }
    }
  }
}

/**
 * @param {string} openRoot
 * @param {string} channelId
 */
export function loadChannelById(openRoot, channelId) {
  const roots = pluginRoots({ openRoot, assemblyRoot: resolveAssemblyRoot() })
  for (const row of loadChannelsByRoot({ roots })) {
    for (const channel of row.channels) {
      if (channel.id === channelId) return channel
    }
  }
  throw new Error(`Unknown channel id for legal patches: ${channelId}`)
}

/**
 * Patch dist/legal in place after vite build.
 * @param {{ openRoot: string, distRoot: string, channelId: string }} input
 */
export function applyLegalPatchesToDist(input) {
  const legalDir = join(input.distRoot, 'legal')
  if (!existsSync(legalDir)) return
  const channel = loadChannelById(input.openRoot, input.channelId)
  const tmp = join(input.distRoot, '.legal-patched')
  materializePatchedLegalTree({
    openRoot: input.openRoot,
    assemblyRoot: resolveAssemblyRoot(),
    legalRoot: legalDir,
    outRoot: tmp,
    channel,
  })
  cpSync(tmp, legalDir, { recursive: true, force: true })
}