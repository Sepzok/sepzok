package app.sepzok.runtime.studio

import app.sepzok.plugin.OnDeviceVision
import app.sepzok.plugin.VisionPreset
import org.json.JSONObject

object StudioVision {
    const val OMITTED_NOTE_ZH =
        "当前模型不能识图，已省略测试截图；请仅根据文字测试结果继续修改。"
    const val OMITTED_NOTE_EN =
        "This model cannot read images. Screenshots were omitted; continue from the text result only."
    const val USER_IMAGE_MAX = 4

    fun parseUserAttachmentUrls(body: JSONObject, max: Int = USER_IMAGE_MAX): List<String> {
        val arr = body.optJSONArray("attachments") ?: return emptyList()
        val out = ArrayList<String>()
        for (i in 0 until arr.length()) {
            val row = arr.optJSONObject(i) ?: continue
            val url = row.optString("dataUrl").trim()
            if (!url.startsWith("data:image/")) continue
            out.add(url)
            if (out.size >= max) break
        }
        return out
    }

    fun canReadImages(settings: JSONObject): Boolean {
        if (settings.has("canReadImages") && !settings.isNull("canReadImages")) {
            return settings.optBoolean("canReadImages")
        }
        val transport = settings.optString("aiTransport", "").trim()
        val model = settings.optString("model").ifBlank { settings.optString("modelId") }
        if (transport == "ondevice") return OnDeviceVision.canRead(model)
        if (transport == "pocket_proxy") return true
        VisionPreset.decide?.invoke(model)?.let { return it }
        return modelHasVisualCategory(settings, model)
    }

    fun omitToolImages(
        content: String,
        images: List<String>,
        canRead: Boolean,
        locale: String,
    ): Pair<String, List<String>> {
        if (canRead || images.none { it.startsWith("data:image/") }) {
            return content to images
        }
        val note = if (locale.startsWith("en")) OMITTED_NOTE_EN else OMITTED_NOTE_ZH
        val next = if (content.contains(note)) content else "$content\n$note"
        return next to emptyList()
    }

    const val HINT_MARKER = "当前对话模型不能识图"
    private const val HINT_ZH =
        "## $HINT_MARKER\n当前对话模型不能识图。用户附图已改成文字说明或省略；测试截图已省略。请只根据文字继续。不要为了看图反复调用 check_preview / interact_preview / run_tests。"
    private const val HINT_EN =
        "## $HINT_MARKER\nThis dialogue model cannot read images. User photos are captioned or omitted; tool screenshots are omitted. Continue from the text only. Do not call check_preview / interact_preview / run_tests again just to look at pictures."

    fun applyHint(
        messages: MutableList<StudioLlmMessage>,
        canRead: Boolean,
        locale: String,
    ) {
        messages.removeAll {
            it.role == "system" && (it.content ?: "").contains("## $HINT_MARKER")
        }
        if (canRead) return
        val hint =
            StudioLlmMessage(
                "system",
                if (locale.lowercase().startsWith("en")) HINT_EN else HINT_ZH,
            )
        val lastUser = messages.indexOfLast { it.role == "user" }
        if (lastUser < 0) {
            messages.add(hint)
        } else {
            messages.add(lastUser, hint)
        }
    }

    private fun modelHasVisualCategory(settings: JSONObject, modelId: String): Boolean {
        if (modelId.isBlank()) return false
        val providers = settings.optJSONArray("providers") ?: return false
        for (i in 0 until providers.length()) {
            val provider = providers.optJSONObject(i) ?: continue
            val models = provider.optJSONArray("models") ?: continue
            for (j in 0 until models.length()) {
                val model = models.optJSONObject(j) ?: continue
                if (model.optString("id") != modelId) continue
                val cats = model.optJSONArray("categories") ?: return false
                for (k in 0 until cats.length()) {
                    if (cats.optString(k) == "visual_understanding") return true
                }
                return false
            }
        }
        return false
    }
}
