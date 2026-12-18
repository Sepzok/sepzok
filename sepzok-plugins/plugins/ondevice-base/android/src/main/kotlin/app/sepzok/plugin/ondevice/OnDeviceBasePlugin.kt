package app.sepzok.plugin.ondevice

import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.net.Uri
import app.sepzok.plugin.FnPlugin
import app.sepzok.plugin.HostContext
import app.sepzok.plugin.MemoryRuntimeBridge
import app.sepzok.plugin.PluginRegistry
import app.sepzok.plugin.StorageRuntimeBridge
import app.sepzok.runtime.ondevice.OnDeviceMemoryCore
import app.sepzok.runtime.ondevice.OnDeviceStorageCore
import org.json.JSONObject

object OnDeviceBasePlugin {
    fun register(host: HostContext) {
        install(host.appContext)
    }

    fun install(app: Context) {
        OnDevicePackWiring.install()
        if (MemoryRuntimeBridge.runtime != null) return
        val memory = OnDeviceMemoryCore(app)
        val storage = OnDeviceStorageCore(app)
        MemoryRuntimeBridge.runtime = memory
        StorageRuntimeBridge.runtime = storage
        PluginRegistry.register(
            FnPlugin("ondevice-base") { method, body -> dispatch(memory, storage, method, body) },
        )
    }
}

/** Starts memory and storage before Application.onCreate so the app never names these classes. */
class OnDeviceBaseInitProvider : ContentProvider() {
    override fun onCreate(): Boolean {
        val app = context?.applicationContext ?: return false
        OnDeviceBasePlugin.install(app)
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

private fun dispatch(
    memory: OnDeviceMemoryCore,
    storage: OnDeviceStorageCore,
    method: String,
    body: String?,
): String {
    return when {
        method.startsWith("memory/") -> memory.rpc(method.removePrefix("memory/"), body)
        method.startsWith("storage/") -> storage.rpc(method.removePrefix("storage/"), body)
        else ->
            JSONObject()
                .put("ok", false)
                .put("status", 400)
                .put(
                    "body",
                    JSONObject().put("error", "未知本机管理方法：$method"),
                )
                .toString()
    }
}
