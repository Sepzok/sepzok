/**
 * First-slice on-device speech for 投到大屏 guest page.
 * The pack host comes from the shelf module. Open bundles alias that module away.
 */
import { pocketHostedFileUrl, SPEECH_PACK_HOST_BASE } from '../../../../src/lib/cloud/pocketPackHost.ts'
import {
  GUEST_SPEECH_ASR,
  GUEST_SPEECH_ENGINE,
  GUEST_SPEECH_GLUE,
  GUEST_SPEECH_TTS,
} from './guestSpeechPacks.generated.mjs'

export const GUEST_SPEECH_PACKS_BASE = SPEECH_PACK_HOST_BASE

export { GUEST_SPEECH_ASR, GUEST_SPEECH_ENGINE, GUEST_SPEECH_GLUE, GUEST_SPEECH_TTS }

/** True only when this build's compile flag is explicitly true. */
export function guestSpeechPacksOfficialAllowed() {
  if (typeof __POCKET_CLOUD_BUILD__ === 'boolean') return __POCKET_CLOUD_BUILD__
  return globalThis.__POCKET_CLOUD_BUILD__ === true
}

export function guestSpeechPackUrl(packId, fileName) {
  return pocketHostedFileUrl(GUEST_SPEECH_PACKS_BASE, packId, fileName)
}

export function guestSpeechManifest() {
  const allowed = guestSpeechPacksOfficialAllowed()
  const urlFor = (packId, fileName) =>
    allowed ? guestSpeechPackUrl(packId, fileName) : ''
  return {
    enabled: allowed,
    packsBase: allowed ? GUEST_SPEECH_PACKS_BASE : '',
    engine: {
      ...GUEST_SPEECH_ENGINE,
      url: urlFor(GUEST_SPEECH_ENGINE.packId, GUEST_SPEECH_ENGINE.file),
    },
    glue: GUEST_SPEECH_GLUE.map((file) => ({
      file,
      url: urlFor(GUEST_SPEECH_ENGINE.packId, file),
    })),
    asr: {
      ...GUEST_SPEECH_ASR,
      url: urlFor(GUEST_SPEECH_ASR.id, GUEST_SPEECH_ASR.file),
    },
    tts: {
      ...GUEST_SPEECH_TTS,
      url: urlFor(GUEST_SPEECH_TTS.id, GUEST_SPEECH_TTS.file),
    },
  }
}
