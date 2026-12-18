package app.sepzok.runtime.device

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import org.json.JSONObject

/**
 * IMU for sepzok.motion. The page talks through pluginCall.
 * Do not probe DeviceMotion / Generic Sensor in the iframe.
 * Do not request the activity-recognition permission. No magnetometer fallback. Cap 60 Hz.
 * Sensors are looked up on the first rpc from a light app, never while the plugin registers:
 * registration runs in MainActivity.onCreate, before the user accepts the privacy policy.
 */
class MotionCore(
    context: Context,
) : SensorEventListener {
    private val lock = Any()
    private val appContext = context.applicationContext
    private val sensorManager: SensorManager by lazy {
        appContext.getSystemService(Context.SENSOR_SERVICE) as SensorManager
    }
    private val accel: Sensor? by lazy { sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) }
    private val gyro: Sensor? by lazy { sensorManager.getDefaultSensor(Sensor.TYPE_GYROSCOPE) }
    private val gameRotation: Sensor? by lazy {
        sensorManager.getDefaultSensor(Sensor.TYPE_GAME_ROTATION_VECTOR)
    }

    @Volatile private var listening = false
    @Volatile private var t = 0L
    @Volatile private var ax: Double? = null
    @Volatile private var ay: Double? = null
    @Volatile private var az: Double? = null
    @Volatile private var gx: Double? = null
    @Volatile private var gy: Double? = null
    @Volatile private var gz: Double? = null
    @Volatile private var alpha: Double? = null
    @Volatile private var beta: Double? = null
    @Volatile private var gamma: Double? = null

    fun rpc(method: String, bodyJson: String?): String {
        return try {
            val body =
                if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
            when (method) {
                "available" -> ok(buildCapabilities())
                "requestPermission" -> ok(requestPermission())
                "start" -> ok(start(body))
                "stop" -> ok(stop())
                "reading" -> ok(reading())
                "releaseAll" -> {
                    release()
                    ok(JSONObject().put("ok", true))
                }
                else -> err(400, "未知体感方法：$method")
            }
        } catch (_: Throwable) {
            err(500, "体感数据异常，请稍后再试")
        }
    }

    fun release() {
        synchronized(lock) {
            if (listening) {
                sensorManager.unregisterListener(this)
                listening = false
            }
            clearSample()
        }
    }

    private fun buildCapabilities(): JSONObject {
        val hasAccel = accel != null
        return JSONObject()
            .put("accelerometer", hasAccel)
            .put("gyroscope", gyro != null)
            .put("rotation", gameRotation != null)
            .put("permission", if (hasAccel) "granted" else "unsupported")
    }

    private fun requestPermission(): JSONObject {
        return JSONObject()
            .put("permission", if (accel != null) "granted" else "unsupported")
            .put("status", if (accel != null) "granted" else "unsupported")
    }

    private fun start(body: JSONObject): JSONObject {
        if (accel == null) {
            return JSONObject().put("ok", false).put("reason", "unsupported")
        }
        val hz = MotionMath.clampHz(body.optInt("hz", 60))
        val period = MotionMath.periodUs(hz)
        synchronized(lock) {
            if (listening) {
                sensorManager.unregisterListener(this)
                listening = false
            }
            sensorManager.registerListener(this, accel, period)
            gyro?.let { sensorManager.registerListener(this, it, period) }
            gameRotation?.let { sensorManager.registerListener(this, it, period) }
            listening = true
        }
        return JSONObject()
            .put("ok", true)
            .put("hz", hz)
            .put("permission", "granted")
    }

    private fun stop(): JSONObject {
        release()
        return JSONObject().put("ok", true)
    }

    private fun reading(): JSONObject {
        if (!listening) {
            return JSONObject().put("ok", false).put("reason", "idle")
        }
        val out = JSONObject().put("ok", true).put("t", t)
        putNum(out, "ax", ax)
        putNum(out, "ay", ay)
        putNum(out, "az", az)
        putNum(out, "gx", gx)
        putNum(out, "gy", gy)
        putNum(out, "gz", gz)
        putNum(out, "alpha", alpha)
        putNum(out, "beta", beta)
        putNum(out, "gamma", gamma)
        return out
    }

    private fun putNum(obj: JSONObject, key: String, value: Double?) {
        if (value == null || !value.isFinite()) {
            obj.put(key, JSONObject.NULL)
        } else {
            obj.put(key, value)
        }
    }

    private fun clearSample() {
        t = 0L
        ax = null
        ay = null
        az = null
        gx = null
        gy = null
        gz = null
        alpha = null
        beta = null
        gamma = null
    }

    override fun onSensorChanged(event: SensorEvent?) {
        if (event == null) return
        t = System.currentTimeMillis()
        when (event.sensor.type) {
            Sensor.TYPE_ACCELEROMETER -> {
                ax = event.values[0].toDouble()
                ay = event.values[1].toDouble()
                az = event.values[2].toDouble()
            }
            Sensor.TYPE_GYROSCOPE -> {
                gx = event.values[0].toDouble()
                gy = event.values[1].toDouble()
                gz = event.values[2].toDouble()
            }
            Sensor.TYPE_GAME_ROTATION_VECTOR -> {
                val euler = MotionMath.eulerFromRotationVector(event.values)
                alpha = euler.first
                beta = euler.second
                gamma = euler.third
            }
        }
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

    private fun ok(body: JSONObject): String =
        JSONObject().put("ok", true).put("status", 200).put("body", body).toString()

    private fun err(status: Int, message: String): String =
        JSONObject()
            .put("ok", false)
            .put("status", status)
            .put("body", JSONObject().put("error", message))
            .toString()
}
