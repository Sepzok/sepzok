package io.legado.app.cosy

/** JNI face for libcosy_flow_jni.so (symbols are io.legado.app.cosy.*). */
object CosyVoiceFlowNative {
    external fun run(
        modelPath: String,
        manifestPath: String,
        backend: String,
        precision: String,
        threads: Int,
        reportPath: String,
        cachePath: String,
    ): Int

    external fun reset()
}
