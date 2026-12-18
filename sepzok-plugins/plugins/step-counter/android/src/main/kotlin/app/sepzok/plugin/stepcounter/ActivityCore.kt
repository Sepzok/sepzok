package app.sepzok.plugin.stepcounter

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import java.util.TimeZone
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import org.json.JSONObject

/**
 * Pedometer for sepzok.activity. The page talks via activityRpc.
 * Do not probe Web pedometer APIs in the iframe.
 * Sensors are looked up on the first rpc from a light app, never while the plugin registers:
 * registration runs in MainActivity.onCreate, before the user accepts the privacy policy.
 */
class ActivityCore(
    private val context: Context,
) : SensorEventListener {
    private val lock = Any()
    private val prefs =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    private val sensorManager: SensorManager by lazy {
        context.getSystemService(Context.SENSOR_SERVICE) as SensorManager
    }
    private val stepSensor: Sensor? by lazy { sensorManager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) }

    @Volatile
    private var lastCounter: Long? = null
    private var listening = false
    private var sessionStart: Long? = null
    private var sessionStartMs: Long? = null
    private var firstEventLatch: CountDownLatch? = null

    fun rpc(method: String, bodyJson: String?): String {
        return try {
            val body =
                if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
            when (method) {
                "available" -> ok(buildCapabilities())
                "getSteps" -> ok(getSteps(body))
                else -> err(400, "未知运动方法：$method")
            }
        } catch (_: Throwable) {
            err(500, "运动数据异常，请稍后再试")
        }
    }

    fun release() {
        synchronized(lock) {
            if (listening) {
                sensorManager.unregisterListener(this)
                listening = false
            }
            firstEventLatch?.countDown()
            firstEventLatch = null
        }
    }

    fun buildCapabilities(): JSONObject {
        val steps = stepSensor != null
        return JSONObject()
            .put("steps", steps)
            .put("source", if (steps) "pedometer" else JSONObject.NULL)
    }

    private fun getSteps(body: JSONObject): JSONObject {
        if (stepSensor == null) {
            return JSONObject().put("ok", false).put("reason", "unsupported")
        }
        if (!activityGranted()) {
            return JSONObject().put("ok", false).put("reason", "permission")
        }
        val range = body.optString("range", "today").ifBlank { "today" }
        if (range != "today" && range != "session" && range != "boot") {
            return JSONObject().put("ok", false).put("reason", "unknown_range")
        }
        val counter = readCounter()
        if (counter == null) {
            return JSONObject().put("ok", false).put("reason", "warming")
        }
        val nowMs = System.currentTimeMillis()
        val bootCount = currentBootCount()
        val stored = loadBaseline()
        val session =
            synchronized(lock) {
                val start = sessionStart ?: counter
                sessionStart = start
                if (sessionStartMs == null) sessionStartMs = nowMs
                SessionMark(start, sessionStartMs!!)
            }
        val resolved =
            StepTotals.resolve(
                nowMs = nowMs,
                bootCount = bootCount,
                currentCounter = counter,
                stored = stored,
                sessionStart = session.counter,
                timeZone = TimeZone.getDefault(),
            )
        if (resolved.nextBaseline != stored) {
            saveBaseline(resolved.nextBaseline)
        }
        val steps =
            when (range) {
                "session" -> resolved.session
                "boot" -> resolved.boot
                else -> resolved.today
            }
        val sinceMs =
            when (range) {
                "session" -> session.atMs
                "boot" -> 0L
                else -> resolved.sinceMs
            }
        return JSONObject()
            .put("ok", true)
            .put("steps", steps)
            .put("range", range)
            .put("sinceMs", sinceMs)
            .put("untilMs", nowMs)
            .put("source", "pedometer")
            .put("completeDay", resolved.completeDay)
    }

    private fun readCounter(): Long? {
        lastCounter?.let { return it }
        if (!ensureListening()) return null
        lastCounter?.let { return it }
        val latch = CountDownLatch(1)
        synchronized(lock) {
            lastCounter?.let { return it }
            firstEventLatch = latch
        }
        latch.await(FIRST_EVENT_MS, TimeUnit.MILLISECONDS)
        synchronized(lock) {
            if (firstEventLatch === latch) firstEventLatch = null
        }
        return lastCounter
    }

    private fun ensureListening(): Boolean {
        val sensor = stepSensor ?: return false
        synchronized(lock) {
            if (listening) return true
            val ok =
                sensorManager.registerListener(
                    this,
                    sensor,
                    SensorManager.SENSOR_DELAY_NORMAL,
                    Handler(Looper.getMainLooper()),
                )
            if (ok) listening = true
            return ok
        }
    }

    override fun onSensorChanged(event: SensorEvent?) {
        if (event?.sensor?.type != Sensor.TYPE_STEP_COUNTER) return
        val value = event.values.firstOrNull()?.toLong() ?: return
        synchronized(lock) {
            lastCounter = value.coerceAtLeast(0L)
            if (sessionStart == null) {
                sessionStart = lastCounter
                sessionStartMs = System.currentTimeMillis()
            }
            firstEventLatch?.countDown()
            firstEventLatch = null
        }
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

    private fun currentBootCount(): Int {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            Settings.Global.getInt(context.contentResolver, Settings.Global.BOOT_COUNT, 0)
        } else {
            0
        }
    }

    private fun loadBaseline(): StepTotals.DayBaseline? {
        if (!prefs.contains(KEY_DAY)) return null
        return StepTotals.DayBaseline(
            bootCount = prefs.getInt(KEY_BOOT, 0),
            dayKey = prefs.getString(KEY_DAY, "") ?: return null,
            counterAtDayStart = prefs.getLong(KEY_COUNTER, 0L),
            baselineAtMs = prefs.getLong(KEY_BASELINE_MS, 0L),
        )
    }

    private fun saveBaseline(baseline: StepTotals.DayBaseline) {
        prefs.edit()
            .putInt(KEY_BOOT, baseline.bootCount)
            .putString(KEY_DAY, baseline.dayKey)
            .putLong(KEY_COUNTER, baseline.counterAtDayStart)
            .putLong(KEY_BASELINE_MS, baseline.baselineAtMs)
            .apply()
    }

    private fun activityGranted(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return true
        return context.checkSelfPermission(Manifest.permission.ACTIVITY_RECOGNITION) ==
            PackageManager.PERMISSION_GRANTED
    }

    private fun ok(body: JSONObject): String =
        JSONObject().put("ok", true).put("status", 200).put("body", body).toString()

    private fun err(status: Int, message: String): String =
        JSONObject()
            .put("ok", false)
            .put("status", status)
            .put("body", JSONObject().put("error", message))
            .toString()

    private data class SessionMark(val counter: Long, val atMs: Long)

    companion object {
        private const val PREFS = "pocket_activity"
        private const val KEY_BOOT = "bootCount"
        private const val KEY_DAY = "dayKey"
        private const val KEY_COUNTER = "counterAtDayStart"
        private const val KEY_BASELINE_MS = "baselineAtMs"
        private const val FIRST_EVENT_MS = 400L
    }
}
