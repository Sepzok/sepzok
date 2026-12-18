package app.sepzok.runtime.speech

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.PI
import kotlin.math.sin

class SpeechRecordProbeTest {
    @Test
    fun clampToAllowlistPicksNearest() {
        assertEquals(1024, SpeechRecordProbe.clampToAllowlist(1000, SpeechRecordProbe.LENGTHS, 1024))
        assertEquals(256, SpeechRecordProbe.clampToAllowlist(300, SpeechRecordProbe.LENGTHS, 1024))
        assertEquals(64, SpeechRecordProbe.clampToAllowlist(50, SpeechRecordProbe.BAR_COUNTS, 32))
        assertEquals(20, SpeechRecordProbe.clampToAllowlist(25, SpeechRecordProbe.HOP_MS, 40))
    }

    @Test
    fun samplesPerHopMatchesContract() {
        assertEquals(640, SpeechRecordProbe.samplesPerHop(16_000, 40))
        assertEquals(320, SpeechRecordProbe.samplesPerHop(16_000, 20))
    }

    @Test
    fun probeRmsBarsSamplesShapes() {
        val rate = 16_000
        val pcm = sinePcm(rate, rate / 4, 440.0, 0.4)
        val rms = SpeechRecordProbe.probe(pcm, rate, "rms", 1024, 32)
        assertEquals("rms", rms.getString("detail"))
        assertTrue(rms.getDouble("rms") > 0.05)
        assertFalse(rms.has("spectrum"))
        assertFalse(rms.has("f0Hz"))

        val bars = SpeechRecordProbe.probe(pcm, rate, "bars", 1024, 16)
        assertEquals("bars", bars.getString("detail"))
        assertEquals(16, bars.getJSONArray("bars").length())
        assertEquals(16, bars.getInt("barCount"))

        val samples = SpeechRecordProbe.probe(pcm, rate, "samples", 512, 32)
        assertEquals("samples", samples.getString("detail"))
        assertEquals(512, samples.getJSONArray("samples").length())
        assertEquals(512, samples.getInt("length"))
    }

    @Test(expected = IllegalArgumentException::class)
    fun probeRejectsUnknownDetail() {
        SpeechRecordProbe.probe(ByteArray(0), 16_000, "spectrum", 1024, 32)
    }

    @Test
    fun backlogDropsIntermediateHops() {
        val need = SpeechRecordProbe.samplesPerHop(16_000, 40) * 2
        var pending = need * 3
        var dropped = 0
        var emitted = 0
        while (pending >= need) {
            pending -= need
            if (pending >= need) dropped += 1 else emitted += 1
        }
        assertEquals(1, emitted)
        assertEquals(2, dropped)
        assertEquals(0, pending)
    }

    private fun sinePcm(rate: Int, samples: Int, hz: Double, amp: Double): ByteArray {
        val out = ByteArray(samples * 2)
        for (i in 0 until samples) {
            val v = (amp * sin(2.0 * PI * hz * i / rate)).coerceIn(-1.0, 1.0)
            val s = (v * 32767.0).toInt().toShort()
            out[i * 2] = (s.toInt() and 0xff).toByte()
            out[i * 2 + 1] = ((s.toInt() shr 8) and 0xff).toByte()
        }
        return out
    }
}
