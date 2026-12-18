package app.sepzok.runtime.network

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.webkit.WebResourceResponse
import java.io.ByteArrayInputStream
import java.net.URI
import java.util.ArrayDeque
import java.util.concurrent.locks.ReentrantLock
import kotlin.concurrent.withLock
import okhttp3.Interceptor
import org.json.JSONArray
import org.json.JSONObject

/**
 * Independent outbound-network audit + kill switch.
 * Local app assets (WebView asset loader) stay allowed.
 */
object NetworkAudit {
    private const val PREFS = "pocket.network_audit.v1"
    private const val KEY_BLOCKED = "blocked"
    private const val KEY_RING = "ring"
    private const val MAX_ENTRIES = 200
    private const val PERSIST_DEBOUNCE_MS = 400L
    private val LOCAL_SCHEMES = setOf("data", "blob", "about", "file", "pocket")
    private val NETWORK_SCHEMES = setOf("http", "https", "ws", "wss")
    private val LOCAL_HOSTS = setOf("appassets.androidplatform.net")
    private val SENSITIVE_QUERY =
        Regex(
            "^(?:.*(?:token|secret|password|passwd|authorization)|api[_-]?key|access[_-]?key|refresh)$",
            RegexOption.IGNORE_CASE,
        )

    @Volatile
    private var app: Context? = null
    @Volatile
    private var blockedCached: Boolean? = null
    private val lock = ReentrantLock()
    private val memory = ArrayDeque<JSONObject>()
    private val persistHandler: Handler? by lazy {
        try {
            Looper.getMainLooper()?.let { Handler(it) }
        } catch (_: Throwable) {
            null
        }
    }
    private var persistPosted = false
    private val persistRunnable = Runnable {
        lock.withLock {
            persistPosted = false
            persistRingLocked()
        }
    }

    val interceptor: Interceptor =
        Interceptor { chain ->
            val req = chain.request()
            val url = req.url.toString()
            if (!isRemote(url)) return@Interceptor chain.proceed(req)
            val blocked = isBlocked()
            record(req.method, url, blocked)
            if (blocked) {
                throw java.io.IOException("POCKET_NETWORK_BLOCKED")
            }
            chain.proceed(req)
        }

    fun install(context: Context) {
        app = context.applicationContext
        lock.withLock {
            memory.clear()
            val raw = prefs()?.getString(KEY_RING, null).orEmpty()
            if (raw.isNotEmpty()) {
                try {
                    val arr = JSONArray(raw)
                    for (i in 0 until arr.length()) {
                        memory.addLast(arr.getJSONObject(i))
                    }
                } catch (_: Exception) {
                    /* ignore */
                }
            }
        }
    }

    fun isBlocked(): Boolean {
        blockedCached?.let { return it }
        val value = prefs()?.getBoolean(KEY_BLOCKED, false) == true
        blockedCached = value
        return value
    }

    fun setBlocked(blocked: Boolean) {
        blockedCached = blocked
        prefs()?.edit()?.putBoolean(KEY_BLOCKED, blocked)?.apply()
    }

    fun isRemote(url: String): Boolean = !isLocal(url)

    fun isLocal(url: String): Boolean {
        return try {
            val parsed = URI(url)
            val scheme = parsed.scheme?.lowercase().orEmpty()
            if (scheme in LOCAL_SCHEMES) return true
            if (scheme !in NETWORK_SCHEMES) return true
            val host = parsed.host?.lowercase().orEmpty()
            host in LOCAL_HOSTS
        } catch (_: Exception) {
            false
        }
    }

    fun shouldBlock(url: String): Boolean = isBlocked() && isRemote(url)

    fun sanitizeUrl(url: String): String {
        return try {
            val parsed = URI(url)
            val rawQuery = parsed.rawQuery
            val nextQuery =
                if (rawQuery.isNullOrEmpty()) {
                    null
                } else {
                    rawQuery.split("&").joinToString("&") { part ->
                        val eq = part.indexOf('=')
                        val key = if (eq >= 0) part.substring(0, eq) else part
                        if (SENSITIVE_QUERY.matches(key)) "$key=*" else part
                    }
                }
            URI(
                parsed.scheme,
                parsed.authority,
                parsed.path,
                nextQuery,
                null,
            ).toString()
        } catch (_: Exception) {
            url.take(2000)
        }
    }

    fun record(method: String, url: String, blocked: Boolean, error: String? = null) {
        if (!isRemote(url)) return
        val entry =
            JSONObject()
                .put("id", "native-${System.currentTimeMillis()}-${memory.size}")
                .put("ts", System.currentTimeMillis())
                .put("method", method.uppercase())
                .put("url", sanitizeUrl(url).take(2000))
                .put("source", "native")
                .put("outcome", if (blocked) "blocked" else if (error != null) "error" else "ok")
                .put("kind", "http")
        if (error != null) entry.put("error", error.take(300))
        lock.withLock {
            memory.addFirst(entry)
            while (memory.size > MAX_ENTRIES) memory.removeLast()
            schedulePersistLocked()
        }
    }

    /** Write the in-memory ring now (app background / tests). */
    fun flush() {
        val handler = persistHandler
        if (handler != null) {
            handler.removeCallbacks(persistRunnable)
        }
        lock.withLock {
            persistPosted = false
            persistRingLocked()
        }
    }

    private fun schedulePersistLocked() {
        val handler = persistHandler
        if (handler == null) {
            persistRingLocked()
            return
        }
        if (persistPosted) return
        persistPosted = true
        handler.postDelayed(persistRunnable, PERSIST_DEBOUNCE_MS)
    }

    private fun persistRingLocked() {
        val arr = JSONArray()
        for (item in memory) arr.put(item)
        prefs()?.edit()?.putString(KEY_RING, arr.toString())?.apply()
    }

    fun tail(): JSONArray {
        lock.withLock {
            val arr = JSONArray()
            for (item in memory) arr.put(item)
            return arr
        }
    }

    fun clear() {
        persistHandler?.removeCallbacks(persistRunnable)
        lock.withLock {
            persistPosted = false
            memory.clear()
            prefs()?.edit()?.remove(KEY_RING)?.apply()
        }
    }

    fun blockedResponse(): WebResourceResponse {
        val empty = ByteArrayInputStream(ByteArray(0))
        return WebResourceResponse(
            "text/plain",
            "utf-8",
            403,
            "Blocked",
            mapOf("X-Sepzok-Network" to "blocked"),
            empty,
        )
    }

    private fun prefs() =
        app?.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
}
