package app.sepzok.runtime.llm

import org.json.JSONObject

/**
 * Which on-device model a chat turn should load when the caller omitted
 * [modelId]. Preference: explicit request → currently loaded → last loaded
 * (still on disk) → first installed. Never invent an id when nothing is
 * installed.
 */
object LlmChatTarget {
    private fun tierOf(id: String): String =
        LlmModelManifest.find(id)?.capabilityTier.orEmpty()

    /** Lowest catalog order among packs that declare this tier. */
    private fun defaultIdForTier(tier: String): String =
        LlmModelManifest.ENTRIES
            .filter { it.capabilityTier == tier }
            .minByOrNull { it.catalogOrder }
            ?.id
            .orEmpty()

    fun isCapabilityTier(value: String): Boolean = defaultIdForTier(value.trim()).isNotEmpty()

    /** Default pack for [tier], or another installed pack on the same tier. */
    fun resolveFromTier(tier: String, installedIds: List<String>): String {
        val key = tier.trim()
        val wanted = defaultIdForTier(key)
        if (wanted.isEmpty()) return ""
        if (installedIds.contains(wanted)) return wanted
        return installedIds.firstOrNull { tierOf(it) == key }.orEmpty()
    }

    fun resolve(
        want: String,
        loadedModelId: String?,
        lastLoadedModelId: String?,
        installedIds: List<String>,
    ): String {
        val requested = want.trim()
        if (requested.isNotBlank()) return requested
        val loaded = loadedModelId?.trim().orEmpty()
        if (loaded.isNotBlank()) return loaded
        val last = lastLoadedModelId?.trim().orEmpty()
        if (last.isNotBlank() && installedIds.contains(last)) return last
        return installedIds.firstOrNull().orEmpty()
    }

    data class ModelIds(val model: String, val modelId: String)

    /** Fill [modelId] from OpenAI `model` or the gateway connection default. */
    fun resolveModelIds(model: String, modelId: String, defaultModel: String): ModelIds {
        val ids = LlmChatPayload.resolveModelIds(model, modelId, defaultModel)
        return ModelIds(ids.model, ids.modelId)
    }

    fun applyDefaultModel(payload: JSONObject, defaultModel: String): JSONObject =
        LlmChatPayload.applyDefaultModel(payload, defaultModel)
}
