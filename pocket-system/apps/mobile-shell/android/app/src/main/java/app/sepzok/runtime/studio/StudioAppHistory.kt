package app.sepzok.runtime.studio

import java.io.File
import org.json.JSONArray
import org.json.JSONObject

object StudioAppHistory {
    const val LIVE_ID = "live"
    const val SEARCH_DEFAULT = 8
    const val READ_DEFAULT = 12
    const val SNIPPET_MAX = 160
    const val READ_CHAR_MAX = 2_000

    fun search(lookup: StudioHistoryLookup, query: String, limit: Int): String {
        val appId = lookup.appId.trim()
        if (appId.isEmpty()) throw IllegalStateException("缺少当前应用")
        val cap = if (limit > 0) minOf(20, limit) else SEARCH_DEFAULT
        val live = loadLive(lookup.filesDir, appId)
        val mine = loadSessions(lookup.filesDir, appId)
        val sessions = JSONArray()
        sessions.put(
            JSONObject()
                .put("sessionId", LIVE_ID)
                .put("title", "当前对话")
                .put("source", "live")
                .put("messages", live.length()),
        )
        for (i in 0 until mine.length()) {
            val s = mine.getJSONObject(i)
            sessions.put(
                JSONObject()
                    .put("sessionId", s.getString("id"))
                    .put("title", s.optString("title").ifBlank { s.getString("id") })
                    .put("source", "archived")
                    .put("messages", s.getJSONArray("rows").length())
                    .put("updatedAt", s.optLong("updatedAt")),
            )
        }
        val hits = JSONArray()
        val q = query.trim()
        if (q.isEmpty()) {
            for (i in live.length() - 1 downTo 0) {
                if (hits.length() >= cap) break
                val row = live.getJSONObject(i)
                if (row.optString("role") != "user") continue
                hits.put(hit("live", LIVE_ID, "当前对话", i, row))
            }
            reverseArray(hits)
        } else {
            collectHits(hits, live, q, "live", LIVE_ID, "当前对话", cap)
            for (i in 0 until mine.length()) {
                if (hits.length() >= cap) break
                val s = mine.getJSONObject(i)
                collectHits(
                    hits,
                    s.getJSONArray("rows"),
                    q,
                    "archived",
                    s.getString("id"),
                    s.optString("title").ifBlank { s.getString("id") },
                    cap,
                )
            }
        }
        return JSONObject()
            .put("appId", appId)
            .put("count", hits.length())
            .put("hits", hits)
            .put("sessions", sessions)
            .put(
                "note",
                if (q.isEmpty()) {
                    "未给 query：列出本应用会话 + 当前对话最近用户句。需要某段全文时 read_app_history。"
                } else {
                    "摘要仅供检索。需要某段全文时 read_app_history(sessionId, offset)。只查当前应用。"
                },
            )
            .toString(2)
    }

    fun read(lookup: StudioHistoryLookup, sessionIdRaw: String, offsetRaw: Int, limitRaw: Int): String {
        val appId = lookup.appId.trim()
        if (appId.isEmpty()) throw IllegalStateException("缺少当前应用")
        val sessionId = sessionIdRaw.trim().ifEmpty { LIVE_ID }
        val offset = if (offsetRaw > 0) offsetRaw else 0
        val limit = if (limitRaw > 0) minOf(40, limitRaw) else READ_DEFAULT
        val rows: JSONArray
        val title: String
        val source: String
        if (sessionId == LIVE_ID) {
            rows = loadLive(lookup.filesDir, appId)
            title = "当前对话"
            source = "live"
        } else {
            val found = loadSessions(lookup.filesDir, appId).let { all ->
                (0 until all.length())
                    .map { all.getJSONObject(it) }
                    .firstOrNull { it.getString("id") == sessionId }
            } ?: throw IllegalStateException("会话不存在或不属于当前应用：$sessionId")
            rows = found.getJSONArray("rows")
            title = found.optString("title").ifBlank { found.getString("id") }
            source = "archived"
        }
        val messages = JSONArray()
        var i = offset
        val end = minOf(rows.length(), offset + limit)
        while (i < end) {
            val row = rows.getJSONObject(i)
            messages.put(
                JSONObject()
                    .put("index", i)
                    .put("role", row.optString("role"))
                    .put("content", clip(row.optString("content"), READ_CHAR_MAX)),
            )
            i += 1
        }
        return JSONObject()
            .put("appId", appId)
            .put("sessionId", sessionId)
            .put("title", title)
            .put("source", source)
            .put("total", rows.length())
            .put("offset", offset)
            .put("messages", messages)
            .toString(2)
    }

