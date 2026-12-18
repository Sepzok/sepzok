package app.sepzok.plugin

import android.content.Context
import java.util.concurrent.CopyOnWriteArrayList
import org.json.JSONObject

/** PCM capture installed by the speech-capture plugin. Missing means this build has no mic plugin. */
interface SpeechCapture {
    fun rpc(method: String, bodyJson: String?): String

    fun shutdown()
}

object SpeechCaptureBridge {
    @Volatile var shared: SpeechCapture? = null

    var open: ((Context) -> SpeechCapture)? = null

    private val chunkListeners = CopyOnWriteArrayList<(JSONObject) -> Unit>()

    fun addChunkListener(listener: (JSONObject) -> Unit) {
        chunkListeners.add(listener)
    }

    fun removeChunkListener(listener: (JSONObject) -> Unit) {
        chunkListeners.remove(listener)
    }

    fun emitChunk(event: JSONObject) {
        for (listener in chunkListeners) listener(event)
    }

    fun resetForTests() {
        shared = null
        open = null
        chunkListeners.clear()
    }
}
