package app.sepzok.plugin.video

import android.content.ContentProvider
import android.content.ContentValues
import android.database.Cursor
import android.net.Uri
import app.sepzok.plugin.FnPlugin
import app.sepzok.plugin.PluginRegistry
import app.sepzok.plugin.VideoRuntimeBridge
import app.sepzok.runtime.video.Media3VideoEdit

/** Creates the editor before Application.onCreate so the app never names this class. */
class CreateVideoInitProvider : ContentProvider() {
    override fun onCreate(): Boolean {
        val app = context?.applicationContext ?: return false
        val editor = Media3VideoEdit(app) { event -> VideoRuntimeBridge.emit(event) }
        VideoRuntimeBridge.runtime = editor
        PluginRegistry.register(FnPlugin("create-video") { method, body -> editor.rpc(method, body) })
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
