package app.sepzok.plugin.compositioninput

import android.content.Context
import java.io.File
import java.security.MessageDigest
import java.util.UUID
import org.json.JSONArray
import org.json.JSONObject

/** Claimed light-app keyboards the system IME hosts. Multiple apps can claim;
 * one is current. Each app keeps its own document file. */
object SpeechImeKeyboardStore {
    private const val KEY_APPS = "claimedApps"
    private const val KEY_CURRENT = "currentKeyboardAppId"
    private const val KEY_LEGACY_APP_ID = "claimedAppId"
    private const val KEY_HEIGHT = "keyboardHeightPx"
    private const val KEY_HEIGHTS = "keyboardHeights"
    private const val KEY_TOKEN = "imeBridgeToken"
    private const val DOC_NAME_DIR = "ime-keyboards"
    private const val LEGACY_DOC_DIR = "ime-keyboard"
    private const val LEGACY_DOC_NAME = "document.html"
    const val DOC_MAX_CHARS = 1_500_000
    const val HEIGHT_DEFAULT = 280
    const val HEIGHT_MIN = 160
    const val HEIGHT_MAX = 640
    private const val TITLE_MAX = 60

    data class Claim(val appId: String, val title: String)

    /** Empty current = built-in dictation. `__qwerty__` is the built-in letter pad. */
    const val BUILTIN_APP_ID = ""
    const val BUILTIN_APP_ID_ALIAS = "__builtin__"
    const val QWERTY_APP_ID = "__qwerty__"

    /** Tap-to-cycle order while the IME is showing: dictation, QWERTY, then claims. */
    fun cycleOrder(claimIds: Collection<String>): List<String> {
        val claimed =
            claimIds
                .map { it.trim() }
                .filter { it.isNotEmpty() && !isHostKeyboardId(it) }
                .distinct()
        return listOf(BUILTIN_APP_ID, QWERTY_APP_ID) + claimed
    }

    fun nextAfterCycle(current: String, claimIds: Collection<String>): String {
        val order = cycleOrder(claimIds)
        val id = normalizeKeyboardAppId(current)
        val index = order.indexOf(id)
        if (index < 0) return order.first()
        return order[(index + 1) % order.size]
    }

    fun isHostKeyboardId(appId: String): Boolean {
        val id = normalizeKeyboardAppId(appId)
        return id == BUILTIN_APP_ID || id == QWERTY_APP_ID
    }

    fun normalizeKeyboardAppId(appId: String): String {
        val id = appId.trim()
        return when {
            id.isEmpty() || id == BUILTIN_APP_ID_ALIAS -> BUILTIN_APP_ID
            id == QWERTY_APP_ID -> QWERTY_APP_ID
            else -> id
        }
    }

    /** Stored current stays a host keyboard unless it still names a claimed document. */
    fun resolveCurrentAppId(
        stored: String,
        claimIds: Collection<String>,
        documentExists: (String) -> Boolean,
    ): String {
        val id = normalizeKeyboardAppId(stored)
        if (isHostKeyboardId(id)) return id
        if (id in claimIds && documentExists(id)) return id
        return BUILTIN_APP_ID
    }

    /** Claim registers an app; host keyboards stay current unless this app was already selected. */
    fun currentAfterClaim(previousCurrent: String, claimedId: String): String {
        val id = claimedId.trim()
        if (id.isEmpty() || isHostKeyboardId(id)) return normalizeKeyboardAppId(previousCurrent)
        val prev = normalizeKeyboardAppId(previousCurrent)
        return if (prev == id) id else prev
    }

    /** Removing the current app returns to built-in dictation — not another claimed app. */
    fun currentAfterUnclaim(previousCurrent: String, removedId: String): String {
        val prev = normalizeKeyboardAppId(previousCurrent)
        val removed = removedId.trim()
        if (isHostKeyboardId(removed)) return prev
        return if (prev == removed) BUILTIN_APP_ID else prev
    }

    /** App ids become file names; keep them filesystem-safe. */
    fun sanitizeAppId(appId: String): String =
        appId.trim().replace(Regex("[^A-Za-z0-9._-]"), "_")

    /** First <title> from a claimed document, trimmed. */
    fun titleFromHtml(html: String): String {
        val m =
            Regex("<title[^>]*>([^<]*)</title>", RegexOption.IGNORE_CASE).find(html)
                ?: return ""
        return m.groupValues.getOrNull(1)?.trim().orEmpty().take(TITLE_MAX)
    }

    /** SHA-256 of the claimed document — the IME reloads only when this changes. */
    fun documentHash(content: String): String {
        val digest = MessageDigest.getInstance("SHA-256")
        digest.update(content.toByteArray(Charsets.UTF_8))
        return digest.digest().joinToString("") { (it.toInt() and 0xff).toString(16).padStart(2, '0') }
    }

