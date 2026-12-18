package app.sepzok.runtime.llm

import org.json.JSONObject

/** Fill a chat payload from the request or the connection default. No model catalog. */
object LlmChatPayload {
    data class ModelIds(val model: String, val modelId: String)

    fun resolveModelIds(model: String, modelId: String, defaultModel: String): ModelIds {
        var nextModel = model.trim()
        var nextId = modelId.trim()
        if (nextId.isBlank() && nextModel.isNotBlank()) nextId = nextModel
        if (nextId.isBlank()) {
            val fallback = defaultModel.trim()
            if (fallback.isNotBlank()) {
                nextId = fallback
                if (nextModel.isBlank()) nextModel = fallback
            }
        }
        return ModelIds(nextModel, nextId)
    }

    fun applyDefaultModel(payload: JSONObject, defaultModel: String): JSONObject {
        val hasTier = payload.optString("tier", "").trim().isNotBlank()
        val hasExplicit =
            payload.optString("model", "").trim().isNotBlank() ||
                payload.optString("modelId", "").trim().isNotBlank()
        if (hasTier && !hasExplicit) return payload
        val ids =
            resolveModelIds(
                payload.optString("model", ""),
                payload.optString("modelId", ""),
                defaultModel,
            )
        if (ids.modelId.isNotBlank()) payload.put("modelId", ids.modelId)
        if (ids.model.isNotBlank() && payload.optString("model", "").trim().isBlank()) {
            payload.put("model", ids.model)
        }
        return payload
    }
}
