package app.sepzok.runtime.studio

import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * Twin of src/lib/createGuide/directionTaxonomy — L0 app | game siblings.
 * Catalog ships as assets/studio/direction-taxonomy.json (generated).
 */
object StudioDirectionTaxonomy {
    data class Node(
        val id: String,
        val tree: String,
        val depth: Int,
        val parentId: String?,
        val labelZh: String,
        val labelEn: String,
    )

    private var loaded: List<Node>? = null
    private val sessionKids = linkedMapOf<String, MutableList<Node>>()
    private var sessionSeq = 0

    fun clearSession() {
        sessionKids.clear()
        sessionSeq = 0
    }

    private fun load(): List<Node> {
        loaded?.let { return it }
        val raw = loadCatalogJson() ?: return emptyList()
        val root =
            try {
                JSONObject(raw)
            } catch (_: Exception) {
                return emptyList()
            }
        val arr = root.optJSONArray("nodes") ?: return emptyList()
        val out = ArrayList<Node>(arr.length())
        for (i in 0 until arr.length()) {
            val row = arr.optJSONObject(i) ?: continue
            out.add(
                Node(
                    id = row.optString("id"),
                    tree = row.optString("tree"),
                    depth = row.optInt("depth"),
                    parentId =
                        if (row.isNull("parentId")) {
                            null
                        } else {
                            row.optString("parentId").trim().takeIf { it.isNotEmpty() && it != "null" }
                        },
                    labelZh = row.optString("labelZh"),
                    labelEn = row.optString("labelEn").ifBlank { row.optString("labelZh") },
                ),
            )
        }
        loaded = out
        return out
    }

    private fun loadCatalogJson(): String? {
        val loader = StudioDirectionTaxonomy::class.java.classLoader
        val stream =
            loader?.getResourceAsStream("studio/direction-taxonomy.json")
                ?: loader?.getResourceAsStream("assets/studio/direction-taxonomy.json")
        if (stream != null) return stream.bufferedReader().use { it.readText() }
        val candidates =
            listOf(
                File("src/test/resources/studio/direction-taxonomy.json"),
                File("src/main/assets/studio/direction-taxonomy.json"),
                File("apps/mobile-shell/android/app/src/test/resources/studio/direction-taxonomy.json"),
                File("apps/mobile-shell/android/app/src/main/assets/studio/direction-taxonomy.json"),
            )
        for (file in candidates) {
            if (file.isFile) return file.readText()
        }
        return null
    }

    private fun byId(): Map<String, Node> {
        val map = linkedMapOf<String, Node>()
        for (n in load()) map[n.id] = n
        for ((_, kids) in sessionKids) for (n in kids) map[n.id] = n
        return map
    }

    fun nodes(): List<Node> = load()

    fun children(parentId: String?): List<Node> = childrenOf(parentId)

    private fun childrenOf(parentId: String?): List<Node> {
        val fixed = load().filter { it.parentId == parentId }
        if (parentId == null) return fixed
        val extra = sessionKids[parentId].orEmpty()
        return if (extra.isEmpty()) fixed else fixed + extra
    }

    fun list(parentId: String?, tree: String?, limit: Int): String {
        val cap = limit.coerceIn(1, 200)
        val parent =
            if (parentId.isNullOrBlank()) {
                null
            } else {
                byId()[parentId] ?: return "未知方向词节点：$parentId"
            }
        var nodes = childrenOf(parent?.id)
        if (tree == "app" || tree == "game") {
            nodes = nodes.filter { it.tree == tree }
        }
        nodes = nodes.take(cap)
        val header =
            if (parent == null) {
                "L0 根（应用 | 游戏并列；游戏不是应用下层）："
            } else {
                "「${parent.labelZh}」下层："
            }
        val body =
            if (nodes.isEmpty()) {
                "（无）"
            } else {
                nodes.joinToString("\n") { n ->
                    "- ${n.id} · L${n.depth} · ${n.tree} · ${n.labelZh}"
                }
            }
        return "$header\n$body\n用这些标签当点子种子。禁止场合/感觉等六类零件。"
    }

    fun expand(parentId: String, labels: List<String>, limit: Int): String {
        val parent = byId()[parentId] ?: return "未知方向词节点：$parentId"
        val cap = limit.coerceIn(1, 40)
        if (labels.isEmpty()) {
            return list(parentId, null, cap)
        }
        val existing = sessionKids.getOrPut(parent.id) { mutableListOf() }
        val seen = existing.map { it.labelZh }.toMutableSet()
        for (label in labels) {
            val trimmed = label.trim()
            if (trimmed.isEmpty() || !seen.add(trimmed)) continue
            sessionSeq += 1
            existing.add(
                Node(
                    id = "session-${parent.tree}-d${parent.depth + 1}-$sessionSeq",
                    tree = parent.tree,
                    depth = parent.depth + 1,
                    parentId = parent.id,
                    labelZh = trimmed,
                    labelEn = trimmed,
                ),
            )
            if (existing.size >= cap) break
        }
        val nodes = childrenOf(parent.id).take(cap)
        val body =
            nodes.joinToString("\n") { n ->
                "- ${n.id} · L${n.depth} · ${n.tree} · ${n.labelZh}"
            }
        return "已在「${parent.labelZh}」下登记当次更低一层：\n$body\n当次种子，不进固定目录。仍禁止六类感觉零件。"
    }
}
