package app.sepzok.runtime.lan

import java.net.HttpURLConnection
import java.net.URL
import java.nio.charset.StandardCharsets
import org.json.JSONArray
import org.json.JSONObject

/**
 * Allowlisted session.data verbs → loopback dsh-session-data HTTP.
 * Mirrors TS sessionDataVerb.ts (same reject set / id rules).
 */
object SessionDataHttp {
    const val BASE = "http://127.0.0.1:4531"
    const val GROUP_READ = "base.group_session_read"
    const val GROUP_WRITE = "base.group_session_write"

    private val READ = setOf("search", "read", "listSpaces")
    private val WRITE = setOf("create", "write", "unlink", "ensureIdentity")
    private val REJECTED =
        setOf(
            "modules.install",
            "modules.uninstall",
            "tasks.start",
            "tasks.stop",
            "views.write",
            "menus.write",
        )

    data class SpaceRow(val id: String, val name: String)

    /** Owner-side space list (never returned wholesale to peers). */
    fun listSpaceRows(): List<SpaceRow> {
        val env = getJson("/v1/spaces", emptyMap())
        if (!env.optBoolean("ok", false)) return emptyList()
        val body = env.optJSONObject("body") ?: return emptyList()
        val arr = body.optJSONArray("spaces") ?: return emptyList()
        val out = ArrayList<SpaceRow>()
        for (i in 0 until arr.length()) {
            val row = arr.optJSONObject(i) ?: continue
            val id = row.optString("id", "").trim()
            if (id.isEmpty()) continue
            val name =
                row.optString("name", "").trim().ifEmpty {
                    row.optString("title", id).trim().ifEmpty { id }
                }
            out.add(SpaceRow(id, name))
        }
        return out
    }

    fun probeHealth(requireRecordV1: Boolean = false): Boolean {
        return try {
            val conn = (URL("$BASE/health").openConnection() as HttpURLConnection)
            conn.requestMethod = "GET"
            conn.connectTimeout = 800
            conn.readTimeout = 800
            conn.connect()
            if (conn.responseCode !in 200..299) return false
            val text = conn.inputStream.bufferedReader().use { it.readText() }
            val obj = JSONObject(text)
            obj.optBoolean("ok", false) && obj.optString("apiVersion", "") == "0.2" &&
                (!requireRecordV1 || obj.opt("recordContractVersion") == 1)
        } catch (_: Exception) {
            false
        }
    }

