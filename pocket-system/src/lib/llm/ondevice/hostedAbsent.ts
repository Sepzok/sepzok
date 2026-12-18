/** Shipping builds that omit on-device LLM, image, and OCR engines resolve here. */
export const ONDEVICE_MODEL_HOST_BASE = ''

export const LLM_PACK_HOST_BASE = ''

export const MODELSCOPE_RESOLVE_BASE = ''

export function pocketHostedOnDeviceModelUrl(
  _modelId: string,
  _fileName: string,
): string {
  return ''
}

export function modelScopeResolveUrl(_modelScopeId: string, _fileName: string): string {
  return ''
}

export function pocketHostedLlmPackUrl(_packId: string, _fileName: string): string {
  return ''
}
