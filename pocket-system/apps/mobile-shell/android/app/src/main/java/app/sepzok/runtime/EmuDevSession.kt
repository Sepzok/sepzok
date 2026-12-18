package app.sepzok.runtime

import android.content.Context
import android.os.Build
import app.sepzok.plugin.DeviceEnvironment
import org.json.JSONObject
import java.io.File

/**
 * Debug + emulator only. Same off-repo session file the loopback script pushes
 * into filesDir, plus dev-llm.json. Release never reads them.
 */
object EmuDevSession {
    val FILE_NAME: String
        get() = BuildConfig.DEV_SESSION_FILE
    const val LLM_FILE_NAME = "dev-llm.json"

    fun isEmulator(
        product: String = Build.PRODUCT,
        hardware: String = Build.HARDWARE,
        model: String = Build.MODEL,
        fingerprint: String = Build.FINGERPRINT,
    ): Boolean {
        return DeviceEnvironment.isEmulator(product, hardware, model, fingerprint)
    }

    fun isDurableAccessToken(token: String): Boolean {
        val parts = token.split('.')
        return parts.size == 3 && parts.all { it.isNotEmpty() }
    }

    const val DURABLE_REFRESH_MIN_LENGTH = 32

    fun isDurableRefreshToken(token: String?): Boolean {
        val value = token?.trim().orEmpty()
        if (value.length < DURABLE_REFRESH_MIN_LENGTH) return false
        val lower = value.lowercase()
        return lower != "null" && lower != "undefined"
    }

    fun durableRefresh(token: String?): String? =
        token?.trim()?.takeIf { isDurableRefreshToken(it) }

    fun jsonRefreshToken(body: JSONObject): String? {
        if (!body.has("refreshToken") || body.isNull("refreshToken")) return null
        return durableRefresh(body.optString("refreshToken"))
    }

    fun parseFile(raw: String): Pair<String, String?>? {
        val obj =
            try {
                JSONObject(raw)
            } catch (_: Exception) {
                return null
            }
        val session = obj.optString("sessionToken", "").trim()
        if (!isDurableAccessToken(session)) return null
        val refresh = jsonRefreshToken(obj)
        return session to refresh
    }

    fun sessionFile(context: Context): File = File(context.filesDir, FILE_NAME)

    fun read(
        context: Context,
        debug: Boolean,
        emulator: Boolean = isEmulator(),
    ): JSONObject = readFile(sessionFile(context), debug, emulator)

    fun readFile(
        file: File,
        debug: Boolean,
        emulator: Boolean,
    ): JSONObject {
        if (!debug || !emulator) return disabled()
        if (!file.isFile) return missing()
        val parsed = parseFile(file.readText()) ?: return missing()
        val body = JSONObject().put("sessionToken", parsed.first)
        if (parsed.second != null) body.put("refreshToken", parsed.second)
        return ok(body)
    }

    fun write(
        context: Context,
        debug: Boolean,
        sessionToken: String,
        refreshToken: String?,
        emulator: Boolean = isEmulator(),
    ): JSONObject = writeFile(sessionFile(context), debug, emulator, sessionToken, refreshToken)

    fun sessionTokenSub(token: String): String {
        val parts = token.split('.')
        if (parts.size < 2) return ""
        return try {
            var raw = parts[1].replace('-', '+').replace('_', '/')
            val pad = (4 - raw.length % 4) % 4
            raw += "=".repeat(pad)
            val json = String(java.util.Base64.getDecoder().decode(raw), Charsets.UTF_8)
            val obj = JSONObject(json)
            obj.optString("sub").ifEmpty { obj.optString("uid") }
        } catch (_: Exception) {
            ""
        }
    }

    fun tokensDifferentUser(left: String, right: String): Boolean {
        val a = sessionTokenSub(left)
        val b = sessionTokenSub(right)
        return a.isNotEmpty() && b.isNotEmpty() && a != b
    }

    fun writeFile(
        file: File,
        debug: Boolean,
        emulator: Boolean,
        sessionToken: String,
        refreshToken: String?,
    ): JSONObject {
        if (!debug || !emulator) return disabled()
        val session = sessionToken.trim()
        if (!isDurableAccessToken(session)) {
            return JSONObject()
                .put("ok", false)
                .put("status", 400)
                .put("body", JSONObject().put("error", "invalid"))
        }
        val previous = if (file.isFile) parseFile(file.readText()) else null
        if (previous != null && tokensDifferentUser(previous.first, session)) {
            return ok(JSONObject().put("hasToken", true).put("skipped", "different_user"))
        }
        val obj = JSONObject().put("sessionToken", session)
        val refresh = durableRefresh(refreshToken) ?: previous?.second
        if (refresh != null) obj.put("refreshToken", refresh)
        file.parentFile?.mkdirs()
        file.writeText("${obj}\n")
        return ok(JSONObject().put("hasToken", true))
    }

    fun clear(
        context: Context,
        debug: Boolean,
        emulator: Boolean = isEmulator(),
    ): JSONObject = clearFile(sessionFile(context), debug, emulator)

    fun clearFile(
        file: File,
        debug: Boolean,
        emulator: Boolean,
    ): JSONObject {
        if (!debug || !emulator) return disabled()
        if (file.isFile) file.delete()
        return ok(JSONObject().put("hasToken", false))
    }

    fun llmFile(context: Context): File = File(context.filesDir, LLM_FILE_NAME)

    fun readLlm(
        context: Context,
        debug: Boolean,
        emulator: Boolean = isEmulator(),
    ): JSONObject = readLlmFile(llmFile(context), debug, emulator)

    fun isUsableLlmApiKey(apiKey: String): Boolean {
        val key = apiKey.trim()
        if (key.length < 20) return false
        return !Regex("your-key|placeholder|changeme", RegexOption.IGNORE_CASE).containsMatchIn(key)
    }

    fun parseLlmFile(raw: String): JSONObject? {
        val obj =
            try {
                JSONObject(raw)
            } catch (_: Exception) {
                return null
            }
        val apiKey = obj.optString("apiKey", "").trim()
        val baseUrl = obj.optString("baseUrl", "").trim().trimEnd('/')
        val model = obj.optString("model", "").trim()
        if (!isUsableLlmApiKey(apiKey) || baseUrl.isEmpty()) return null
        val body = JSONObject().put("apiKey", apiKey).put("baseUrl", baseUrl)
        if (model.isNotEmpty()) body.put("model", model)
        return body
    }

    fun readLlmFile(
        file: File,
        debug: Boolean,
        emulator: Boolean,
    ): JSONObject {
        if (!debug || !emulator) return disabled()
        if (!file.isFile) return missing()
        val body = parseLlmFile(file.readText()) ?: return missing()
        return ok(body)
    }

    private fun ok(body: JSONObject) =
        JSONObject().put("ok", true).put("status", 200).put("body", body)

    private fun missing() =
        JSONObject()
            .put("ok", false)
            .put("status", 404)
            .put("body", JSONObject().put("error", "missing"))

    private fun disabled() =
        JSONObject()
            .put("ok", false)
            .put("status", 404)
            .put("body", JSONObject().put("error", "disabled"))
}