    private fun loadLive(filesDir: File, appId: String): JSONArray {
        val file = StudioAppDisk.appChatFile(filesDir, appId) ?: return JSONArray()
        if (!file.isFile) return JSONArray()
        val out = JSONArray()
        file.useLines { lines ->
            for (line in lines) {
                val row = parseRow(line) ?: continue
                out.put(row)
            }
        }
        return out
    }

    private fun loadSessions(filesDir: File, appId: String): JSONArray {
        val dir = StudioAppDisk.harnessSessionsDir(filesDir)
        val kids = dir.listFiles() ?: return JSONArray()
        val list = ArrayList<JSONObject>()
        for (child in kids) {
            if (!child.isFile || !child.name.endsWith(".json")) continue
            val raw =
                try {
                    JSONObject(child.readText())
                } catch (_: Exception) {
                    continue
                }
            if (raw.optString("appId") != appId) continue
            val id = raw.optString("id").trim()
            if (id.isEmpty()) continue
            val rows = rowsFromSession(raw)
            list.add(
                JSONObject()
                    .put("id", id)
                    .put("title", raw.optString("title"))
                    .put("updatedAt", raw.optLong("updatedAt"))
                    .put("rows", rows),
            )
        }
        list.sortByDescending { it.optLong("updatedAt") }
        val out = JSONArray()
        for (item in list) out.put(item)
        return out
    }

    private fun rowsFromSession(raw: JSONObject): JSONArray {
        val transcript = raw.optJSONArray("transcript")
        if (transcript != null && transcript.length() > 0) {
            val fromTranscript = JSONArray()
            for (i in 0 until transcript.length()) {
                val row = parseRow(transcript.opt(i)) ?: continue
                fromTranscript.put(row)
            }
            if (fromTranscript.length() > 0) return fromTranscript
        }
        val messages = raw.optJSONArray("messages") ?: return JSONArray()
        val out = JSONArray()
        for (i in 0 until messages.length()) {
            val row = parseRow(messages.opt(i)) ?: continue
            out.put(row)
        }
        return out
    }

    private fun parseRow(raw: Any?): JSONObject? {
        val obj =
            when (raw) {
                is JSONObject -> raw
                is String -> {
                    val text = raw.trim()
                    if (text.isEmpty() || !text.startsWith("{")) return null
                    try {
                        JSONObject(text)
                    } catch (_: Exception) {
                        return null
                    }
                }
                else -> return null
            }
        val role = obj.optString("role")
        if (role != "user" && role != "assistant") return null
        val kind = obj.optString("kind")
        if (kind.isNotEmpty() && kind != "chat") return null
        val content = flattenContent(obj.opt("content")).trim()
        if (content.isEmpty()) return null
        return JSONObject().put("role", role).put("content", content)
    }

    private fun flattenContent(raw: Any?): String {
        return when (raw) {
            is String -> raw
            is JSONArray -> {
                val parts = ArrayList<String>()
                for (i in 0 until raw.length()) {
                    val item = raw.opt(i)
                    if (item is String) {
                        parts.add(item)
                    } else if (item is JSONObject && item.optString("type") == "text") {
                        parts.add(item.optString("text"))
                    }
                }
                parts.joinToString("")
            }
            else -> ""
        }
    }

    private fun collectHits(
        hits: JSONArray,
        rows: JSONArray,
        query: String,
        source: String,
        sessionId: String,
        title: String,
        cap: Int,
    ) {
        val needle = query.lowercase()
        for (i in 0 until rows.length()) {
            if (hits.length() >= cap) return
            val row = rows.getJSONObject(i)
            if (!row.optString("content").lowercase().contains(needle)) continue
            hits.put(hit(source, sessionId, title, i, row))
        }
    }

    private fun hit(
        source: String,
        sessionId: String,
        title: String,
        index: Int,
        row: JSONObject,
    ): JSONObject {
        return JSONObject()
            .put("source", source)
            .put("sessionId", sessionId)
            .put("title", title)
            .put("messageIndex", index)
            .put("role", row.optString("role"))
            .put("snippet", clip(row.optString("content"), SNIPPET_MAX))
    }

    private fun clip(text: String, max: Int): String {
        val one = text.replace(Regex("\\s+"), " ").trim()
        if (one.isEmpty()) return ""
        return if (one.length > max) one.substring(0, max) + "…" else one
    }

    private fun reverseArray(arr: JSONArray) {
        val items = ArrayList<Any?>()
        for (i in 0 until arr.length()) items.add(arr.opt(i))
        items.reverse()
        for (i in 0 until arr.length()) arr.put(i, items[i])
    }
}
