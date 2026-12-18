package app.sepzok.runtime.lan

import java.io.File
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class DeliveryCacheTest {
    @get:Rule
    val tmp = TemporaryFolder()

    @Test
    fun oversizedCameraFieldLeavesTheBridgeJson() {
        val filesDir = tmp.newFolder("files")
        val raw = "AAAA".repeat(13_000)
        val res =
            JSONObject()
                .put(
                    "body",
                    JSONObject().put("imageBase64", raw).put("mime", "image/jpeg"),
                )
        val out = DeliveryCache.spill(filesDir, "device.camera", res)
        val body = out.getJSONObject("body")
        assertFalse(body.has("imageBase64"))
        assertFalse(out.toString().contains(raw))
        val handle = body.getString("deliveryHandle")
        assertTrue(handle.startsWith(DeliveryCache.HANDLE_PREFIX))
        val id = handle.removePrefix(DeliveryCache.HANDLE_PREFIX)
        assertTrue(DeliveryCache.resolve(filesDir, id)!!.isFile)
    }

    @Test
    fun rejectsPathEscape() {
        val filesDir = tmp.newFolder("files")
        assertNull(DeliveryCache.resolve(filesDir, "../secret"))
        assertNull(DeliveryCache.resolve(filesDir, "a/../../etc"))
        assertNull(DeliveryCache.resolve(filesDir, "missing"))
    }

    @Test
    fun evictsOldestPastTheFileCap() {
        val filesDir = tmp.newFolder("files")
        val ids = mutableListOf<String>()
        val base = 1_700_000_000_000L
        repeat(DeliveryCache.MAX_FILES) { index ->
            val id = DeliveryCache.write(filesDir, "QQ==", "image/jpeg")
            ids += id
            DeliveryCache.resolve(filesDir, id)!!.setLastModified(base + index * 1000L)
        }
        repeat(2) {
            ids += DeliveryCache.write(filesDir, "QQ==", "image/jpeg")
        }
        assertNull(DeliveryCache.resolve(filesDir, ids.first()))
        assertTrue(DeliveryCache.resolve(filesDir, ids.last())!!.isFile)
        val left = File(filesDir, "delivery").listFiles { f -> f.isFile && !f.name.endsWith(".type") }
        assertEquals(DeliveryCache.MAX_FILES, left!!.size)
    }
}
