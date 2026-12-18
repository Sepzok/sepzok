package app.sepzok.runtime.speech

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.text.Charsets
import java.util.Locale

/**
 * PCM helpers for ASR capture: downsample, WAV wrap, and conservative denoise.
 * Pure JVM — no Android APIs — so unit tests can exercise the DSP path.
 */
object SpeechPcm {
    const val TARGET_RATE = 16_000
    private const val HIGHPASS_HZ = 100f
    private const val FRAME_MS = 20
    private const val GATE_FLOOR = 0.12f
    /** RMS above this is never treated as a pause (soft speech / consonants). */
    private const val GATE_ABS_CEILING = 0.02f
    private const val GATE_SMOOTH_MS = 5f
    private const val PRESENCE_FRAME_MS = 20
    private const val MIN_CLIP_MS = 160
    private const val MIN_BURST_MS = 160
    private const val MIN_RUN_MS = 80
    const val PRESENCE_LEVEL_MIN = 0
    const val PRESENCE_LEVEL_MAX = 100
    const val PRESENCE_LEVEL_DEFAULT = 50
    const val PRESENCE_CEIL_DEFAULT = 88
    const val PRESENCE_BAND_GAP = 8
    /**
     * Quiet continuous speech (轻声说话 / whisper) is low-modulation: frame RMS
     * barely moves, so cv/range land far below the levels normal speech reaches.
     * Keep the bar low enough that soft talk passes while flat fan/AC/tone still
     * fails (fan cv ≈ 0.03, range ≈ 1.05).
     */
    private const val STEADY_CV = 0.07f
    private const val STEADY_RANGE = 1.4f
    private const val BURST_RELATIVE = 2.2f
    private const val RMS_QUIET = 0.001f
    private const val RMS_MID = 0.004f
    private const val RMS_LOUD = 0.018f
    private const val RMS_CEIL_LO = 0.02f
    private const val RMS_CEIL_MID = 0.08f
    private const val RMS_CEIL_HI = 0.25f
    private const val PEAK_TARGET = 0.003f

    fun clampPresenceLevel(raw: Int): Int = raw.coerceIn(PRESENCE_LEVEL_MIN, PRESENCE_LEVEL_MAX)

    fun clampPresenceCeil(raw: Int): Int = raw.coerceIn(PRESENCE_LEVEL_MIN, PRESENCE_LEVEL_MAX)

    fun clampPresenceBand(
        floorRaw: Int,
        ceilRaw: Int,
        preferFloor: Boolean = true,
    ): Pair<Int, Int> {
        val floor = clampPresenceLevel(floorRaw)
        val ceil = clampPresenceCeil(ceilRaw)
        if (ceil >= floor + PRESENCE_BAND_GAP) return floor to ceil
        if (preferFloor) {
            val nextCeil = (floor + PRESENCE_BAND_GAP).coerceAtMost(PRESENCE_LEVEL_MAX)
            return if (nextCeil >= floor + PRESENCE_BAND_GAP) floor to nextCeil
            else floor to PRESENCE_LEVEL_MAX
        }
        val nextFloor = (ceil - PRESENCE_BAND_GAP).coerceAtLeast(PRESENCE_LEVEL_MIN)
        return if (ceil >= nextFloor + PRESENCE_BAND_GAP) nextFloor to ceil
        else PRESENCE_LEVEL_MIN to ceil
    }

    /** 0 = quieter speech still counts; 100 = need a louder clip. 50 = current default. */
    fun speechRmsForPresenceLevel(level: Int): Float {
        val t = clampPresenceLevel(level) / 100f
        return if (t <= 0.5f) RMS_QUIET + (RMS_MID - RMS_QUIET) * (t / 0.5f)
        else RMS_MID + (RMS_LOUD - RMS_MID) * ((t - 0.5f) / 0.5f)
    }

