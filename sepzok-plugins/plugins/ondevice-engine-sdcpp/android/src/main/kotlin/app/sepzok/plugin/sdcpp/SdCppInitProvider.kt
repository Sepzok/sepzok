package app.sepzok.plugin.sdcpp

import android.content.ContentProvider
import android.content.ContentValues
import android.database.Cursor
import android.net.Uri
import app.sepzok.plugin.FnPlugin
import app.sepzok.plugin.ImageRuntimeBridge
import app.sepzok.plugin.PluginRegistry
import app.sepzok.runtime.image.ImageOnDeviceCore

/** Creates the image coordinator before Application.onCreate so the app never names this class. */
class SdCppInitProvider : ContentProvider() {
    override fun onCreate(): Boolean {
        val app = context?.applicationContext ?: return false
        val core = ImageOnDeviceCore(app) { event -> ImageRuntimeBridge.emit(event) }
        ImageRuntimeBridge.runtime = core
        PluginRegistry.register(
            FnPlugin("ondevice-engine-sdcpp") { method, body -> core.rpc(method, body) },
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
