/** Shipping builds that omit the on-device speech engine resolve here. */
export const SPEECH_ENGINE_PACK_ID = 'speech-engine-ondevice'
export const SPEECH_ENGINE_VERSION = ''
export const SPEECH_ENGINE_ARCHIVE = ''
export const SPEECH_ENGINE_BYTES = 0
export const SPEECH_ENGINE_SHA256 = ''
export const SPEECH_ENGINE_MIN_AVAIL_MB = 0
export const SPEECH_ENGINE_LIBS = [] as const
export const SPEECH_ENGINE_NATIVE_ERROR_MARK = ''

export const SPEECH_ENGINE_WASM_PACK_ID = 'speech-engine-ondevice-wasm'
export const SPEECH_ENGINE_WASM_VERSION = ''
export const SPEECH_ENGINE_WASM_FILE = ''
export const SPEECH_ENGINE_WASM_ROOT = '/sherpa-onnx'
export const SPEECH_ENGINE_WASM_BYTES = 0
export const SPEECH_ENGINE_WASM_SHA256 = ''

export const SPEECH_ENGINE_LICENSE = {
  id: 'sherpa-onnx',
  name: 'sherpa-onnx',
  license: 'Apache-2.0',
  licenseUrl: 'https://www.apache.org/licenses/LICENSE-2.0',
  homepage: 'https://github.com/k2-fsa/sherpa-onnx',
  group: 'android',
  usedIn: {
    zh: '本机语音识别与朗读',
    en: 'On-device speech recognition and TTS',
  },
} as const