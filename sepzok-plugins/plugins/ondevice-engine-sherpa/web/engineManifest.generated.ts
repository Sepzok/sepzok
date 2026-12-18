/** Generated from plugins/ondevice-engine-sherpa/engine.json. Do not edit. */
export const SPEECH_ENGINE_PACK_ID = "speech-engine-ondevice"
export const SPEECH_ENGINE_VERSION = "1.13.5"
export const SPEECH_ENGINE_ARCHIVE = "sherpa-onnx-1.13.5-arm64.tar.bz2"
export const SPEECH_ENGINE_BYTES = 10788519
export const SPEECH_ENGINE_SHA256 = "20a769aa15923515860a008af530901b0e419b5d10ecdaf5c4fae5855a686fad"
export const SPEECH_ENGINE_MIN_AVAIL_MB = 120
export const SPEECH_ENGINE_LIBS = ["libonnxruntime.so","libsherpa-onnx-c-api.so","libsherpa-onnx-cxx-api.so","libsherpa-onnx-jni.so"] as const
export const SPEECH_ENGINE_NATIVE_ERROR_MARK = "sherpa-onnx"

export const SPEECH_ENGINE_WASM_PACK_ID = "speech-engine-ondevice-wasm"
export const SPEECH_ENGINE_WASM_VERSION = "1.13.7"
export const SPEECH_ENGINE_WASM_FILE = "sherpa-onnx-wasm-nodejs.wasm"
export const SPEECH_ENGINE_WASM_ROOT = "/sherpa-onnx"
export const SPEECH_ENGINE_WASM_BYTES = 14869504
export const SPEECH_ENGINE_WASM_SHA256 = "ef5926d45aae2738dabf649a5f626cf9827ba18f45453840c56eebb31ca2dd1b"

export const SPEECH_ENGINE_LICENSE = {
  "id": "sherpa-onnx",
  "name": "sherpa-onnx",
  "license": "Apache-2.0",
  "licenseUrl": "https://www.apache.org/licenses/LICENSE-2.0",
  "homepage": "https://github.com/k2-fsa/sherpa-onnx",
  "group": "android",
  "usedIn": {
    "zh": "本机语音识别与朗读",
    "en": "On-device speech recognition and TTS"
  }
} as const