    fun speechRmsForCeilingLevel(level: Int): Float {
        val t = clampPresenceCeil(level) / 100f
        return if (t <= 0.5f) RMS_CEIL_LO + (RMS_CEIL_MID - RMS_CEIL_LO) * (t / 0.5f)
        else RMS_CEIL_MID + (RMS_CEIL_HI - RMS_CEIL_MID) * ((t - 0.5f) / 0.5f)
    }

    fun softMeanForPresenceLevel(level: Int): Float = speechRmsForPresenceLevel(level) * 0.5f

    fun downsampleS16le(pcm: ByteArray, fromRate: Int, toRate: Int): ByteArray {
        if (fromRate <= 0 || toRate <= 0 || pcm.size < 2) return pcm
        if (fromRate == toRate) return pcm
        val inSamples = pcm.size / 2
        val ratio = fromRate.toDouble() / toRate
        val outLen = max(1, (inSamples / ratio).roundToInt())
        val out = ByteArray(outLen * 2)
        var i = 0
        while (i < outLen) {
            val start = (i * ratio).toInt().coerceIn(0, inSamples - 1)
            val end = (((i + 1) * ratio).toInt()).coerceIn(start + 1, inSamples)
            var sum = 0
            var n = 0
            var j = start
            while (j < end) {
                sum += readS16(pcm, j)
                n++
                j++
            }
            writeS16(out, i, if (n > 0) sum / n else 0)
            i++
        }
        return out
    }

    fun encodeWavPcmS16le(pcm: ByteArray, sampleRate: Int): ByteArray {
        val out = ByteArray(44 + pcm.size)
        fun ascii(offset: Int, text: String) {
            for (i in text.indices) out[offset + i] = text[i].code.toByte()
        }
        fun u16(offset: Int, v: Int) {
            out[offset] = (v and 0xff).toByte()
            out[offset + 1] = ((v shr 8) and 0xff).toByte()
        }
        fun u32(offset: Int, v: Int) {
            out[offset] = (v and 0xff).toByte()
            out[offset + 1] = ((v shr 8) and 0xff).toByte()
            out[offset + 2] = ((v shr 16) and 0xff).toByte()
            out[offset + 3] = ((v shr 24) and 0xff).toByte()
        }
        ascii(0, "RIFF")
        u32(4, 36 + pcm.size)
        ascii(8, "WAVE")
        ascii(12, "fmt ")
        u32(16, 16)
        u16(20, 1)
        u16(22, 1)
        u32(24, sampleRate)
        u32(28, sampleRate * 2)
        u16(32, 2)
        u16(34, 16)
        ascii(36, "data")
        u32(40, pcm.size)
        System.arraycopy(pcm, 0, out, 44, pcm.size)
        return out
    }

    data class WavPcm(
        val pcm: ByteArray,
        val sampleRate: Int,
    )

    fun pcmFromWavS16le(wav: ByteArray): WavPcm? {
        if (wav.size < 44) return null
        if (ascii(wav, 0, 4) != "RIFF" || ascii(wav, 8, 4) != "WAVE") return null
        var offset = 12
        var sampleRate = 0
        var dataOffset = -1
        var dataSize = 0
        while (offset + 8 <= wav.size) {
            val id = ascii(wav, offset, 4)
            val size = u32(wav, offset + 4)
            if (size < 0) return null
            if (id == "fmt " && offset + 16 <= wav.size) {
                sampleRate = u32(wav, offset + 12)
            } else if (id == "data") {
                dataOffset = offset + 8
                dataSize = size
                break
            }
            offset += 8 + size
            if (size % 2 == 1) offset += 1
        }
        if (dataOffset < 0 || sampleRate <= 0) return null
        val end = (dataOffset + dataSize).coerceAtMost(wav.size)
        if (end <= dataOffset) return null
        return WavPcm(wav.copyOfRange(dataOffset, end), sampleRate)
    }

