package app.sepzok.runtime.speech

import kotlin.math.PI
import kotlin.math.sin
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class SpeechPcmTest {
    @Test
    fun downsample48kTo16kMatchesLength() {
        val pcm = ByteArray(4800 * 2)
        val down = SpeechPcm.downsampleS16le(pcm, 48_000, 16_000)
        assertEquals(1600 * 2, down.size)
    }

    @Test
    fun encodeWavWritesCanonicalHeader() {
        val pcm = byteArrayOf(0, 0, -24, 3, 24, -4)
        val wav = SpeechPcm.encodeWavPcmS16le(pcm, SpeechPcm.TARGET_RATE)
        assertEquals("RIFF", ascii(wav, 0, 4))
        assertEquals("WAVE", ascii(wav, 8, 4))
        assertEquals("fmt ", ascii(wav, 12, 4))
        assertEquals("data", ascii(wav, 36, 4))
        assertEquals(1, u16(wav, 20))
        assertEquals(1, u16(wav, 22))
        assertEquals(SpeechPcm.TARGET_RATE, u32(wav, 24))
        assertEquals(16, u16(wav, 34))
        assertEquals(pcm.size, u32(wav, 40))
        assertEquals(44 + pcm.size, wav.size)
    }

    @Test
    fun highPassRemovesDcAndRumble() {
        val dc = FloatArray(16_000) { 0.4f }
        SpeechPcm.highPassInPlace(dc, 16_000, 100f)
        assertTrue(SpeechPcm.rms(dc.copyOfRange(2_000, dc.size)) < 0.02f)

        val rumble = sineFloat(16_000, 16_000, 40.0, 0.25)
        val before = SpeechPcm.rms(rumble)
        SpeechPcm.highPassInPlace(rumble, 16_000, 100f)
        assertTrue(SpeechPcm.rms(rumble) / before < 0.2)
    }

    @Test
    fun denoiseAttenuatesRumbleMoreThanSpeechTone() {
        val rate = 16_000
        val rumble = sinePcm(rate, rate, 40.0, 0.25)
        val speech = sinePcm(rate, rate, 280.0, 0.28)
        val rumbleRatio = rmsPcm(SpeechPcm.denoiseS16le(rumble, rate)) / rmsPcm(rumble)
        val speechRatio = rmsPcm(SpeechPcm.denoiseS16le(speech, rate)) / rmsPcm(speech)
        assertTrue("rumble should drop, ratio=$rumbleRatio", rumbleRatio < 0.25)
        assertTrue("speech tone should survive, ratio=$speechRatio", speechRatio > 0.7)
        assertTrue(rumbleRatio < speechRatio)
    }

    @Test
    fun gateAttenuatesNearSilentLeadIn() {
        val rate = 16_000
        val n = rate
        val orig = FloatArray(n)
        for (i in 0 until n / 2) orig[i] = 0.008f * if (i % 2 == 0) 1f else -1f
        for (i in n / 2 until n) {
            orig[i] = (0.35 * sin(2.0 * PI * 280.0 * (i - n / 2) / rate)).toFloat()
        }
        val x = orig.copyOf()
        val leadBefore = SpeechPcm.rms(x.copyOfRange(0, n / 2))
        val speechBefore = SpeechPcm.rms(x.copyOfRange(n / 2, n))
        SpeechPcm.gatePausesInPlace(x, rate)
        assertTrue(SpeechPcm.rms(x.copyOfRange(0, n / 2)) / leadBefore < 0.4)
        assertTrue(SpeechPcm.rms(x.copyOfRange(n / 2, n)) / speechBefore > 0.85)
        var maxJump = 0f
        for (i in 1 until n / 2) {
            val prev = if (orig[i - 1] == 0f) 0f else x[i - 1] / orig[i - 1]
            val cur = if (orig[i] == 0f) 0f else x[i] / orig[i]
            val jump = kotlin.math.abs(cur - prev)
            if (jump > maxJump) maxJump = jump
        }
        assertTrue("gain jump $maxJump", maxJump < 0.05f)
    }

    @Test
    fun gateDoesNotEatSoftSpeechBeforeALouderWord() {
        val rate = 16_000
        val n = rate
        val x = FloatArray(n)
        for (i in 0 until n / 2) {
            x[i] = (0.06 * sin(2.0 * PI * 280.0 * i / rate)).toFloat()
        }
        for (i in n / 2 until n) {
            x[i] = (0.35 * sin(2.0 * PI * 280.0 * (i - n / 2) / rate)).toFloat()
        }
        val softBefore = SpeechPcm.rms(x.copyOfRange(0, n / 2))
        SpeechPcm.gatePausesInPlace(x, rate)
        assertTrue(SpeechPcm.rms(x.copyOfRange(0, n / 2)) / softBefore > 0.9f)
    }

    @Test
    fun presenceRejectsSteadyAmbientAndAcceptsUtterance() {
        val rate = 16_000
        val ambient = FloatArray(rate) { i -> if (i % 2 == 0) 0.04f else -0.04f }
        assertTrue(!SpeechPcm.hasSpeechLikeSignal(ambient, rate))
        assertTrue(!SpeechPcm.hasSpeechLikeSignal(sineFloat(rate, rate, 40.0, 0.25), rate))
        assertTrue(!SpeechPcm.hasSpeechLikeSignal(sineFloat(rate, rate, 280.0, 0.2), rate))

        assertTrue(SpeechPcm.hasSpeechLikeSignal(utteredFloat(rate, 0.28), rate))
        assertTrue(SpeechPcm.hasSpeechLikeSignal(utteredFloat(rate, 0.07), rate))
        assertTrue(SpeechPcm.hasSpeechLikeSignal(utteredFloat(rate, 0.02), rate))
        assertTrue(SpeechPcm.hasSpeechLikeSignal(utteredFloat(rate, 0.015), rate))
        assertTrue(SpeechPcm.hasSpeechLikeSignal(utteredFloat(rate, 0.015), rate, 50))
        assertTrue(!SpeechPcm.hasSpeechLikeSignal(utteredFloat(rate, 0.015), rate, 100))
        assertEquals(0.004f, SpeechPcm.speechRmsForPresenceLevel(50), 1e-6f)
        assertTrue(SpeechPcm.speechRmsForCeilingLevel(88) > SpeechPcm.speechRmsForPresenceLevel(50))
        val band = SpeechPcm.clampPresenceBand(95, 90, true)
        assertEquals(95, band.first)
        assertEquals(100, band.second)
    }

    @Test
    fun presenceAcceptsQuietContinuousSpeechAboveTheFloor() {
        // 轻声说话: continuous, low-modulation, no hard pause gaps. The raw
        // recent RMS (live meter) sits above the floor tick, but the old
        // cv/range bar (0.12 / 1.8) classified it as flat ambient and returned empty.
        val rate = 16_000
        val clip = mandarinLikeFloat(rate * 6 / 5, rate, 0.02, 110.0, 0.003)
        val presence = SpeechPcm.measureSpeechPresence(clip, rate, 50)
        assertTrue("quiet continuous speech should pass, ${presence.skipMessage()}", presence.accepted)
        assertTrue(presence.p85 >= SpeechPcm.speechRmsForPresenceLevel(50))
    }

    @Test
    fun presenceStillRejectsFlatFanAndTonesAfterRelaxedBar() {
        val rate = 16_000
        assertTrue(!SpeechPcm.hasSpeechLikeSignal(whiteNoiseFloat(rate, 0.04), rate))
        assertTrue(!SpeechPcm.hasSpeechLikeSignal(sineFloat(rate, rate, 40.0, 0.25), rate))
        assertTrue(!SpeechPcm.hasSpeechLikeSignal(sineFloat(rate, rate, 280.0, 0.2), rate))
    }

    @Test
    fun peakGateKeepsQuietTalkAndAttenuatesAShout() {
        val rate = 16_000
        val clip = utteredFloat(rate, 0.02)
        val from = rate * 48 / 100
        val to = rate * 62 / 100
        for (i in from until to) {
            clip[i] = (0.45 * sin(2.0 * PI * 280.0 * i / rate)).toFloat()
        }
        val before = SpeechPcm.rms(clip.copyOfRange(from, to))
        SpeechPcm.gatePeaksInPlace(clip, rate, SpeechPcm.speechRmsForCeilingLevel(50))
        assertTrue(SpeechPcm.rms(clip.copyOfRange(from, to)) < before * 0.35f)
        assertTrue(SpeechPcm.hasSpeechLikeSignal(clip, rate, 50))
    }

    @Test
    fun recentRmsUsesTheTailWindow() {
        val quiet = sinePcm(1_600, 16_000, 280.0, 0.01)
        val loud = sinePcm(400, 16_000, 280.0, 0.4)
        val pcm = quiet + loud
        val tail = SpeechPcm.recentRmsS16le(pcm, 400)
        val all = SpeechPcm.recentRmsS16le(pcm, 2_000)
        assertTrue("tail=$tail all=$all", tail > all)
        assertTrue(tail > 0.2f)
        assertEquals(0f, SpeechPcm.recentRmsS16le(ByteArray(0), 80), 0f)
    }

    @Test
    fun concatWavJoinsPcmAndKeepsRate() {
        val a = SpeechPcm.encodeWavPcmS16le(byteArrayOf(1, 0, 2, 0), 16_000)
        val b = SpeechPcm.encodeWavPcmS16le(byteArrayOf(3, 0, 4, 0), 16_000)
        val out = SpeechPcm.concatWavS16le(listOf(a, b))
        val decoded = SpeechPcm.pcmFromWavS16le(out)!!
        assertEquals(16_000, decoded.sampleRate)
        assertEquals(8, decoded.pcm.size)
        assertEquals(1, decoded.pcm[0].toInt())
        assertEquals(4, decoded.pcm[6].toInt())
    }

    @Test
    fun denoiseShortClipDoesNotThrow() {
        val pcm = sinePcm(64, 16_000, 280.0, 0.2)
        val out = SpeechPcm.denoiseS16le(pcm, 16_000)
        assertEquals(pcm.size, out.size)
    }

    private fun utteredFloat(rate: Int, amp: Double, noise: Double = 0.006): FloatArray {
        val n = rate
        val out = FloatArray(n)
        val on1 = n * 15 / 100
        val off = n * 45 / 100
        val on2 = n * 70 / 100
        val on2End = n * 95 / 100
        for (i in 0 until n) {
            val speak = (i in on1 until off) || (i in on2 until on2End)
            out[i] =
                if (speak) {
                    (amp * sin(2.0 * PI * 280.0 * i / rate)).toFloat()
                } else if (i % 2 == 0) {
                    noise.toFloat()
                } else {
                    (-noise).toFloat()
                }
        }
        return out
    }

    private fun sineFloat(n: Int, rate: Int, hz: Double, amp: Double): FloatArray {
        val out = FloatArray(n)
        for (i in 0 until n) out[i] = (amp * sin(2.0 * PI * hz * i / rate)).toFloat()
        return out
    }

    /** Continuous soft speech: syllable-rate AM, no hard pauses, low-freq rich. */
    private fun mandarinLikeFloat(n: Int, rate: Int, amp: Double, f0: Double, noise: Double): FloatArray {
        val out = FloatArray(n)
        for (i in 0 until n) {
            val t = i.toDouble() / rate
            val syll = 0.65 + 0.35 * kotlin.math.abs(kotlin.math.sin(2.0 * PI * 5.0 * t))
            out[i] = (
                amp * syll *
                    (1.0 * sin(2.0 * PI * f0 * i / rate) +
                        0.3 * sin(2.0 * PI * 700.0 * i / rate) +
                        0.18 * sin(2.0 * PI * 1500.0 * i / rate) +
                        0.1 * sin(2.0 * PI * 2600.0 * i / rate))
                ).toFloat()
            if (i % 4 == 0) out[i] += (if (i % 2 == 0) noise else -noise).toFloat()
        }
        return out
    }

    private fun whiteNoiseFloat(n: Int, amp: Double, seed: Int = 1): FloatArray {
        val out = FloatArray(n)
        var s = seed.toLong() and 0xffffffffL
        for (i in 0 until n) {
            s = (s * 1664525L + 1013904223L) and 0xffffffffL
            val r = (s.toDouble() / 0xffffffffL) * 2.0 - 1.0
            out[i] = (amp * r).toFloat()
        }
        return out
    }

    private fun sinePcm(n: Int, rate: Int, hz: Double, amp: Double): ByteArray {
        val out = ByteArray(n * 2)
        for (i in 0 until n) {
            val s = (amp * sin(2.0 * PI * hz * i / rate) * 32767.0).toInt().coerceIn(-32768, 32767)
            out[i * 2] = (s and 0xff).toByte()
            out[i * 2 + 1] = ((s shr 8) and 0xff).toByte()
        }
        return out
    }

    private fun rmsPcm(pcm: ByteArray): Double {
        val n = pcm.size / 2
        if (n <= 0) return 0.0
        var sum = 0.0
        for (i in 0 until n) {
            val lo = pcm[i * 2].toInt() and 0xff
            val hi = pcm[i * 2 + 1].toInt()
            val s = ((hi shl 8) or lo) / 32768.0
            sum += s * s
        }
        return kotlin.math.sqrt(sum / n)
    }

    private fun ascii(buf: ByteArray, start: Int, n: Int): String =
        buf.copyOfRange(start, start + n).toString(Charsets.US_ASCII)

    private fun u16(buf: ByteArray, offset: Int): Int =
        (buf[offset].toInt() and 0xff) or ((buf[offset + 1].toInt() and 0xff) shl 8)

    private fun u32(buf: ByteArray, offset: Int): Int =
        (buf[offset].toInt() and 0xff) or
            ((buf[offset + 1].toInt() and 0xff) shl 8) or
            ((buf[offset + 2].toInt() and 0xff) shl 16) or
            ((buf[offset + 3].toInt() and 0xff) shl 24)
}
