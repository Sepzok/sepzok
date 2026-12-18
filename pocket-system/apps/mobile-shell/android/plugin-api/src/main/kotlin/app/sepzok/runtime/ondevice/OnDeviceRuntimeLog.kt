package app.sepzok.runtime.ondevice

import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.util.ArrayDeque

/**
 * Ring buffer of on-device LLM / speech / memory lifecycle lines.
 * Also mirrors to logcat (tag: PocketOnDevice).
 */
object OnDeviceRuntimeLog {
    const val TAG = "PocketOnDevice"
    const val CAPACITY = 200

    private val lock = Any()
    private val entries = ArrayDeque<Entry>(CAPACITY)

    data class Entry(
        val ts: Long,
        val kind: String,
        val level: String,
        val message: String,
    )

    fun info(kind: String, message: String) {
        append("i", kind, message)
        Log.i(TAG, "[$kind] $message")
    }

    fun warn(kind: String, message: String, error: Throwable? = null) {
        val text = if (error == null) message else "$message: ${error.message}"
        append("w", kind, text)
        if (error == null) Log.w(TAG, "[$kind] $message") else Log.w(TAG, "[$kind] $message", error)
    }

    fun error(kind: String, message: String, error: Throwable? = null) {
        val text = if (error == null) message else "$message: ${error.message}"
        append("e", kind, text)
        if (error == null) Log.e(TAG, "[$kind] $message") else Log.e(TAG, "[$kind] $message", error)
    }

    fun snapshot(): JSONArray {
        val arr = JSONArray()
        synchronized(lock) {
            for (entry in entries) {
                arr.put(
                    JSONObject()
                        .put("ts", entry.ts)
                        .put("kind", entry.kind)
                        .put("level", entry.level)
                        .put("message", entry.message),
                )
            }
        }
        return arr
    }

    fun clear() {
        synchronized(lock) { entries.clear() }
        Log.i(TAG, "cleared")
    }

    private fun append(level: String, kind: String, message: String) {
        val clipped = message.take(400)
        synchronized(lock) {
            if (entries.size >= CAPACITY) entries.removeFirst()
            entries.addLast(
                Entry(
                    ts = System.currentTimeMillis(),
                    kind = kind.take(24),
                    level = level,
                    message = clipped,
                ),
            )
        }
    }
}
