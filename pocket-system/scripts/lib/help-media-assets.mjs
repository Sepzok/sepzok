/**
 * Illustrated help (screenshots, videos, illustrated.json) lives in the
 * help-media plugin. A channel ships it when that plugin is listed.
 * The directory may be absent (public snapshot); callers then ship nothing.
 */
import { cpSync, createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

export const HELP_ILLUSTRATED_PLUGIN_ID = 'help-media'
export const HELP_ILLUSTRATED_CAPABILITY = 'help.illustrated'
export const HELP_DOC_ASSETS_REL = 'plugins/help-media/doc_assets'
const URL_PREFIX = '/help/doc_assets'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')

export function helpDocAssetsDir(root = repoRoot) {
  return join(root, HELP_DOC_ASSETS_REL)
}

export function helpDocAssetsPresent(root = repoRoot) {
  return existsSync(helpDocAssetsDir(root))
}

/**
 * @param {string} root
 * @param {string} channelId
 * @param {string | null} [assemblyRoot]
 * @returns {string[] | null} null when the channel file is absent
 */
export function channelPluginIds(root, channelId, assemblyRoot = process.env.SEPZOK_ASSEMBLY_ROOT || null) {
  if (!channelId) return null
  const files = [join(root, 'channels', `${channelId}.json`)]
  if (assemblyRoot) files.push(join(assemblyRoot, 'channels', `${channelId}.json`))
  for (const file of files) {
    if (!existsSync(file)) continue
    const parsed = JSON.parse(readFileSync(file, 'utf8'))
    return Array.isArray(parsed.plugins) ? parsed.plugins : []
  }
  return null
}

export function channelShipsIllustratedHelp(root, channelId, assemblyRoot) {
  const plugins = channelPluginIds(root, channelId, assemblyRoot)
  return Array.isArray(plugins) && plugins.includes(HELP_ILLUSTRATED_PLUGIN_ID)
}

/** Open channel ids contain `oss`. Those packages carry the pictures. Other channels strip them. */
export function channelKeepsIllustratedMedia(root, channelId, assemblyRoot) {
  if (!channelId || !channelId.includes('oss')) return false
  return channelShipsIllustratedHelp(root, channelId, assemblyRoot)
}

/** Commercial channels that list the plugin upload. Open channels already carry the files. */
export function channelUploadsIllustratedHelp(root, channelId, assemblyRoot) {
  if (!channelShipsIllustratedHelp(root, channelId, assemblyRoot)) return false
  return !channelKeepsIllustratedMedia(root, channelId, assemblyRoot)
}

/** Capability cell from a baked channel surface. */
export function surfaceShipsIllustratedHelp(capabilities) {
  return capabilities?.[HELP_ILLUSTRATED_CAPABILITY] === 'on'
}

const MEDIA_TYPES = {
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
}

/**
 * File inside the plugin asset directory, or null when the URL leaves it.
 * @param {string} root
 * @param {string} urlPath
 */
export function resolveHelpDocAsset(root, urlPath) {
  const srcRoot = resolve(helpDocAssetsDir(root))
  const rel = decodeURIComponent(String(urlPath || '/').split('?')[0]).replace(/^\/+/, '')
  if (!rel || rel.includes('\0')) return null
  const abs = resolve(srcRoot, rel)
  if (abs !== srcRoot && !abs.startsWith(srcRoot + sep)) return null
  if (!existsSync(abs)) return null
  const stat = statSync(abs)
  if (!stat.isFile()) return null
  const ext = abs.slice(abs.lastIndexOf('.')).toLowerCase()
  return { abs, type: MEDIA_TYPES[ext] || 'application/octet-stream' }
}

export function copyHelpDocAssets(root, outDir) {
  const src = helpDocAssetsDir(root)
  if (!existsSync(src)) return false
  cpSync(src, join(outDir, 'help/doc_assets'), { recursive: true })
  return true
}

/**
 * Vite plugin. Copies and serves the asset directory only when this channel
 * ships the plugin and the directory is on disk.
 * @param {{ rootDir: string, enabled: boolean }} opts
 */
export function illustratedHelpVitePlugin({ rootDir, enabled }) {
  const active = Boolean(enabled) && helpDocAssetsPresent(rootDir)
  let outDir = join(rootDir, 'dist')
  return {
    name: 'help-media-assets',
    configResolved(config) {
      outDir = config.build.outDir
    },
    configureServer(server) {
      if (!active) return
      server.middlewares.use(URL_PREFIX, (req, res, next) => {
        const hit = resolveHelpDocAsset(rootDir, req.url || '/')
        if (!hit) {
          next()
          return
        }
        res.setHeader('Content-Type', hit.type)
        createReadStream(hit.abs).pipe(res)
      })
    },
    writeBundle() {
      if (!active) return
      copyHelpDocAssets(rootDir, outDir)
    },
  }
}
