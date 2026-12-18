package app.sepzok.runtime.image

import org.json.JSONObject

data class ImageGenRequest(
    val prompt: String,
    val negativePrompt: String,
    val size: Int,
    val steps: Int,
    val cfg: Float,
    val seed: Long,
    val packId: String,
)

object ImageGenParams {
    const val DEFAULT_STEPS = 4
    const val DEFAULT_CFG = 1f
    const val MIN_STEPS = 1
    const val MAX_STEPS = 20
    const val MIN_CFG = 0f
    const val MAX_CFG = 8f
    const val DEFAULT_PACK_ID = "image-ondevice-fast"

    fun parse(body: JSONObject): ImageGenRequest {
        val prompt = body.optString("prompt", "").trim()
        if (prompt.isEmpty()) {
            throw ImageOnDeviceException(400, "请写要画的内容", "empty_prompt")
        }
        val size = body.optInt("size", 512)
        if (size != 512 && size != 768) {
            throw ImageOnDeviceException(400, "出图尺寸只支持 512 或 768。", "size_unsupported")
        }
        val steps = body.optInt("steps", DEFAULT_STEPS)
        if (steps < MIN_STEPS || steps > MAX_STEPS) {
            throw ImageOnDeviceException(400, "出图步数只支持 1 到 20。", "steps_unsupported")
        }
        val cfg = body.optDouble("cfg", DEFAULT_CFG.toDouble()).toFloat()
        if (cfg.isNaN() || cfg < MIN_CFG || cfg > MAX_CFG) {
            throw ImageOnDeviceException(400, "引导系数只支持 0 到 8。", "cfg_unsupported")
        }
        val seed =
            if (!body.has("seed") || body.isNull("seed")) {
                -1L
            } else {
                body.optLong("seed", -1L)
            }
        if (seed < -1L) {
            throw ImageOnDeviceException(400, "种子无效。", "seed_unsupported")
        }
        val negative = body.optString("negativePrompt", "").trim()
        val packId = body.optString("packId", "").trim().ifBlank { DEFAULT_PACK_ID }
        if (!packId.startsWith("user-slot-") && ImageModelManifest.find(packId) == null) {
            throw ImageOnDeviceException(400, "没有这个出图模型。", "unknown_pack")
        }
        return ImageGenRequest(
            prompt = prompt,
            negativePrompt = negative,
            size = size,
            steps = steps,
            cfg = cfg,
            seed = seed,
            packId = packId,
        )
    }
}
