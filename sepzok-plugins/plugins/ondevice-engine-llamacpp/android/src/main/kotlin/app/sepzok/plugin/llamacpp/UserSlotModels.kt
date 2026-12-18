package app.sepzok.plugin.llamacpp

import app.sepzok.runtime.llm.LlmModelManifest
import app.sepzok.runtime.llm.LlmOnDeviceException
import app.sepzok.runtime.ondevice.UserSlotArch
import kotlin.math.max

/** Architectures this chat engine can import. The kernel does not keep the list. */
object UserSlotModels {
    private val text =
        setOf(
            "qwen35",
            "qwen2",
            "qwen3",
            "qwen2vl",
            "llama",
            "gemma3",
            "gemma",
            "minicpm",
            "phi3",
            "smollm",
        )
    private val vision = setOf("qwen35", "qwen2vl", "gemma3")

    fun install() {
        UserSlotArch.text = { it in text }
        UserSlotArch.vision = { it in vision }
        UserSlotArch.promptProfile = { arch ->
            when {
                arch.startsWith("qwen35") -> "qwen35"
                arch.startsWith("minicpm") -> "minicpm5"
                else -> "user-slot"
            }
        }
        UserSlotArch.context = { ram, visionOn ->
            val template =
                LlmModelManifest.ENTRIES.firstOrNull { it.userSlotContext }
                    ?: throw LlmOnDeviceException(501, "还没有对话引擎", "engine_not_installed")
            val nCtx = LlmModelManifest.nCtxFor(ram, template.id)
            if (visionOn) max(nCtx, 512) else nCtx
        }
    }
}
