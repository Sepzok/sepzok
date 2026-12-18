package app.sepzok.runtime.llm

/**
 * JNI wrapper around Needle 2 (`libsepzok_needle`).
 * Native lib is downloaded at runtime via [NeedleEngineLoader.ensureLoaded] — never [System.loadLibrary].
 */
class NeedleBackend {
    @Volatile
    private var loaded = false

    fun engineLinked(): Boolean = NeedleEngineLoader.isLoaded()

    fun available(): Boolean = NeedleEngineLoader.isLoaded() && loaded

    fun load(cactPath: String, toolsJson: String) {
        if (!NeedleEngineLoader.isLoaded()) {
            throw LlmOnDeviceException(501, "这台手机还不能运行动作模型。", "needle_native_missing")
        }
        val stage = nativeLoad(cactPath, toolsJson).orEmpty()
        if (stage.isNotBlank()) {
            loaded = false
            throw LlmOnDeviceException(
                500,
                "动作模型没加载成功，请再试。",
                "load_failed",
                "stage=$stage native=${nativeLastLoadError()}",
            )
        }
        loaded = true
    }

    fun complete(input: String, toolsJson: String, maxTokens: Int): String {
        if (!NeedleEngineLoader.isLoaded()) {
            throw LlmOnDeviceException(501, "这台手机还不能运行动作模型。", "needle_native_missing")
        }
        if (!loaded) {
            throw LlmOnDeviceException(503, "动作模型还没准备好。", "not_loaded")
        }
        if (!nativeInit(toolsJson)) {
            throw LlmOnDeviceException(500, "动作模型没准备好工具列表。", "load_failed")
        }
        return nativeComplete(input, maxTokens)
    }

    fun reset() {
        if (NeedleEngineLoader.isLoaded() && loaded) nativeReset()
    }

    fun unload() {
        if (NeedleEngineLoader.isLoaded()) nativeUnload()
        loaded = false
    }

    private external fun nativeLoad(cactPath: String, toolsJson: String): String

    private external fun nativeLastLoadError(): String

    private external fun nativeInit(toolsJson: String): Boolean

    private external fun nativeComplete(input: String, maxTokens: Int): String

    private external fun nativeReset()

    private external fun nativeUnload()
}
