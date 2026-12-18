import {
  LLM_PACK_HOST_BASE,
  ONDEVICE_MODEL_HOST_BASE,
  pocketHostedFileUrl,
} from '../../cloud/pocketPackHost.ts'

/** CloudBase static hosting for on-device model files (separate from app updates). */
export { ONDEVICE_MODEL_HOST_BASE }

/** Native LLM engine packs (tar.bz2), twin of `/image-packs/`. */
export { LLM_PACK_HOST_BASE }

export const MODELSCOPE_RESOLVE_BASE = 'https://www.modelscope.cn/models'

export function pocketHostedOnDeviceModelUrl(
  modelId: string,
  fileName: string,
): string {
  return pocketHostedFileUrl(ONDEVICE_MODEL_HOST_BASE, modelId, fileName)
}

export function modelScopeResolveUrl(modelScopeId: string, fileName: string): string {
  const id = modelScopeId.trim()
  const file = fileName.trim()
  if (!id || !file) return ''
  return `${MODELSCOPE_RESOLVE_BASE}/${id}/resolve/master/${encodeURIComponent(file)}`
}

export function pocketHostedLlmPackUrl(packId: string, fileName: string): string {
  return pocketHostedFileUrl(LLM_PACK_HOST_BASE, packId, fileName)
}
