package app.sepzok.runtime.studio

import org.json.JSONObject

/** Fail-closed tool concurrency classifier. Same table as toolSchedule.ts. */
object ToolSchedule {
    const val DEFAULT_MAX_PARALLEL = 4

    private val WRITE_TOOLS = setOf("write_file", "edit_file", "delete_file")

    data class PlannedCall(
        val name: String,
        val arguments: String = "{}",
        val index: Int = 0,
    )

    fun parseArgs(arguments: String?): JSONObject {
        val text = arguments?.trim().orEmpty()
        if (text.isEmpty()) return JSONObject()
        return try {
            JSONObject(text)
        } catch (_: Exception) {
            JSONObject()
        }
    }

    fun toolPath(arguments: String?): String? {
        val obj = parseArgs(arguments)
        for (key in listOf("path", "file", "filename")) {
            val value = obj.optString(key, "").trim()
            if (value.isNotEmpty()) return value
        }
        return null
    }

    fun isReadOnlyName(name: String): Boolean {
        if (name.startsWith("list_")) return true
        if (name.startsWith("read_")) return true
        if (name.startsWith("search_")) return true
        return name == "grep_file" ||
            name == "summarize_installed_app" ||
            name == "expand_direction_node"
    }

    fun isAlwaysExclusiveName(name: String): Boolean {
        if (name.startsWith("ensure_")) return true
        if (name.endsWith("_build")) return true
        return name == "set_meta" ||
            name == "check_preview" ||
            name == "run_tests" ||
            name == "finish" ||
            name == "ask_user" ||
            name == "interact_preview" ||
            name == "explore_readonly"
    }

    fun isConcurrencySafe(
        name: String,
        arguments: String? = "{}",
        studioMode: String? = null,
        inFlightPaths: Set<String> = emptySet(),
    ): Boolean {
        if (name.isEmpty()) return false
        if (isAlwaysExclusiveName(name)) return false
        if (isReadOnlyName(name)) return true
        if (name !in WRITE_TOOLS) return false
        val path = toolPath(arguments) ?: return false
        if (path in inFlightPaths) return false
        return true
    }

    fun planToolGroups(
        calls: List<PlannedCall>,
        studioMode: String? = null,
        maxParallel: Int = DEFAULT_MAX_PARALLEL,
    ): List<List<PlannedCall>> {
        val cap = maxParallel.coerceAtLeast(1)
        val groups = ArrayList<List<PlannedCall>>()
        var current = ArrayList<PlannedCall>()
        var inFlight = linkedSetOf<String>()

        fun flush() {
            if (current.isEmpty()) return
            groups.add(current)
            current = ArrayList()
            inFlight = linkedSetOf()
        }

        for (call in calls) {
            val canJoin =
                current.size < cap &&
                    isConcurrencySafe(call.name, call.arguments, studioMode, inFlight)
            if (!canJoin) {
                flush()
                val soloSafe = isConcurrencySafe(call.name, call.arguments, studioMode, inFlight)
                if (!soloSafe) {
                    groups.add(listOf(call))
                    continue
                }
            }
            current.add(call)
            toolPath(call.arguments)?.let { inFlight.add(it) }
            if (current.size >= cap) flush()
        }
        flush()
        return groups
    }
}
