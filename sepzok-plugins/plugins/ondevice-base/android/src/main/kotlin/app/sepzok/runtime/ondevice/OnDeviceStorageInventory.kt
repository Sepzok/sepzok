package app.sepzok.runtime.ondevice

import app.sepzok.plugin.AssetKitBridge
import app.sepzok.plugin.ToolModelBridge
import app.sepzok.plugin.ImageEngine
import app.sepzok.plugin.OrtEngine
import app.sepzok.plugin.ChatEngine
import app.sepzok.plugin.SpeechEngine
import java.io.File
import org.json.JSONArray
import org.json.JSONObject

/**
 * Occupancy walk for Settings 存储与内存.
 * Separate from [OnDeviceShareContract.listCatalog]: image model packs live
 * under ondevice-image-packs and must not be added to the player-share catalog.
 */
object OnDeviceStorageInventory {
    const val KIND_LLM_PACK = "llm-pack"
    const val KIND_SPEECH_PACK = "speech-pack"
    const val KIND_SPEECH_ENGINE = "speech-engine"
    const val KIND_EMOTION_ENGINE = "emotion-engine"
    const val KIND_IMAGE_PACK = "image-pack"
    const val KIND_IMAGE_ENGINE = "image-engine"
    const val KIND_OCR_PACK = "ocr-pack"
    const val KIND_OCR_ENGINE = "ocr-engine"
    const val KIND_DETECT_PACK = "detect-pack"
    const val KIND_DECISION_PACK = "decision-pack"
    const val KIND_LLM_ENGINE = "llm-engine"
    const val KIND_NEEDLE_ENGINE = "needle-engine"
    const val KIND_ASSET_KIT_CORE = "asset-kit-core"

    /** Same id as the asset-kit plugin pack, so leftover files stay visible after the plugin is removed. */
    const val ASSET_KIT_PACK_ID = "webgl-core-ondevice"
    const val EMOTION_ENGINE_PACK_ID = "speech-emotion-engine-ondevice"

    data class Item(val kind: String, val id: String, val bytes: Long)

    fun listItems(filesDir: File): List<Item> {
        val out = mutableListOf<Item>()
        addChildren(filesDir, "ondevice-models", KIND_LLM_PACK, out)
        addSpeechPacks(filesDir, out)
        addEngine(filesDir, "speech-engine", SpeechEngine.PACK_ID, KIND_SPEECH_ENGINE, out)
        addChildren(filesDir, "ondevice-image-packs", KIND_IMAGE_PACK, out)
        addEngine(filesDir, "image-engine", ImageEngine.PACK_ID, KIND_IMAGE_ENGINE, out)
        addChildren(filesDir, "ondevice-ocr-packs", KIND_OCR_PACK, out)
        addEngine(filesDir, "ocr-engine", OrtEngine.PACK_ID, KIND_OCR_ENGINE, out)
        addChildren(filesDir, "ondevice-detect-packs", KIND_DETECT_PACK, out)
        addChildren(filesDir, "ondevice-laya-packs", KIND_DECISION_PACK, out)
        addEngine(filesDir, "llm-engine", ChatEngine.PACK_ID, KIND_LLM_ENGINE, out)
        addEngine(filesDir, "needle-engine", ToolModelBridge.PACK_ID, KIND_NEEDLE_ENGINE, out)
        addEngine(filesDir, AssetKitBridge.INSTALL_PARENT, ASSET_KIT_PACK_ID, KIND_ASSET_KIT_CORE, out)
        return out.filter { it.bytes > 0 }
    }

    fun toJson(items: List<Item>): JSONObject {
        val arr = JSONArray()
        for (item in items) {
            arr.put(
                JSONObject()
                    .put("kind", item.kind)
                    .put("id", item.id)
                    .put("bytes", item.bytes),
            )
        }
        return JSONObject().put("items", arr)
    }

    private fun addSpeechPacks(filesDir: File, out: MutableList<Item>) {
        for (dir in installedChildren(File(filesDir, "speech-packs"))) {
            val kind =
                if (dir.name == EMOTION_ENGINE_PACK_ID) KIND_EMOTION_ENGINE else KIND_SPEECH_PACK
            val bytes = dirBytes(dir)
            if (bytes > 0) out.add(Item(kind, dir.name, bytes))
        }
    }

    private fun addChildren(
        filesDir: File,
        parentRel: String,
        kind: String,
        out: MutableList<Item>,
    ) {
        for (dir in installedChildren(File(filesDir, parentRel))) {
            val bytes = dirBytes(dir)
            if (bytes > 0) out.add(Item(kind, dir.name, bytes))
        }
    }

    private fun addEngine(
        filesDir: File,
        parentRel: String,
        packId: String,
        kind: String,
        out: MutableList<Item>,
    ) {
        var sum = 0L
        for (dir in installedChildren(File(filesDir, parentRel))) {
            sum += dirBytes(dir)
        }
        if (sum > 0) out.add(Item(kind, packId, sum))
    }

    internal fun installedChildren(parent: File): List<File> {
        if (!parent.isDirectory) return emptyList()
        return parent.listFiles()?.filter { dir ->
            dir.isDirectory &&
                !dir.name.endsWith(".download") &&
                !dir.name.endsWith(".share-import") &&
                File(dir, ".installed").isFile
        }.orEmpty()
    }

    internal fun dirBytes(dir: File): Long {
        if (!dir.isDirectory) return 0L
        var sum = 0L
        dir.walkTopDown().forEach { file ->
            if (file.isFile && file.name != ".installed") sum += file.length()
        }
        return sum
    }
}
