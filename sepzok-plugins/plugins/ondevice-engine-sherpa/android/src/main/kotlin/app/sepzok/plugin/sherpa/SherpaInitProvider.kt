package app.sepzok.plugin.sherpa

import android.content.ContentProvider
import android.content.ContentValues
import android.database.Cursor
import android.net.Uri
import app.sepzok.plugin.FnPlugin
import app.sepzok.plugin.PluginRegistry
import app.sepzok.plugin.SpeechRuntimeBridge
import app.sepzok.runtime.speech.SpeechOnDeviceCore

/** Starts the speech runtime when this plugin is in the install. */
class SherpaInitProvider : ContentProvider() {
    override fun onCreate(): Boolean {
        val app = context?.applicationContext ?: return false
        if (SpeechRuntimeBridge.runtime != null) return true
        val core = SpeechOnDeviceCore(app) { event -> SpeechRuntimeBridge.emit(event) }
        SpeechRuntimeBridge.runtime = core
        PluginRegistry.register(
            FnPlugin("ondevice-engine-sherpa") { method, body -> core.rpc(method, body) },
        )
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
