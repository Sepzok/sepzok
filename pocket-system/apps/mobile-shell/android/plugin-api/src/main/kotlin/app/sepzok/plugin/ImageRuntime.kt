package app.sepzok.plugin

import org.json.JSONObject

/** On-device image coordinator. The engine plugin owns the implementation. */
interface ImageRuntime {
    fun rpc(method: String, bodyJson: String?): String

    fun shutdown()

    fun getLoadedPackId(): String

    fun releaseLoaded(): Boolean
}

object ImageRuntimeBridge {
    @Volatile
    var runtime: ImageRuntime? = null

    private val listeners = java.util.concurrent.CopyOnWriteArrayList<(JSONObject) -> Unit>()

    fun addListener(listener: (JSONObject) -> Unit) {
        listeners.add(listener)
    }

    fun removeListener(listener: (JSONObject) -> Unit) {
        listeners.remove(listener)
    }

    fun emit(event: JSONObject) {
        for (listener in listeners) {
            listener(event)
        }
    }

    fun resetForTests() {
        runtime = null
        listeners.clear()
    }
}
