/**
 * Official pack hosting. Present only when the shelf plugin is in the bundle.
 * Open bundles alias this module to pocketPackHostAbsent.ts.
 */
import { PERSONAL_WEB } from '../personalWeb.ts'
import {
  OFFICIAL_ASSET_KIT_MODULES_BASE,
  OFFICIAL_DETECT_PACKS_BASE,
  OFFICIAL_DISPLAY_ONLINE_URL,
  OFFICIAL_HELP_DOC_ASSETS_BASE,
  OFFICIAL_HOST_WALLPAPERS_BASE,
  OFFICIAL_HOSTING_BASE,
  OFFICIAL_IMAGE_PACKS_BASE,
  OFFICIAL_DECISION_PACKS_BASE,
  OFFICIAL_LEGACY,
  OFFICIAL_LLM_PACKS_BASE,
  OFFICIAL_ONDEVICE_MODELS_BASE,
  OFFICIAL_SITE_HOME_URL,
  OFFICIAL_SPEECH_PACKS_BASE,
} from './officialEndpoints.ts'

export const ONDEVICE_MODEL_HOST_BASE = OFFICIAL_ONDEVICE_MODELS_BASE
export const LLM_PACK_HOST_BASE = OFFICIAL_LLM_PACKS_BASE
export const SPEECH_PACK_HOST_BASE = OFFICIAL_SPEECH_PACKS_BASE
export const IMAGE_PACK_HOST_BASE = OFFICIAL_IMAGE_PACKS_BASE
export const DETECT_PACK_HOST_BASE = OFFICIAL_DETECT_PACKS_BASE
export const DECISION_PACK_HOST_BASE = OFFICIAL_DECISION_PACKS_BASE
// Personal Web uses the same catalog and verified scripts as the regional API.
function personalAssetHost(): string {
  // With no shelf plugin there is no remote script source.
  if (!OFFICIAL_HOSTING_BASE) return ''
  const base = import.meta.env.VITE_CLOUD_API_BASE?.trim()
  if (!base) throw new Error('Missing VITE_CLOUD_API_BASE for personal asset kits')
  return base.replace(/\/$/, '') + '/v1'
}
export const ASSET_KIT_HOST_BASE = PERSONAL_WEB ? personalAssetHost() : OFFICIAL_HOSTING_BASE
export const ASSET_KIT_MODULES_BASE = PERSONAL_WEB
  ? ASSET_KIT_HOST_BASE && ASSET_KIT_HOST_BASE + '/asset-kits/modules'
  : OFFICIAL_ASSET_KIT_MODULES_BASE
export const HELP_DOC_ASSETS_BASE = OFFICIAL_HELP_DOC_ASSETS_BASE
export const WALLPAPER_HOST_BASE = OFFICIAL_HOST_WALLPAPERS_BASE
export const DISPLAY_ONLINE_URL = OFFICIAL_DISPLAY_ONLINE_URL
export const SITE_HOME_URL = OFFICIAL_SITE_HOME_URL

function hostName(base: string): string {
  const raw = base.trim()
  if (!raw) return ''
  return new URL(raw).host
}

/** Hostnames of the official pack host. Empty when the shelf plugin is absent. */
export const OFFICIAL_PACK_HOSTS = [
  hostName(OFFICIAL_HOSTING_BASE),
  hostName(OFFICIAL_LEGACY.hostingBase),
].filter((host) => host.length > 0)

export const LEGACY_HOST_NAME = hostName(OFFICIAL_LEGACY.hostingBase)

/** One official path segment, then the pack id and file name. */
export function pocketHostedPackUrl(officialPath: string, packId: string, fileName: string): string {
  const segment = officialPath.trim().replace(/^\/+|\/+$/g, '')
  const host = OFFICIAL_HOSTING_BASE.trim().replace(/\/$/, '')
  if (!host || !segment || segment.includes('/') || segment.includes('..')) return ''
  return pocketHostedFileUrl(`${host}/${segment}`, packId, fileName)
}

export function pocketHostedFileUrl(base: string, id: string, fileName: string): string {
  const root = base.trim().replace(/\/$/, '')
  const pack = id.trim()
  const file = fileName.trim()
  if (!root || !pack || !file) return ''
  return `${root}/${encodeURIComponent(pack)}/${encodeURIComponent(file)}`
}

export function pocketHostedAssetModuleUrl(hostBase: string, moduleId: string): string {
  const root = hostBase.trim().replace(/\/$/, '')
  const id = moduleId.trim()
  if (!root || !id) return ''
  return `${root}/asset-kits/modules/${encodeURIComponent(id)}.js`
}