    fun concatWavS16le(wavs: List<ByteArray>): ByteArray {
        if (wavs.isEmpty()) return encodeWavPcmS16le(ByteArray(0), TARGET_RATE)
        if (wavs.size == 1) return wavs[0]
        val decoded = wavs.mapNotNull { pcmFromWavS16le(it) }
        if (decoded.isEmpty()) return wavs[0]
        val rate = decoded[0].sampleRate
        var total = 0
        for (part in decoded) total += part.pcm.size
        val pcm = ByteArray(total)
        var offset = 0
        for (part in decoded) {
            val samples =
                if (part.sampleRate == rate) part.pcm
                else downsampleS16le(part.pcm, part.sampleRate, rate)
            System.arraycopy(samples, 0, pcm, offset, samples.size)
            offset += samples.size
        }
        return encodeWavPcmS16le(if (offset == pcm.size) pcm else pcm.copyOf(offset), rate)
    }

    private fun ascii(buf: ByteArray, start: Int, n: Int): String =
        buf.copyOfRange(start, start + n).toString(Charsets.US_ASCII)

    private fun u32(buf: ByteArray, offset: Int): Int =
        (buf[offset].toInt() and 0xff) or
            ((buf[offset + 1].toInt() and 0xff) shl 8) or
            ((buf[offset + 2].toInt() and 0xff) shl 16) or
            ((buf[offset + 3].toInt() and 0xff) shl 24)

    /**
     * 100 Hz Butterworth high-pass (fan/rumble) plus a pause gate.
     * Gate only runs when quiet frames are below [GATE_ABS_CEILING] and
     * clearly quieter than speech, so soft onsets are not squashed.
     */
    fun denoiseS16le(pcm: ByteArray, sampleRate: Int): ByteArray {
        if (pcm.size < 2 || sampleRate <= 0) return pcm
        val n = pcm.size / 2
        val x = FloatArray(n)
        var i = 0
        while (i < n) {
            x[i] = readS16(pcm, i) / 32768f
            i++
        }
        highPassInPlace(x, sampleRate, HIGHPASS_HZ)
        gatePausesInPlace(x, sampleRate)
        val out = ByteArray(n * 2)
        i = 0
        while (i < n) {
            writeS16(out, i, (x[i] * 32768f).roundToInt())
            i++
        }
        return out
    }

    internal fun highPassInPlace(x: FloatArray, sampleRate: Int, cutoffHz: Float) {
        if (x.size < 3 || sampleRate <= 0 || cutoffHz <= 0f) return
        val w0 = 2.0 * PI * cutoffHz / sampleRate
        val cosw = cos(w0)
        val alpha = sin(w0) / SQRT2
        val b0 = (1.0 + cosw) / 2.0
        val b1 = -(1.0 + cosw)
        val b2 = (1.0 + cosw) / 2.0
        val a0 = 1.0 + alpha
        val a1 = -2.0 * cosw
        val a2 = 1.0 - alpha
        val c0 = (b0 / a0).toFloat()
        val c1 = (b1 / a0).toFloat()
        val c2 = (b2 / a0).toFloat()
        val d1 = (a1 / a0).toFloat()
        val d2 = (a2 / a0).toFloat()
        var x1 = 0f
        var x2 = 0f
        var y1 = 0f
        var y2 = 0f
        var i = 0
        while (i < x.size) {
            val xi = x[i]
            val yi = c0 * xi + c1 * x1 + c2 * x2 - d1 * y1 - d2 * y2
            x[i] = yi
            x2 = x1
            x1 = xi
            y2 = y1
            y1 = yi
            i++
        }
    }

