package app.sepzok.plugin.deepseek

import app.sepzok.plugin.GatewayPreset
import app.sepzok.plugin.HostContext
import app.sepzok.plugin.VisionPreset

object DeepSeekPresetPlugin {
    private const val BASE_URL = "https://api.deepseek.com/v1"
    private const val DEFAULT_MODEL = "deepseek-flash"

    fun install() {
        GatewayPreset.baseUrl = { BASE_URL }
        GatewayPreset.defaultModel = { DEFAULT_MODEL }
        VisionPreset.decide = { model ->
            val lower = model.lowercase()
            if (!lower.startsWith("deepseek-")) {
                null
            } else {
                lower.startsWith(DEFAULT_MODEL) ||
                    lower == "deepseek-v4-flash" ||
                    lower == "deepseek-v4-flash-vision-exp"
            }
        }
    }

    fun register(@Suppress("UNUSED_PARAMETER") host: HostContext) {
        install()
    }
}
