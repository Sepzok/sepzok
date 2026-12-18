package app.sepzok.plugin.llamacpp

import android.content.ContentProvider
import android.content.ContentValues
import android.database.Cursor
import android.net.Uri
import app.sepzok.plugin.FnPlugin
import app.sepzok.plugin.LlmRuntimeBridge
import app.sepzok.plugin.PluginRegistry
import app.sepzok.runtime.llm.LlmOnDeviceCore

/** Starts the chat runtime when this plugin is in the install. */
class LlamaInitProvider : ContentProvider() {
    override fun onCreate(): Boolean {
        val app = context?.applicationContext ?: return false
        if (LlmRuntimeBridge.runtime != null) return true
        val core =
            LlmOnDeviceCore(app) { event ->
                LlmRuntimeBridge.emit(event)
            }
        LlmRuntimeBridge.runtime = core
        LlamaCppEnginePlugin.installToolCallLift()
        LlamaCppEnginePlugin.installVision()
        LlamaCppEnginePlugin.installUserSlots()
        PluginRegistry.register(
            FnPlugin("ondevice-engine-llamacpp") { method, body -> core.rpc(method, body) },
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
