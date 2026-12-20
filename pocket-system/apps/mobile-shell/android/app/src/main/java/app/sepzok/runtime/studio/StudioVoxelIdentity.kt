package app.sepzok.runtime.studio

import org.json.JSONArray
import org.json.JSONObject

/** Twin of src/lib/voxel/identity.ts + overlayContract.ts + voxel preview gate. */
object StudioVoxelIdentity {
    const val META = "voxel.json"
    const val PVOX = "world.pvox"
    const val PACK = "official.voxel"

    private val COMMENT_BLOCK = Regex("/\\*[\\s\\S]*?\\*/")
    private val COMMENT_LINE = Regex("(^|[^:'\"])//[^\\n]*")
    private val OPEN_RE = Regex("""sepzok\.voxel\.(?:current|open)\s*\(""")
    private val MUTATE_RE = Regex("""\.(?:setRegion|placeStamp|fill|carve|generateRegion)\s*\(""")
    private val LOOK_AT_RE = Regex("""\.lookAt\s*\(""")

    fun isVoxelWorkspace(workspace: StudioWorkspace): Boolean {
        if (workspace.packId == PACK || workspace.workspaceTag == "voxel") return true
        if (workspace.hasFile(META) || workspace.hasFile(PVOX)) return true
        return requestsVoxelWorld(workspace.requestedCapabilitiesJson)
    }

    fun requestsVoxelWorld(json: String?): Boolean {
        if (json.isNullOrBlank()) return false
        return try {
            val trimmed = json.trim()
            val arr =
                if (trimmed.startsWith("[")) {
                    JSONArray(trimmed)
                } else {
                    JSONObject(trimmed).optJSONArray("requestedCapabilities") ?: return false
                }
            for (i in 0 until arr.length()) {
                val row = arr.optJSONObject(i) ?: continue
                val id = row.optString("connectionId")
                if (id != "sepzok-voxel" && id != "sepzap-voxel" && id != "pocket-voxel" && id != "zaoget-voxel") continue
                val caps = row.optJSONArray("capabilities") ?: continue
                for (j in 0 until caps.length()) {
                    if (caps.optString(j) == "world") return true
                }
            }
            false
        } catch (_: Exception) {
            false
        }
    }

    fun hasRealOverlay(workspace: StudioWorkspace): Boolean {
        for (path in workspace.workingSet.allPaths()) {
            if (path == META || path == PVOX) continue
            if (!path.endsWith(".html") && !path.endsWith(".css") && !path.endsWith(".js")) {
                continue
            }
            val body = workspace.file(path) ?: continue
            // Only the unchanged built-in script is part of the blank starter.
            if (path == "shared/records.js" && (body == StudioAgentHarness.starterRecords || body == StudioAgentHarness.recordsV2)) continue
            if (
                (path == "index.html" || path == "styles.css" || path == "main.js") &&
                    StudioEmptyStarter.isPrefabFile(path, body)
            ) {
                continue
            }
            return true
        }
        return false
    }

    fun stripJsComments(source: String): String =
        COMMENT_LINE.replace(COMMENT_BLOCK.replace(source, " "), "$1")

    fun overlaySourceBuildsWorld(source: String): Boolean {
        val text = stripJsComments(source)
        return OPEN_RE.containsMatchIn(text) &&
            MUTATE_RE.containsMatchIn(text) &&
            LOOK_AT_RE.containsMatchIn(text)
    }

    fun overlayBuildsWorld(workspace: StudioWorkspace): Boolean {
        val chunks = StringBuilder()
        for (path in workspace.workingSet.allPaths()) {
            if (path == META || path == PVOX) continue
            if (!path.endsWith(".html") && !path.endsWith(".js")) continue
            val body = workspace.file(path) ?: continue
            if (
                (path == "index.html" || path == "main.js") &&
                    StudioEmptyStarter.isPrefabFile(path, body)
            ) {
                continue
            }
            chunks.append(body).append('\n')
        }
        return overlaySourceBuildsWorld(chunks.toString())
    }

    /** Baked world.pvox with no overlay may skip the HTML runner. */
    fun allowsWorldOnlyPreview(workspace: StudioWorkspace): Boolean {
        if (!isVoxelWorkspace(workspace)) return false
        if (!workspace.hasFile(PVOX)) return false
        return !hasRealOverlay(workspace)
    }

    fun finishGate(workspace: StudioWorkspace): String? {
        if (!isVoxelWorkspace(workspace)) return null
        if (workspace.hasFile(PVOX)) return null
        if (overlayBuildsWorld(workspace)) return null
        return if (workspace.locale == "en") {
            "This is still the empty starter world. Overlay must current() then setRegion/placeStamp/fill the terrain and lookAt it, or write world.pvox. Do not ship a HUD on the empty starter world."
        } else {
            "还是空白起始世界。overlay 须 current() 后 setRegion/placeStamp/fill 自己改地形，再 lookAt 对准；或写入 world.pvox。不要只留 HUD 盖在空白世界上。"
        }
    }
}
