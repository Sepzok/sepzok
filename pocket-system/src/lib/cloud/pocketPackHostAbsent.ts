/** Open bundles have no official pack host. Public upstream URLs stay in each catalog. */
export const ONDEVICE_MODEL_HOST_BASE = ''
export const LLM_PACK_HOST_BASE = ''
export const SPEECH_PACK_HOST_BASE = ''
export const IMAGE_PACK_HOST_BASE = ''
export const DETECT_PACK_HOST_BASE = ''
export const DECISION_PACK_HOST_BASE = ''
export const ASSET_KIT_HOST_BASE = ''
export const ASSET_KIT_MODULES_BASE = ''
export const HELP_DOC_ASSETS_BASE = ''
export const WALLPAPER_HOST_BASE = ''
export const DISPLAY_ONLINE_URL = ''
export const SITE_HOME_URL = ''
export const LEGACY_HOST_NAME = ''

export const OFFICIAL_PACK_HOSTS: readonly string[] = []

export function pocketHostedPackUrl(
  _officialPath: string,
  _packId: string,
  _fileName: string,
): string {
  return ''
}

export function pocketHostedFileUrl(
  _base: string,
  _id: string,
  _fileName: string,
): string {
  return ''
}

export function pocketHostedAssetModuleUrl(_hostBase: string, _moduleId: string): string {
  return ''
}