    fun dispatch(method: String, body: JSONObject): JSONObject {
        val modern = body.optInt("recordContractVersion")==1 || body.has("ifRevision")
        val prefix = if(modern) "/v1/records-v1/models" else "/v1/models"
        val condition = if(modern) "?ifRevision="+enc(body.optString("ifRevision","")) else ""
        val verb = method.trim()
        if (verb in REJECTED || verb.contains('/')) {
            return fail(403, "verb_rejected", "不允许的操作")
        }
        if (verb !in READ && verb !in WRITE) {
            return fail(400, "verb_unknown", "未知操作")
        }
        val allowWrite = body.optBoolean("allowWrite", false)
        if (verb in WRITE && verb != "ensureIdentity" && !allowWrite) {
            return fail(403, "write_denied", "没有修改授权")
        }
        val callerId = body.optString("callerId", "").trim()
        val callerName = body.optString("callerName", callerId).trim().ifEmpty { callerId }
        val headerName = headerName(callerName, callerId)
        try {
            assertSafeId(callerId, "调用方")
            if (callerId == "admin") return fail(403, "bad_caller", "调用方不能是管理员身份")
        } catch (e: IllegalArgumentException) {
            return fail(400, "bad_id", e.message ?: "不合法")
        }

        return try {
            when (verb) {
                "listSpaces" -> getJson("/v1/spaces", emptyMap())
                "ensureIdentity" -> {
                    val spaceId = body.optString("spaceId", "").trim()
                    assertSafeId(spaceId, "空间")
                    val groups =
                        JSONArray().put(GROUP_READ).apply {
                            if (allowWrite) put(GROUP_WRITE)
                        }
                    postJson(
                        "/v1/users/ensure",
                        mapOf(
                            "x-space-id" to spaceId,
                            "x-user-id" to "admin",
                            "x-user-name" to "admin",
                        ),
                        JSONObject()
                            .put("id", callerId)
                            .put("name", callerName)
                            .put("groupIds", groups)
                            .put("preserveWriteGroup", !allowWrite),
                    )
                }
                "search" -> {
                    val spaceId = body.optString("spaceId", "").trim()
                    val model = body.optString("model", "").trim()
                    assertSafeId(spaceId, "空间")
                    assertSafeId(model, "模型")
                    val q = linkedMapOf<String, String>()
                    if (!body.isNull("domain")) {
                        val domain=body.get("domain")
                        q["domain"]=when(domain) {
                            is JSONArray -> domain.toString()
                            is JSONObject -> JSONArray().apply {
                                for(key in domain.keys()) put(JSONArray().put(key).put("=").put(domain.get(key)))
                            }.toString()
                            else -> return fail(400,"store_schema_mismatch","查询条件无效")
                        }
                    }
                    if (body.has("limit")) q["limit"] = if(modern) body.get("limit").toString() else body.optInt("limit", 80).toString()
                    if (body.has("offset")) q["offset"] = if(modern) body.get("offset").toString() else body.optInt("offset", 0).toString()
                    getJson(
                        "$prefix/${enc(model)}/search",
                        mapOf(
                            "x-space-id" to spaceId,
                            "x-user-id" to callerId,
                            "x-user-name" to headerName,
                        ),
                        q,
                    )
                }
                "read" -> {
                    val spaceId = body.optString("spaceId", "").trim()
                    val model = body.optString("model", "").trim()
                    val id = body.optString("id", "").trim()
                    assertSafeId(spaceId, "空间")
                    assertSafeId(model, "模型")
                    assertSafeId(id, "记录")
                    getJson(
                        "$prefix/${enc(model)}/records/${enc(id)}",
                        mapOf(
                            "x-space-id" to spaceId,
                            "x-user-id" to callerId,
                            "x-user-name" to headerName,
                        ),
                    )
                }
                "create" -> {
                    val spaceId = body.optString("spaceId", "").trim()
                    val model = body.optString("model", "").trim()
                    assertSafeId(spaceId, "空间")
                    assertSafeId(model, "模型")
                    val values = body.optJSONObject("values") ?: JSONObject()
                    postJson(
                        "$prefix/${enc(model)}/records",
                        mapOf(
                            "x-space-id" to spaceId,
                            "x-user-id" to callerId,
                            "x-user-name" to headerName,
                        ),
                        values,
                    )
                }
                "write" -> {
                    val spaceId = body.optString("spaceId", "").trim()
                    val model = body.optString("model", "").trim()
                    val id = body.optString("id", "").trim()
                    assertSafeId(spaceId, "空间")
                    assertSafeId(model, "模型")
                    assertSafeId(id, "记录")
                    val values = body.optJSONObject("values") ?: JSONObject()
                    patchJson(
                        "$prefix/${enc(model)}/records/${enc(id)}$condition",
                        mapOf(
                            "x-space-id" to spaceId,
                            "x-user-id" to callerId,
                            "x-user-name" to headerName,
                        ),
                        values,
                    )
                }
                "unlink" -> {
                    val spaceId = body.optString("spaceId", "").trim()
                    val model = body.optString("model", "").trim()
                    val id = body.optString("id", "").trim()
                    assertSafeId(spaceId, "空间")
                    assertSafeId(model, "模型")
                    assertSafeId(id, "记录")
                    deleteJson(
                        "$prefix/${enc(model)}/records/${enc(id)}$condition",
                        mapOf(
                            "x-space-id" to spaceId,
                            "x-user-id" to callerId,
                            "x-user-name" to headerName,
                        ),
                    )
                }
                else -> fail(400, "verb_unknown", "未知操作")
            }
        } catch (e: IllegalArgumentException) {
            fail(400, "bad_id", e.message ?: "不合法")
        } catch (e: Exception) {
            fail(502, "session_data_unreachable", e.message ?: "unreachable")
        }
    }

