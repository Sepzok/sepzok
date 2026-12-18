package app.sepzok.plugin.sensor

import app.sepzok.plugin.SensorCaptureBridge
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicReference
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SensorCapturePluginTest {
    @After
    fun tearDown() {
        SensorCapturePlugin.resetForTests()
    }

    @Test
    fun completeWithoutAHostTokenIsRefused() {
        val applied = AtomicReference<Boolean?>(null)
        SensorCaptureBridge.accept = { token, allowed ->
            if (token != "host-token") {
                false
            } else {
                applied.set(allowed)
                true
            }
        }
        for (body in listOf(
            """{"allowed":true}""",
            """{"token":"","allowed":true}""",
            """{"token":"other","allowed":true}""",
        )) {
            val denied = JSONObject(SensorCapturePlugin.handle("complete", body))
            assertFalse(denied.getBoolean("ok"))
            assertEquals(403, denied.getInt("status"))
            assertEquals("仅宿主页面可确认采集", denied.getJSONObject("body").getString("error"))
        }
        assertNull(applied.get())
    }

    @Test
    fun completeWithoutAHostHookIsRefused() {
        val denied = JSONObject(
            SensorCapturePlugin.handle("complete", """{"token":"host-token","allowed":true}"""),
        )
        assertFalse(denied.getBoolean("ok"))
        assertEquals(403, denied.getInt("status"))
    }

    @Test
    fun completeWithTheHostTokenRecordsTheChoice() {
        SensorCaptureBridge.accept = { token, _ -> token == "host-token" }
        val allow = SensorCapturePlugin.handle(
            "complete",
            """{"token":"host-token","allowed":true}""",
        )
        assertEquals(true, JSONObject(allow).getJSONObject("body").getBoolean("allowed"))
        val deny = SensorCapturePlugin.handle(
            "complete",
            """{"token":"host-token","allowed":false}""",
        )
        assertTrue(JSONObject(deny).getBoolean("ok"))
        assertEquals(false, JSONObject(deny).getJSONObject("body").getBoolean("allowed"))
    }

    @Test
    fun awaitReleasesWhenCompleteArrives() {
        val posted = AtomicBoolean(false)
        val worker =
            Thread {
                val ok =
                    SensorCapturePlugin.await("""{"slot":"speech.mic"}""") {
                        posted.set(true)
                        SensorCapturePlugin.complete(true)
                        true
                    }
                assertTrue(ok)
            }
        worker.start()
        worker.join(5_000)
        assertFalse(worker.isAlive)
        assertTrue(posted.get())
    }
}
