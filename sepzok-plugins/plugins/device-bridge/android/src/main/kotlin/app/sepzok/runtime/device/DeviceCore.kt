package app.sepzok.runtime.device

import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import app.sepzok.plugin.HostActivitySession
import org.json.JSONArray
import org.json.JSONObject

/**
 * Screen-on flag + vibrator for pocket.device.
 * The page talks through pluginCall. Do not probe Web wakeLock/vibrate in the iframe.
 */
class DeviceCore(
    private val session: HostActivitySession,
    private val vibrator: () -> Vibrator? = { null },
) {
    private val lock = Any()
    private var keepAwakeCount = 0

    fun rpc(method: String, bodyJson: String?): String {
        return try {
            val body =
                if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
            when (method) {
                "keepAwake" -> ok(keepAwake())
                "releaseAwake" -> ok(releaseAwake())
                "releaseAll" -> {
                    releaseAll()
                    ok(JSONObject().put("ok", true))
                }
                "vibrate" -> ok(vibrate(body))
                "available" -> ok(buildCapabilities())
                else -> err(400, "未知设备方法：$method")
            }
        } catch (e: DeviceException) {
            err(e.status, e.message ?: "设备能力失败")
        } catch (e: Throwable) {
            err(500, "设备能力异常，请稍后再试")
        }
    }

    private fun keepAwake(): JSONObject {
        synchronized(lock) {
            keepAwakeCount += 1
            applyKeepAwakeFlag()
        }
        return JSONObject().put("ok", true)
    }

    private fun releaseAwake(): JSONObject {
        synchronized(lock) {
            if (keepAwakeCount > 0) keepAwakeCount -= 1
            applyKeepAwakeFlag()
            val idle = keepAwakeCount == 0
            return JSONObject().put("ok", true).put("idle", idle)
        }
    }

    fun releaseAll() {
        synchronized(lock) {
            keepAwakeCount = 0
            applyKeepAwakeFlag()
        }
    }

    private fun applyKeepAwakeFlag() {
        session.setKeepScreenOn(keepAwakeCount > 0)
    }

    private fun vibrate(body: JSONObject): JSONObject {
        val arr = body.optJSONArray("pattern") ?: JSONArray().put(16)
        val pattern = LongArray(arr.length()) { i ->
            arr.optLong(i, 0L).coerceIn(0L, 5_000L)
        }
        if (pattern.isEmpty()) {
            return JSONObject().put("ok", false).put("reason", "unsupported")
        }
        val vibrator = vibrator()
        if (vibrator == null || !vibrator.hasVibrator()) {
            return JSONObject().put("ok", false).put("reason", "unsupported")
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val effect =
                if (pattern.size == 1) {
                    VibrationEffect.createOneShot(
                        pattern[0].coerceAtLeast(1L),
                        VibrationEffect.DEFAULT_AMPLITUDE,
                    )
                } else {
                    VibrationEffect.createWaveform(pattern, -1)
                }
            vibrator.vibrate(effect)
        } else {
            @Suppress("DEPRECATION")
            if (pattern.size == 1) {
                vibrator.vibrate(pattern[0].coerceAtLeast(1L))
            } else {
                vibrator.vibrate(pattern, -1)
            }
        }
        return JSONObject().put("ok", true)
    }

    fun runOnMain(block: () -> Unit): Boolean = session.runOnMainSync(block)

    fun buildCapabilities(): JSONObject {
        // Manifest already has VIBRATE; do not probe Web vibrate/wakeLock APIs.
        return JSONObject()
            .put("vibrate", true)
            .put("wakeLock", true)
    }

    class DeviceException(val status: Int, message: String) : Exception(message)

    private fun ok(body: JSONObject): String =
        JSONObject().put("ok", true).put("status", 200).put("body", body).toString()

    private fun err(status: Int, message: String): String =
        JSONObject()
            .put("ok", false)
            .put("status", status)
            .put("body", JSONObject().put("error", message))
            .toString()
}