    fun claim(context: Context, appId: String, documentHtml: String) {
        val id = appId.trim()
        if (id.isEmpty()) throw IllegalArgumentException("缺少 appId")
        if (documentHtml.length > DOC_MAX_CHARS) {
            throw IllegalArgumentException("输入法页面太大")
        }
        ensureMigrated(context)
        val file = docFile(context, id)
        file.parentFile?.mkdirs()
        file.writeText(documentHtml, Charsets.UTF_8)
        val list = claims(context).toMutableList()
        val index = list.indexOfFirst { it.appId == id }
        val claim = Claim(id, titleFromHtml(documentHtml))
        if (index >= 0) list[index] = claim else list.add(claim)
        val previous = prefs(context).getString(KEY_CURRENT, "")?.trim().orEmpty()
        val nextCurrent = currentAfterClaim(previous, id)
        prefs(context)
            .edit()
            .putString(KEY_APPS, encode(list))
            .putString(KEY_CURRENT, nextCurrent)
            .apply()
    }

    /** Remove one app (defaults to the current one). */
    fun unclaim(context: Context, appId: String) {
        ensureMigrated(context)
        val id = appId.trim().ifEmpty { currentAppId(context) }
        if (id.isEmpty() || isHostKeyboardId(id)) return
        docFile(context, id).delete()
        val list = claims(context).filterNot { it.appId == id }
        val current = prefs(context).getString(KEY_CURRENT, "")?.trim().orEmpty()
        val nextCurrent = currentAfterUnclaim(current, id)
        prefs(context)
            .edit()
            .putString(KEY_APPS, encode(list))
            .putString(KEY_CURRENT, nextCurrent)
            .apply()
    }

    /** Select which claimed app the system IME hosts. Returns false when absent. */
    fun setCurrentAppId(context: Context, appId: String): Boolean {
        ensureMigrated(context)
        val id = normalizeKeyboardAppId(appId)
        if (isHostKeyboardId(id)) {
            prefs(context).edit().putString(KEY_CURRENT, id).apply()
            return true
        }
        if (claims(context).none { it.appId == id }) return false
        prefs(context).edit().putString(KEY_CURRENT, id).apply()
        return true
    }

    fun cycleCurrent(context: Context): String {
        val next = nextAfterCycle(currentAppId(context), listClaims(context).map { it.appId })
        setCurrentAppId(context, next)
        return next
    }

    fun listClaims(context: Context): List<Claim> {
        ensureMigrated(context)
        return claims(context)
    }

    fun claimsJson(context: Context): JSONArray {
        val arr = JSONArray()
        for (claim in listClaims(context)) {
            arr.put(JSONObject().put("appId", claim.appId).put("title", claim.title))
        }
        return arr
    }

    fun currentAppId(context: Context): String {
        ensureMigrated(context)
        val stored = prefs(context).getString(KEY_CURRENT, "")?.trim().orEmpty()
        val claims = listClaims(context)
        return resolveCurrentAppId(stored, claims.map { it.appId }) { id ->
            docFile(context, id).isFile
        }
    }

    /** Backward-compatible alias used by the capability path. Host pads are not a claim. */
    fun claimedAppId(context: Context): String {
        val id = currentAppId(context)
        return if (isHostKeyboardId(id)) BUILTIN_APP_ID else id
    }

    fun hasKeyboard(context: Context): Boolean {
        val id = currentAppId(context)
        return id.isNotEmpty() && !isHostKeyboardId(id)
    }

    fun keyboardHeightPx(context: Context): Int =
        keyboardHeightPx(context, currentAppId(context))

    fun keyboardHeightPx(context: Context, appId: String): Int {
        val id = appId.trim()
        if (id.isEmpty()) return HEIGHT_DEFAULT
        val raw = heights(context).optInt(id, HEIGHT_DEFAULT)
        return raw.coerceIn(HEIGHT_MIN, HEIGHT_MAX)
    }

    fun bridgeToken(context: Context): String {
        val existing = prefs(context).getString(KEY_TOKEN, "")?.trim().orEmpty()
        if (existing.isNotEmpty()) return existing
        val token = UUID.randomUUID().toString()
        prefs(context).edit().putString(KEY_TOKEN, token).apply()
        return token
    }

    fun readDocument(context: Context, appId: String): String? {
        val id = appId.trim()
        if (id.isEmpty()) return null
        val file = docFile(context, id)
        if (!file.isFile) return null
        return file.readText(Charsets.UTF_8)
    }

    fun readCurrentDocument(context: Context): String? {
        val id = currentAppId(context)
        if (id.isEmpty()) return null
        return readDocument(context, id)
    }

