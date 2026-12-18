package app.sepzok.plugin.device

import app.sepzok.plugin.HostActivitySession
import app.sepzok.runtime.device.DeviceCore
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test

class DevicePluginTest {
    @Test
    fun unknownMethodIsRejected() {
        val raw = DevicePlugin.handle(DeviceCore(FakeSession()), "spin", "{}")
        val body = JSONObject(raw)
        assertEquals(false, body.getBoolean("ok"))
        assertEquals(400, body.getInt("status"))
    }

    @Test
    fun keepAwakeRunsOnTheSessionAndCounts() {
        val session = FakeSession()
        val core = DeviceCore(session)
        val raw = DevicePlugin.handle(core, "keepAwake", "{}")
        assertEquals(true, JSONObject(raw).getBoolean("ok"))
        assertEquals(listOf(true), session.screenOn)
        val released = DevicePlugin.handle(core, "releaseAwake", "{}")
        assertEquals(true, JSONObject(released).getJSONObject("body").getBoolean("idle"))
        assertEquals(listOf(true, false), session.screenOn)
    }

    @Test
    fun availableDoesNotClaimAMissingVibrator() {
        val raw = DevicePlugin.handle(DeviceCore(FakeSession()) { null }, "vibrate", """{"pattern":[20]}""")
        val body = JSONObject(raw).getJSONObject("body")
        assertEquals(false, body.getBoolean("ok"))
        assertEquals("unsupported", body.getString("reason"))
    }

    private class FakeSession : HostActivitySession {
        val screenOn = mutableListOf<Boolean>()

        override fun setKeepScreenOn(on: Boolean) {
            screenOn.add(on)
        }

        override val packageName: String = "app.sepzok.test"

        override fun checkSelfPermission(permission: String): Int = 0

        override fun shouldShowRequestPermissionRationale(permission: String): Boolean = false

        override fun requestRuntimePermissions(
            permissions: Array<String>,
            onResult: (Map<String, Boolean>) -> Unit,
        ) {
            onResult(emptyMap())
        }

        override fun startActivity(intent: android.content.Intent): Boolean = false

        override fun launchForResult(
            intent: android.content.Intent,
            onResult: (resultCode: Int, data: android.content.Intent?) -> Unit,
        ) = Unit

        override fun openApplicationSettings() = Unit

        override fun postPageEvent(eventName: String, detailJson: String) = Unit

        override fun runOnMain(block: () -> Unit) {
            block()
        }

        override fun addResumeListener(listener: () -> Unit): () -> Unit = {}

        override fun notificationsEnabled(): Boolean = true

        override fun canScheduleExactAlarms(): Boolean = true

        override fun canUseFullScreenIntent(): Boolean = true
    }
}
