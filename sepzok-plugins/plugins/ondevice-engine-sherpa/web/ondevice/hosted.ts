import {
  SPEECH_PACK_HOST_BASE,
  pocketHostedFileUrl,
} from '../../../../src/lib/cloud/pocketPackHost.ts'

/** CloudBase static hosting for speech packs without a CN third-party mirror. */
export { SPEECH_PACK_HOST_BASE }

/** 境内主链：魔搭 ModelScope 直链 resolve/master（iic 等已验证仓库）。 */
export const MODELSCOPE_RESOLVE_BASE = 'https://www.modelscope.cn/models'

/** @deprecated use modelScopeResolveUrl */
export const MODELSCOPE_API_BASE = 'https://www.modelscope.cn/api/v1/models'

export function pocketHostedSpeechPackUrl(packId: string, fileName: string): string {
  return pocketHostedFileUrl(SPEECH_PACK_HOST_BASE, packId, fileName)
}
