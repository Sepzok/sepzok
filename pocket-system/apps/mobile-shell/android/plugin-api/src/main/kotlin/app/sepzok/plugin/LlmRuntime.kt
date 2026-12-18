package app.sepzok.plugin

import android.net.Uri
import java.util.concurrent.CopyOnWriteArrayList
import org.json.JSONObject

/** Chat and model-pack runtime. Absent when this build has no chat engine plugin. */
interface LlmRuntime {
    fun rpc(method: String, bodyJson: String?): String
    fun shutdown()
    fun totalRamMb(): Long
    fun listInstalledIds(): List<String>
    fun maybeWarmFromInstalled()
    fun getLoadedModelId(): String?
    fun releaseLoaded(): Boolean
    fun ensureLegacyCatalogMigrated()
    var pendingImportUri: Uri?
    fun contextTokens(modelId: String): Int
    fun shortContextFamily(modelId: String): Boolean

    /**
     * null when [tier] is not a known tier.
     * Empty when the tier is known and nothing installed matches it.
     */
    fun resolveTier(tier: String): String?
}

object LlmRuntimeBridge {
    private val listeners = CopyOnWriteArrayList<(JSONObject) -> Unit>()

    @Volatile
    var runtime: LlmRuntime? = null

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
