package app.sepzok.runtime.speech

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import kotlin.math.max

/**
 * Play in-memory WAV on a dedicated thread so TTS never enters the WebView.
 */
class SpeechPlayback(
    private val onEnded: () -> Unit,
) {
    private val playExecutor = Executors.newSingleThreadExecutor()
    private val lock = Any()
    private val generation = AtomicInteger(0)
    private var track: AudioTrack? = null

    @Volatile
    var playing: Boolean = false
        private set

    fun playWav(wav: ByteArray) {
        val decoded = SpeechPcm.pcmFromWavS16le(wav)
        if (decoded == null) {
            playing = false
            return
        }
        val gen = generation.incrementAndGet()
        playing = true
        playExecutor.execute { playPcm(decoded, gen) }
    }

    fun stop() {
        generation.incrementAndGet()
        releaseTrack()
    }

    fun shutdown() {
        stop()
        playExecutor.shutdownNow()
    }

    private fun playPcm(decoded: SpeechPcm.WavPcm, gen: Int) {
        if (gen != generation.get()) return
        val minBuf =
            AudioTrack.getMinBufferSize(
                decoded.sampleRate,
                AudioFormat.CHANNEL_OUT_MONO,
                AudioFormat.ENCODING_PCM_16BIT,
            )
        if (minBuf <= 0) {
            if (gen == generation.get()) playing = false
            return
        }
        val created =
            try {
                AudioTrack.Builder()
                    .setAudioAttributes(
                        AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_MEDIA)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                            .build(),
                    )
                    .setAudioFormat(
                        AudioFormat.Builder()
                            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                            .setSampleRate(decoded.sampleRate)
                            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                            .build(),
                    )
                    .setBufferSizeInBytes(max(minBuf, 4096))
                    .setTransferMode(AudioTrack.MODE_STREAM)
                    .build()
            } catch (_: Throwable) {
                if (gen == generation.get()) playing = false
                return
            }
        synchronized(lock) {
            if (gen != generation.get()) {
                created.release()
                return
            }
            track?.release()
            track = created
            playing = true
        }
        val frames = decoded.pcm.size / 2
        val latch = CountDownLatch(1)
        if (frames > 0) {
            created.notificationMarkerPosition = frames
            created.setPlaybackPositionUpdateListener(
                object : AudioTrack.OnPlaybackPositionUpdateListener {
                    override fun onMarkerReached(t: AudioTrack?) {
                        latch.countDown()
                    }

                    override fun onPeriodicNotification(t: AudioTrack?) {}
                },
            )
        }
        created.play()
        var offset = 0
        val pcm = decoded.pcm
        val chunk = 4096
        while (offset < pcm.size) {
            if (gen != generation.get()) break
            val n = minOf(chunk, pcm.size - offset)
            val written = created.write(pcm, offset, n)
            if (written <= 0) break
            offset += written
        }
        val durationMs =
            if (decoded.sampleRate > 0) {
                (frames * 1000L / decoded.sampleRate) + 400L
            } else {
                400L
            }
        if (gen == generation.get() && frames > 0) {
            latch.await(durationMs, TimeUnit.MILLISECONDS)
        }
        if (gen != generation.get()) {
            releaseTrackIf(created)
            return
        }
        try {
            created.stop()
        } catch (_: Throwable) {
        }
        releaseTrackIf(created)
        if (gen == generation.get()) onEnded()
    }

    private fun releaseTrackIf(created: AudioTrack) {
        synchronized(lock) {
            if (track !== created) return
            try {
                created.release()
            } catch (_: Throwable) {
            }
            track = null
            playing = false
        }
    }

    private fun releaseTrack() {
        synchronized(lock) {
            try {
                track?.pause()
                track?.flush()
                track?.stop()
            } catch (_: Throwable) {
            }
            try {
                track?.release()
            } catch (_: Throwable) {
            }
            track = null
            playing = false
        }
    }
}
