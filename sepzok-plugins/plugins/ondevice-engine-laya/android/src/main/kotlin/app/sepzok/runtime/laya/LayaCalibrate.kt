package app.sepzok.runtime.laya

import kotlin.math.exp
import kotlin.math.ln
import org.json.JSONObject

/** Softmax / confidence / temperature — mirrors receptron/laya calibrate helpers. */
object LayaCalibrate {
    fun softmax(z: DoubleArray): DoubleArray {
        if (z.isEmpty()) return doubleArrayOf()
        var zmax = z[0]
        for (v in z) if (v > zmax) zmax = v
        val e = DoubleArray(z.size) { exp(z[it] - zmax) }
        var sum = 0.0
        for (v in e) sum += v
        if (sum <= 0.0) return DoubleArray(z.size) { 1.0 / z.size }
        return DoubleArray(z.size) { e[it] / sum }
    }

    /** Jev-style confidence: 1 - normalized entropy. */
    fun confidenceFromProbs(p: DoubleArray): Double {
        val k = p.size
        if (k < 2) return 1.0
        var ent = 0.0
        for (x in p) ent -= x * ln(maxOf(x, 1e-12))
        return 1.0 - ent / ln(k.toDouble())
    }

    fun temperatureFor(
        cfg: JSONObject,
        qtype: Int,
        optionCount: Int,
    ): Double {
        val byOptions = cfg.optJSONObject("temperature_by_options")
        if (byOptions != null) {
            val key = LayaSequence.tempBucket(qtype, optionCount)
            if (byOptions.has(key)) {
                val v = byOptions.optDouble(key, Double.NaN)
                if (v.isFinite() && v > 0.0) return v
            }
        }
        val arr = cfg.optJSONArray("temperature")
        if (arr != null && qtype in 0 until arr.length()) {
            val v = arr.optDouble(qtype, Double.NaN)
            if (v.isFinite() && v > 0.0) return v
        }
        return 1.0
    }

    fun applyTemperature(logits: DoubleArray, temperature: Double): DoubleArray {
        val t = if (temperature > 0.0) temperature else 1.0
        return DoubleArray(logits.size) { logits[it] / t }
    }
}
