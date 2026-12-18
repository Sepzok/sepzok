package io.legado.app.cosy

/** JNI face for libcosy_hift_jni.so (symbols are io.legado.app.cosy.*). */
object CosyVoiceHiFTNative {
    external fun run(
        f0ModelPath: String,
        coreModelPath: String,
        manifestPath: String,
        threads: Int,
        reportPath: String,
        coreBackend: String,
        corePrecision: String,
        coreCachePath: String,
        coreGpuMode: Int,
    ): Int

    external fun reset()
}
