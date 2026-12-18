package app.sepzok.runtime.speech

/** Generated from plugins/ondevice-engine-sherpa/engine.json. Do not edit. */
internal object SpeechEngineManifestGenerated {
    const val VERSION = "1.13.5"
    const val ARCHIVE_NAME = "sherpa-onnx-1.13.5-arm64.tar.bz2"
    const val PACK_ID = "speech-engine-ondevice"
    const val BYTES = 10_788_519L
    const val SHA256 = "20a769aa15923515860a008af530901b0e419b5d10ecdaf5c4fae5855a686fad"
    const val MIN_AVAIL_MB = 120L
    val LIB_NAMES: List<String> =
        listOf(
            "libonnxruntime.so",
            "libsherpa-onnx-c-api.so",
            "libsherpa-onnx-cxx-api.so",
            "libsherpa-onnx-jni.so",
        )
    const val WASM_PACK_ID = "speech-engine-ondevice-wasm"
    const val WASM_VERSION = "1.13.7"
    const val WASM_FILE = "sherpa-onnx-wasm-nodejs.wasm"
    const val WASM_BYTES = 14_869_504L
    const val WASM_SHA256 = "ef5926d45aae2738dabf649a5f626cf9827ba18f45453840c56eebb31ca2dd1b"
}
