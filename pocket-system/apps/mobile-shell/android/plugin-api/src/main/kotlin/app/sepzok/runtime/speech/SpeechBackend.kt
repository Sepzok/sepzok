package app.sepzok.runtime.speech

import java.io.File

interface SpeechBackend {
    /** True when this backend runs the native speech engine. */
    fun isNative(): Boolean = false

    fun loadPack(packId: String, dir: File)
    fun unloadPack(packId: String)
    fun unload()
    fun loadedAsrPackId(): String?
    fun loadedTtsPackId(): String?
    fun recognize(
        wav: ByteArray,
        format: String,
        sampleRate: Int,
        presenceLevel: Int = SpeechPcm.PRESENCE_LEVEL_DEFAULT,
        presenceCeil: Int = SpeechPcm.PRESENCE_CEIL_DEFAULT,
    ): String
    fun speak(text: String, speaker: String?, emotion: String? = null, speed: Float = 1f): ByteArray
}

/**
 * Placeholder when the speech-engine plugin is absent. Packs can still be stored;
 * inference returns a clear error until the native engine is in this build.
 */
class PlaceholderSpeechBackend : SpeechBackend {
    private var asrPackId: String? = null
    private var ttsPackId: String? = null

    override fun loadPack(packId: String, dir: File) {
        when {
            packId.startsWith("speech-asr-") -> asrPackId = packId
            packId.startsWith("speech-tts-") -> ttsPackId = packId
        }
    }

    override fun unloadPack(packId: String) {
        if (asrPackId == packId) asrPackId = null
        if (ttsPackId == packId) ttsPackId = null
    }

    override fun unload() {
        asrPackId = null
        ttsPackId = null
    }

    override fun loadedAsrPackId(): String? = asrPackId

    override fun loadedTtsPackId(): String? = ttsPackId

    override fun recognize(
        wav: ByteArray,
        format: String,
        sampleRate: Int,
        presenceLevel: Int,
        presenceCeil: Int,
    ): String {
        if (asrPackId == null) throw IllegalStateException("尚未加载语音识别模型")
        throw IllegalStateException("本机语音引擎尚未就绪，请先下载语音引擎")
    }

    override fun speak(text: String, speaker: String?, emotion: String?, speed: Float): ByteArray {
        if (ttsPackId == null) throw IllegalStateException("尚未加载语音合成模型")
        throw IllegalStateException("本机语音引擎尚未就绪，请先下载语音引擎")
    }
}
