package app.sepzok.runtime.device

import android.hardware.SensorManager
import kotlin.math.PI

/** Shared IMU helpers. No magnetometer path. Cap at 60 Hz. */
object MotionMath {
    const val MAX_HZ = 60
    const val STANDARD_G = 9.80665

    fun clampHz(raw: Int): Int {
        if (raw <= 15) return 15
        if (raw <= 30) return 30
        return MAX_HZ
    }

    fun periodUs(hz: Int): Int = 1_000_000 / clampHz(hz)

    /**
     * GAME_ROTATION_VECTOR → DeviceMotion euler degrees.
     * alpha = azimuth (z), beta = pitch (x), gamma = roll (y).
     */
    fun eulerFromRotationVector(values: FloatArray): Triple<Double, Double, Double> {
        val rotation = FloatArray(9)
        val orientation = FloatArray(3)
        SensorManager.getRotationMatrixFromVector(rotation, values)
        SensorManager.getOrientation(rotation, orientation)
        val alpha = wrapDeg(Math.toDegrees(orientation[0].toDouble()))
        val beta = Math.toDegrees(orientation[1].toDouble())
        val gamma = Math.toDegrees(orientation[2].toDouble())
        return Triple(alpha, beta, gamma)
    }

    fun wrapDeg(deg: Double): Double {
        var d = deg % 360.0
        if (d < 0) d += 360.0
        return d
    }
}
