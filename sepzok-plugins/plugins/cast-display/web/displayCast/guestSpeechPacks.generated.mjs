/** Generated from the speech pack catalog and engine.json. Do not edit. */
export const GUEST_SPEECH_ENGINE = {
  packId: "speech-engine-ondevice-wasm",
  file: "sherpa-onnx-wasm-nodejs.wasm",
  version: "1.13.7",
  bytes: 14869504,
  sha256: "ef5926d45aae2738dabf649a5f626cf9827ba18f45453840c56eebb31ca2dd1b",
}

export const GUEST_SPEECH_GLUE = [
  "sherpa-onnx-wasm-nodejs.js",
  "sherpa-onnx-asr.js",
  "sherpa-onnx-tts.js",
  "sherpa-onnx-wave.js",
  "sepzok-speech-worker.js"
]

export const GUEST_SPEECH_ASR = {
  id: "speech-asr-ondevice-zh",
  file: "sherpa-onnx-paraformer-zh-small-2024-03-09.tar.bz2",
  bytes: 77920048,
  sha256: "da92b3db5218c5be53aad53e57d1b6e63e7fc98a0e054fbdd6dbe18e9c6b1450",
  files: [{"role":"model","names":["model.int8.onnx","model.onnx"]},{"role":"tokens","names":["tokens.txt"]},{"role":"am","names":["am.mvn"]}],
}

export const GUEST_SPEECH_TTS = {
  id: "speech-tts-ondevice-xiaoya",
  file: "vits-piper-zh_CN-xiao_ya-medium.tar.bz2",
  bytes: 60462944,
  sha256: "9396a3dffbb95b037acaa18094500f58d0db9a7c4f2689554e2539717cf0db65",
  files: [{"role":"model","names":["zh_CN-xiao_ya-medium.onnx"]},{"role":"tokens","names":["tokens.txt"]},{"role":"lexicon","names":["lexicon.txt"]},{"role":"rules","names":["phone.fst","date.fst","number.fst"]}],
}