    fun saveHeightPx(context: Context, px: Int) {
        val id = currentAppId(context)
        if (id.isNotEmpty()) saveHeightPx(context, id, px)
    }

    fun saveHeightPx(context: Context, appId: String, px: Int) {
        val id = appId.trim()
        if (id.isEmpty()) return
        val map = heights(context)
        map.put(id, px.coerceIn(HEIGHT_MIN, HEIGHT_MAX))
        prefs(context).edit().putString(KEY_HEIGHTS, map.toString()).apply()
    }

    private fun claims(context: Context): List<Claim> {
        val raw = prefs(context).getString(KEY_APPS, "")?.trim().orEmpty()
        if (raw.isEmpty()) return emptyList()
        return try {
            val arr = JSONArray(raw)
            val out = ArrayList<Claim>(arr.length())
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val appId = obj.optString("appId", "").trim()
                if (appId.isEmpty()) continue
                out.add(Claim(appId, obj.optString("title", "").take(TITLE_MAX)))
            }
            out
        } catch (_: Throwable) {
            emptyList()
        }
    }

    private fun encode(list: List<Claim>): String {
        val arr = JSONArray()
        for (claim in list) {
            arr.put(JSONObject().put("appId", claim.appId).put("title", claim.title))
        }
        return arr.toString()
    }

    /** Move a legacy single claim (claimedAppId + document.html) into the new index. */
    private fun ensureMigrated(context: Context) {
        if (!prefs(context).contains(KEY_APPS)) {
            val legacyId = prefs(context).getString(KEY_LEGACY_APP_ID, "")?.trim().orEmpty()
            if (legacyId.isNotEmpty()) {
                val legacyFile =
                    File(File(context.applicationContext.filesDir, LEGACY_DOC_DIR), LEGACY_DOC_NAME)
                if (legacyFile.isFile) {
                    val html = legacyFile.readText(Charsets.UTF_8)
                    val file = docFile(context, legacyId)
                    file.parentFile?.mkdirs()
                    file.writeText(html, Charsets.UTF_8)
                    val list = listOf(Claim(legacyId, titleFromHtml(html)))
                    prefs(context)
                        .edit()
                        .putString(KEY_APPS, encode(list))
                        .putString(KEY_CURRENT, legacyId)
                        .remove(KEY_LEGACY_APP_ID)
                        .apply()
                    legacyFile.delete()
                }
            }
        }
        // Must not call currentAppId() here — that re-enters ensureMigrated and
        // stack-overflows when only the legacy height key is left (common after
        // the first switch from built-in dictation to QWERTY).
        val heightPlan =
            planLegacyHeightMigration(
                hasHeight = prefs(context).contains(KEY_HEIGHT),
                hasHeights = prefs(context).contains(KEY_HEIGHTS),
                storedCurrent = prefs(context).getString(KEY_CURRENT, "")?.trim().orEmpty(),
                height = prefs(context).getInt(KEY_HEIGHT, HEIGHT_DEFAULT),
            )
        if (heightPlan.dropLegacyHeight) {
            val editor = prefs(context).edit().remove(KEY_HEIGHT)
            if (heightPlan.migrateAppId != null && heightPlan.migrateHeight != null) {
                val map = JSONObject()
                map.put(heightPlan.migrateAppId, heightPlan.migrateHeight)
                editor.putString(KEY_HEIGHTS, map.toString())
            }
            editor.apply()
        }
    }

    data class LegacyHeightPlan(
        val dropLegacyHeight: Boolean,
        val migrateAppId: String? = null,
        val migrateHeight: Int? = null,
    )

    /** Plan the one-time keyboardHeightPx → keyboardHeights move. Pure for tests. */
    fun planLegacyHeightMigration(
        hasHeight: Boolean,
        hasHeights: Boolean,
        storedCurrent: String,
        height: Int,
    ): LegacyHeightPlan {
        if (!hasHeight || hasHeights) return LegacyHeightPlan(false)
        val id = normalizeKeyboardAppId(storedCurrent)
        if (id.isEmpty()) return LegacyHeightPlan(true)
        return LegacyHeightPlan(
            dropLegacyHeight = true,
            migrateAppId = id,
            migrateHeight = height.coerceIn(HEIGHT_MIN, HEIGHT_MAX),
        )
    }

    private fun heights(context: Context): JSONObject {
        val raw = prefs(context).getString(KEY_HEIGHTS, "")?.trim().orEmpty()
        if (raw.isEmpty()) return JSONObject()
        return try {
            JSONObject(raw)
        } catch (_: Throwable) {
            JSONObject()
        }
    }

    private fun docFile(context: Context, appId: String): File =
        File(File(context.applicationContext.filesDir, DOC_NAME_DIR), sanitizeAppId(appId) + ".html")

    private fun prefs(context: Context) = SpeechImePrefs.prefsForStore(context)
}
