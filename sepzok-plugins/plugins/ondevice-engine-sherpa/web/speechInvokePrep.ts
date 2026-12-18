import { appendOnDeviceRuntimeLog } from '../../../src/lib/ondevice/runtimeLog.ts'
import { loadSpeechOnDevicePrefs } from './ondevice/prefs.ts'
import { loadSpeechIoPrefs } from '../../../src/lib/speech/ioPrefs.ts'
import {
  formatSpeechPresenceSkip,
  gatePeaksInPlace,
  measureSpeechPresence,
  pcmFloatFromWavS16le,
  speechRmsForCeilingLevel,
} from '../../../src/lib/speech/pcmDenoise.ts'
import { decodeAudioBase64, encodeAudioBase64 } from '../../../src/lib/speech/audioCodecHost.ts'
import { encodeWavPcmS16le, floatToS16 } from '../../../src/lib/speech/wavPcm.ts'
import { emotionArgForTtsInvoke } from '../../../src/lib/speech/ttsEmotions.ts'
import { styleArgForTtsInvoke } from '../../../src/lib/speech/ttsStyle.ts'
import { speakerArgForTtsInvoke } from '../../../src/lib/speech/ttsSpeakers.ts'
import { speedArgForTtsInvoke } from '../../../src/lib/speech/ttsSpeed.ts'
import type { SpeechSynthesisInvokeArgs } from '../../speech-capture/web/gatewaySpeechInvoke.ts'

export async function prepareAsrAudio(
  audioBase64: string,
  opts: { skipPresence?: boolean } = {},
): Promise<string | null> {
  const raw = String(audioBase64 || '')
  if (!raw) return raw
  if (opts.skipPresence) return raw
  const wav = pcmFloatFromWavS16le(new Uint8Array(await decodeAudioBase64(raw)))
  if (!wav) return audioBase64
  const prefs = loadSpeechIoPrefs()
  gatePeaksInPlace(
    wav.samples,
    wav.sampleRate,
    speechRmsForCeilingLevel(prefs.asrPresenceCeil),
  )
  const presence = measureSpeechPresence(
    wav.samples,
    wav.sampleRate,
    prefs.asrPresenceLevel,
  )
  if (!presence.accepted) {
    appendOnDeviceRuntimeLog({
      kind: 'asr',
      message: formatSpeechPresenceSkip(presence),
    })
    return null
  }
  return encodeAudioBase64(encodeWavPcmS16le(floatToS16(wav.samples), wav.sampleRate))
}

export function withResolvedTtsSpeaker(
  packId: string | undefined,
  args: SpeechSynthesisInvokeArgs,
): SpeechSynthesisInvokeArgs {
  const pluginId = packId || loadSpeechOnDevicePrefs().speechTtsPluginId
  return {
    ...args,
    speaker: speakerArgForTtsInvoke(args.speaker, pluginId),
    emotion: emotionArgForTtsInvoke(args.emotion, pluginId),
    style: styleArgForTtsInvoke(args.style, pluginId),
    speed: speedArgForTtsInvoke(args.speed, pluginId),
  }
}