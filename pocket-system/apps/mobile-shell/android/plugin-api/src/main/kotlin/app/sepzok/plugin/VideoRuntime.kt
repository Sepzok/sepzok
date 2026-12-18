package app.sepzok.plugin

import android.net.Uri
import app.sepzok.runtime.video.VideoEditException
import org.json.JSONObject

/** On-device video editor. The create-video plugin owns the implementation. */
interface VideoRuntime {
    var onNeedPick: ((source: String, requestId: String) -> Unit)?

    fun rpc(method: String, bodyJson: String?): String

    fun onPickedVideo(uri: Uri?)

    fun shutdown()
}

object VideoRuntimeBridge {
    @Volatile
    var runtime: VideoRuntime? = null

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

/** Movies folder used when publishing an export. The app installs this. */
object VideoPublish {
    var moviesFolder: (() -> String)? = null

    fun folder(): String {
        val read = moviesFolder ?: throw VideoEditException(500, "影片目录未接入", "video_folder_missing")
        return read()
    }

    fun resetForTests() {
        moviesFolder = null
    }
}
