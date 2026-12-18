package app.sepzok.plugin

import java.util.concurrent.CopyOnWriteArrayList
import org.json.JSONObject

/** Speech pack and inference runtime. Absent when this build has no speech plugin. */
interface SpeechRuntime {
    fun rpc(method: String, bodyJson: String?): String
    fun shutdown()
    fun memoryStatus(): JSONObject
    fun releaseAsr(): Boolean
    fun releaseTts(): Boolean
    fun releaseAllModels(): Boolean
}

object SpeechRuntimeBridge {
    private val listeners = CopyOnWriteArrayList<(JSONObject) -> Unit>()

    @Volatile
    var runtime: SpeechRuntime? = null

    fun addListener(listener: (JSONObject) -> Unit) {
        listeners.add(listener)
    }

    fun removeListener(listener: (JSONObject) -> Unit) {
        listeners.remove(listener)
    }

    fun emit(event: JSONObject) {
        for (listener in listeners) listener(event)
    }

    fun resetForTests() {
        runtime = null
        listeners.clear()
    }
}