    internal fun gatePausesInPlace(x: FloatArray, sampleRate: Int) {
        val frame = max(1, sampleRate * FRAME_MS / 1000)
        val nFrames = x.size / frame
        if (nFrames < 8) return
        val levels = FloatArray(nFrames)
        var f = 0
        while (f < nFrames) {
            levels[f] = frameRms(x, f * frame, frame)
            f++
        }
        val sorted = levels.copyOf()
        sorted.sort()
        val p15 = sorted[(0.15f * (nFrames - 1)).roundToInt()]
        val p50 = sorted[(0.50f * (nFrames - 1)).roundToInt()]
        if (p50 <= 1e-6f || p15 >= GATE_ABS_CEILING || p15 * 4f > p50) return
        val threshold =
            minOf(p15 * 3f, p50 * 0.6f, GATE_ABS_CEILING).coerceAtLeast(p15 + 1e-8f)
        val targets = FloatArray(nFrames)
        var anyGate = false
        f = 0
        while (f < nFrames) {
            val level = levels[f]
            val gain =
                when {
                    level >= GATE_ABS_CEILING -> 1f
                    level <= p15 -> GATE_FLOOR
                    level >= threshold -> 1f
                    else -> {
                        val t = ((level - p15) / (threshold - p15)).coerceIn(0f, 1f)
                        GATE_FLOOR + (1f - GATE_FLOOR) * t * t
                    }
                }
            targets[f] = gain
            if (gain < 0.999f) anyGate = true
            f++
        }
        if (!anyGate) return
        applySmoothedGains(x, sampleRate, frame, targets)
    }

    fun gatePeaksInPlace(x: FloatArray, sampleRate: Int, ceilRms: Float) {
        if (ceilRms <= 0f || x.isEmpty() || sampleRate <= 0) return
        val frame = max(1, sampleRate * FRAME_MS / 1000)
        val nFrames = x.size / frame
        if (nFrames < 4) return
        val knee = ceilRms * 0.85f
        val targets = FloatArray(nFrames)
        var anyGate = false
        var f = 0
        while (f < nFrames) {
            val level = frameRms(x, f * frame, frame)
            val peakGain = (PEAK_TARGET / max(level, 1e-8f)).coerceAtMost(1f)
            val gain =
                when {
                    level >= ceilRms -> peakGain
                    level > knee && ceilRms > knee -> {
                        val t = ((level - knee) / (ceilRms - knee)).coerceIn(0f, 1f)
                        1f - (1f - peakGain) * t * t
                    }
                    else -> 1f
                }
            targets[f] = gain
            if (gain < 0.999f) anyGate = true
            f++
        }
        if (!anyGate) return
        applySmoothedGains(x, sampleRate, frame, targets)
    }

    private fun applySmoothedGains(
        x: FloatArray,
        sampleRate: Int,
        frame: Int,
        targets: FloatArray,
    ) {
        val alpha =
            (1.0 - exp(-1.0 / (sampleRate * GATE_SMOOTH_MS / 1000.0))).toFloat()
        var g = if (targets.isNotEmpty()) targets[0] else 1f
        var i = 0
        var f = 0
        while (f < targets.size) {
            val target = targets[f]
            val end = ((f + 1) * frame).coerceAtMost(x.size)
            while (i < end) {
                g += (target - g) * alpha
                x[i] *= g
                i++
            }
            f++
        }
        val last = if (targets.isNotEmpty()) targets[targets.size - 1] else 1f
        while (i < x.size) {
            g += (last - g) * alpha
            x[i] *= g
            i++
        }
    }

    data class SpeechPresence(
        val accepted: Boolean,
        val level: Int,
        val speechRms: Float,
        val mean: Float,
        val cv: Float,
        val p85: Float,
        val burstMs: Int,
    ) {
        fun skipMessage(): String =
            "skip ambient level=$level rms=${"%.4f".format(Locale.US, speechRms)} " +
                "mean=${"%.4f".format(Locale.US, mean)} cv=${"%.3f".format(Locale.US, cv)} " +
                "p85=${"%.4f".format(Locale.US, p85)} burstMs=$burstMs"
    }

