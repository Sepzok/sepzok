package app.sepzok.runtime.speech

import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.abs

/**
 * Live mic probe helpers (rms / bars / samples). Spectrum & pitch stay in the light app.
 */
object SpeechRecordProbe {
    val LENGTHS = intArrayOf(256, 512, 1024, 2048)
    val BAR_COUNTS = intArrayOf(16, 32, 64)
    val HOP_MS = intArrayOf(20, 40, 60)
    const val DEFAULT_LENGTH = 1024
    const val DEFAULT_BAR_COUNT = 32
    const val DEFAULT_HOP_MS = 40
    const val LEVEL_WINDOW_MS = 80

    fun clampToAllowlist(value: Int, allow: IntArray, fallback: Int): Int {
        if (allow.isEmpty()) return fallback
        var best = allow[0]
        var bestDist = abs(value - best)
        for (i in 1 until allow.size) {
            val v = allow[i]
            val d = abs(value - v)
            if (d < bestDist) {
                best = v
                bestDist = d
            }
        }
        return best
    }

    fun samplesPerHop(sampleRate: Int, hopMs: Int): Int =
        ((sampleRate * hopMs) / 1000).coerceAtLeast(1)

    fun recentRms(pcm: ByteArray, sampleRate: Int): Double {
        val window = (sampleRate * LEVEL_WINDOW_MS / 1000).coerceAtLeast(1)
        return SpeechPcm.recentRmsS16le(pcm, window).toDouble()
    }

    fun peakBars(pcm: ByteArray, barCount: Int): DoubleArray {
        val n = pcm.size / 2
        val bars = DoubleArray(barCount.coerceAtLeast(1))
        if (n <= 0) return bars
        val count = bars.size
        for (b in 0 until count) {
            val start = (b * n) / count
            val end = ((b + 1) * n) / count
            var peak = 0.0
            var i = start
            while (i < end) {
                val s = abs(readS16(pcm, i) / 32768.0)
                if (s > peak) peak = s
                i++
            }
            bars[b] = peak.coerceIn(0.0, 1.0)
        }
        return bars
    }

    fun floatWindow(pcm: ByteArray, length: Int): DoubleArray {
        val n = pcm.size / 2
        val out = DoubleArray(length.coerceAtLeast(0))
        if (out.isEmpty()) return out
        val take = length.coerceAtMost(n)
        val start = n - take
        for (i in 0 until take) {
            out[length - take + i] =
                (readS16(pcm, start + i) / 32768.0).coerceIn(-1.0, 1.0)
        }
        return out
    }

    fun probe(
        pcm: ByteArray,
        sampleRate: Int,
        detail: String,
        length: Int,
        barCount: Int,
    ): JSONObject {
        val body =
            JSONObject()
                .put("sampleRate", sampleRate)
                .put("detail", detail)
        when (detail) {
            "rms" -> body.put("rms", recentRms(pcm, sampleRate))
            "bars" -> {
                val windowBytes =
                    (sampleRate * 200 / 1000).coerceAtLeast(barCount * 8) * 2
                val slice = tailBytes(pcm, windowBytes)
                val bars = peakBars(slice, barCount)
                body.put("bars", toJsonArray(bars)).put("barCount", bars.size)
            }
            "samples" -> {
                val samples = floatWindow(pcm, length)
                body.put("samples", toJsonArray(samples)).put("length", samples.size)
            }
            else -> throw IllegalArgumentException("未知 probe detail：$detail")
        }
        return body
    }

    fun tailBytes(pcm: ByteArray, maxBytes: Int): ByteArray {
        if (pcm.size <= maxBytes) return pcm
        val even = (maxBytes / 2) * 2
        if (even <= 0) return ByteArray(0)
        return pcm.copyOfRange(pcm.size - even, pcm.size)
    }

    private fun toJsonArray(values: DoubleArray): JSONArray {
        val arr = JSONArray()
        for (v in values) arr.put(v)
        return arr
    }

    private fun readS16(pcm: ByteArray, index: Int): Int {
        val o = index * 2
        val lo = pcm[o].toInt() and 0xff
        val hi = pcm[o + 1].toInt()
        return (hi shl 8) or lo
    }
}
