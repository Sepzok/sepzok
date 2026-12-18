package app.sepzok.runtime.ondevice

import java.io.ByteArrayInputStream
import java.util.Base64
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class HandoverStoreTest {
    @get:Rule
    val tmp = TemporaryFolder()

    @Test
    fun writeChunksThenReadIncomingCopy() {
        val filesDir = tmp.newFolder("files")
        val store = HandoverStore(filesDir)
        val began = store.beginWrite()
        val id = began.getString("id")
        val payload = ByteArray(8) { it.toByte() }
        val b64 = Base64.getEncoder().encodeToString(payload)
        store.appendWrite(id, b64)
        val done = store.finishWrite(id)
        assertTrue(done.getBoolean("ready"))
        assertEquals(8L, done.getLong("bytes"))
        assertTrue(store.outgoingReady())

        val incoming = HandoverStore(filesDir)
        val copied = incoming.copyStreamToIncoming(ByteArrayInputStream(payload))
        assertEquals(8L, copied.getLong("bytes"))
        val chunk = incoming.readIncomingChunk(0, 256)
        assertEquals(8, chunk.getInt("bytes"))
        assertTrue(chunk.getBoolean("done"))
        val decoded = Base64.getDecoder().decode(chunk.getString("base64"))
        assertEquals(payload.toList(), decoded.toList())
    }
}