    /**
     * Frame-energy gate before ASR. Rejects flat fan/AC/room tone and rumble.
     * Quiet talk still passes: the old 0.012 RMS floor treated distant / soft
     * speech as ambient and returned chars=0 without invoking the model.
     */
    fun measureSpeechPresence(
        input: FloatArray,
        sampleRate: Int,
        presenceLevel: Int = PRESENCE_LEVEL_DEFAULT,
    ): SpeechPresence {
        val level = clampPresenceLevel(presenceLevel)
        val speechRms = speechRmsForPresenceLevel(level)
        val softMean = softMeanForPresenceLevel(level)
        if (input.isEmpty() || sampleRate <= 0) return emptyPresence(level, speechRms)
        if (input.size * 1000L / sampleRate < MIN_CLIP_MS) return emptyPresence(level, speechRms)
        val x = input.copyOf()
        highPassInPlace(x, sampleRate, HIGHPASS_HZ)
        val frame = max(1, sampleRate * PRESENCE_FRAME_MS / 1000)
        val nFrames = x.size / frame
        if (nFrames < 6) return emptyPresence(level, speechRms)
        val levels = FloatArray(nFrames)
        var f = 0
        while (f < nFrames) {
            levels[f] = frameRms(x, f * frame, frame)
            f++
        }
        var sum = 0.0
        var sumSq = 0.0
        f = 0
        while (f < nFrames) {
            val v = levels[f]
            sum += v
            sumSq += v * v
            f++
        }
        val mean = (sum / nFrames).toFloat()
        val variance = max(0.0, sumSq / nFrames - mean * mean).toFloat()
        val cv = sqrt(variance) / max(mean, 1e-8f)
        val sorted = levels.copyOf()
        sorted.sort()
        val p15 = sorted[(0.15f * (nFrames - 1)).roundToInt()]
        val p85 = sorted[(0.85f * (nFrames - 1)).roundToInt()]
        val range = p85 / max(p15, 1e-8f)
        val burstThresh = max(speechRms, p15 * BURST_RELATIVE)
        var burstMs = 0
        var run = 0
        var longest = 0
        f = 0
        while (f < nFrames) {
            if (levels[f] >= burstThresh) {
                burstMs += PRESENCE_FRAME_MS
                run += PRESENCE_FRAME_MS
                if (run > longest) longest = run
            } else {
                run = 0
            }
            f++
        }
        val accepted =
            (cv >= STEADY_CV || range >= STEADY_RANGE) &&
                ((longest >= MIN_RUN_MS && burstMs >= MIN_BURST_MS) ||
                    (p85 >= speechRms && mean >= softMean))
        return SpeechPresence(accepted, level, speechRms, mean, cv, p85, burstMs)
    }

    fun hasSpeechLikeSignal(
        input: FloatArray,
        sampleRate: Int,
        presenceLevel: Int = PRESENCE_LEVEL_DEFAULT,
    ): Boolean = measureSpeechPresence(input, sampleRate, presenceLevel).accepted

    fun recentRmsS16le(pcm: ByteArray, windowSamples: Int): Float {
        val n = pcm.size / 2
        if (n <= 0) return 0f
        val take = max(1, windowSamples).coerceAtMost(n)
        val start = n - take
        var sum = 0.0
        var i = start
        while (i < n) {
            val s = readS16(pcm, i) / 32768.0
            sum += s * s
            i++
        }
        return sqrt(sum / take).toFloat()
    }

    internal fun rms(x: FloatArray): Float {
        if (x.isEmpty()) return 0f
        var sum = 0.0
        for (v in x) sum += v * v
        return sqrt(sum / x.size).toFloat()
    }

    private fun frameRms(x: FloatArray, start: Int, len: Int): Float {
        var sum = 0.0
        var i = start
        val end = start + len
        while (i < end) {
            val v = x[i]
            sum += v * v
            i++
        }
        return sqrt(sum / len).toFloat()
    }

    private fun readS16(pcm: ByteArray, index: Int): Int {
        val lo = pcm[index * 2].toInt() and 0xff
        val hi = pcm[index * 2 + 1].toInt()
        return (hi shl 8) or lo
    }

    private fun writeS16(out: ByteArray, index: Int, sample: Int) {
        val clamped = sample.coerceIn(-32768, 32767)
        out[index * 2] = (clamped and 0xff).toByte()
        out[index * 2 + 1] = ((clamped shr 8) and 0xff).toByte()
    }

    private val SQRT2 = sqrt(2.0)

    private fun emptyPresence(level: Int, speechRms: Float) =
        SpeechPresence(false, level, speechRms, 0f, 0f, 0f, 0)
}
