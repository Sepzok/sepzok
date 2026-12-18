package app.sepzok.plugin.speech

import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.net.Uri
import app.sepzok.plugin.FnPlugin
import app.sepzok.plugin.HostContext
import app.sepzok.plugin.PluginRegistry
import app.sepzok.plugin.SpeechCaptureBridge
import app.sepzok.runtime.speech.SpeechRecordCore
import org.json.JSONObject

object SpeechCapturePlugin {
    fun register(host: HostContext) {
        install(host.appContext)
    }

    fun install(app: Context) {
        if (SpeechCaptureBridge.shared != null) return
        val core =
            SpeechRecordCore(app) { event ->
                SpeechCaptureBridge.emitChunk(event)
            }
        SpeechCaptureBridge.shared = core
        SpeechCaptureBridge.open = { ctx -> SpeechRecordCore(ctx) }
        PluginRegistry.register(FnPlugin("speech-capture") { method, body -> core.rpc(method, body) })
    }
}

/** Starts mic capture before Application.onCreate so the keyboard can record without the page activity. */
class SpeechCaptureInitProvider : ContentProvider() {
    override fun onCreate(): Boolean {
        val app = context?.applicationContext ?: return false
        SpeechCapturePlugin.install(app)
        return true
    }

    override fun query(
        uri: Uri,
        projection: Array<out String>?,
        selection: String?,
        selectionArgs: Array<out String>?,
        sortOrder: String?,
    ): Cursor? = null

    override fun getType(uri: Uri): String? = null

    override fun insert(uri: Uri, values: ContentValues?): Uri? = null

    override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?): Int = 0

    override fun update(
        uri: Uri,
        values: ContentValues?,
        selection: String?,
        selectionArgs: Array<out String>?,
    ): Int = 0
}

internal fun speechCaptureError(status: Int, message: String): String =
    JSONObject()
        .put("ok", false)
        .put("status", status)
        .put("body", JSONObject().put("error", message))
        .toString()