    /** Align with TS sessionDataHeaderName — Fetch ByteString / HTTP header safety. */
    internal fun headerName(name: String, fallbackId: String): String {
        val id = fallbackId.trim().ifEmpty { "caller" }
        val n = name.trim()
        if (n.isEmpty()) return id
        for (ch in n) {
            if (ch.code > 255) return id
        }
        return n
    }

    private fun assertSafeId(value: String, label: String) {
        if (value.isEmpty()) throw IllegalArgumentException("$label 不能为空")
        if (value.contains('/') || value.contains('\\') || value.contains("..") || value.contains('\u0000')) {
            throw IllegalArgumentException("$label 不合法")
        }
    }

    private fun enc(s: String): String = java.net.URLEncoder.encode(s, "UTF-8")

    private fun fail(status: Int, code: String, error: String): JSONObject =
        JSONObject()
            .put("ok", false)
            .put("status", status)
            .put("body", JSONObject().put("error", error).put("code", code))

    private fun wrap(status: Int, body: JSONObject): JSONObject =
        JSONObject()
            .put("ok", status in 200..299)
            .put("status", status)
            .put("body", body)

    private fun getJson(
        path: String,
        headers: Map<String, String>,
        query: Map<String, String> = emptyMap(),
    ): JSONObject {
        val sb = StringBuilder(BASE).append(path)
        if (query.isNotEmpty()) {
            sb.append('?')
            sb.append(
                query.entries.joinToString("&") {
                    "${enc(it.key)}=${enc(it.value)}"
                },
            )
        }
        val conn = (URL(sb.toString()).openConnection() as HttpURLConnection)
        conn.requestMethod = "GET"
        conn.connectTimeout = 5000
        conn.readTimeout = 15000
        for ((k, v) in headers) conn.setRequestProperty(k, v)
        return readConn(conn)
    }

    private fun postJson(path: String, headers: Map<String, String>, body: JSONObject): JSONObject =
        writeJson("POST", path, headers, body)

    private fun patchJson(path: String, headers: Map<String, String>, body: JSONObject): JSONObject =
        writeJson("PATCH", path, headers, body)

    private fun deleteJson(path: String, headers: Map<String, String>): JSONObject {
        val conn = (URL("$BASE$path").openConnection() as HttpURLConnection)
        conn.requestMethod = "DELETE"
        conn.connectTimeout = 5000
        conn.readTimeout = 15000
        for ((k, v) in headers) conn.setRequestProperty(k, v)
        return readConn(conn)
    }

    private fun writeJson(
        method: String,
        path: String,
        headers: Map<String, String>,
        body: JSONObject,
    ): JSONObject {
        val conn = (URL("$BASE$path").openConnection() as HttpURLConnection)
        conn.requestMethod = method
        conn.doOutput = true
        conn.connectTimeout = 5000
        conn.readTimeout = 15000
        conn.setRequestProperty("content-type", "application/json")
        for ((k, v) in headers) conn.setRequestProperty(k, v)
        conn.outputStream.use { os ->
            os.write(body.toString().toByteArray(StandardCharsets.UTF_8))
        }
        return readConn(conn)
    }

    private fun readConn(conn: HttpURLConnection): JSONObject {
        val code = conn.responseCode
        val stream =
            if (code in 200..299) conn.inputStream else (conn.errorStream ?: conn.inputStream)
        val text = stream?.bufferedReader()?.use { it.readText() } ?: "{}"
        val body =
            try {
                JSONObject(text)
            } catch (_: Exception) {
                JSONObject().put("raw", text)
            }
        return wrap(code, body)
    }
}
