package app.sepzok.plugin.permissions

import android.content.Intent
import android.content.pm.PackageManager
import app.sepzok.plugin.HostActivitySession
import app.sepzok.plugin.HostContext
import app.sepzok.plugin.PluginRegistry
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class HostPermissionsPluginTest {
    @After
    fun tearDown() {
        PluginRegistry.resetForTests()
    }

    @Test
    fun locationIsUnavailableWhenTheHostTurnsItOff() {
        val session = FakeSession(granted = true)
        val raw =
            HostPermissionsPlugin.handle(
                FakeHost(session) { false },
                "status",
                """{"group":"location"}""",
            )
        val body = JSONObject(raw).getJSONObject("body")
        assertEquals("unavailable", body.getString("status"))
        assertTrue(session.events.isEmpty())
    }

    @Test
    fun grantedMicrophoneReportsGrantedAndRequestPostsThePageEvent() {
        val session = FakeSession(granted = true)
        val status =
            JSONObject(
                HostPermissionsPlugin.handle(
                    FakeHost(session) { true },
                    "status",
                    """{"group":"microphone"}""",
                ),
            )
        assertEquals("granted", status.getJSONObject("body").getString("status"))
        val request =
            JSONObject(
                HostPermissionsPlugin.handle(
                    FakeHost(session) { true },
                    "request",
                    """{"group":"microphone"}""",
                ),
            )
        assertEquals(true, request.getJSONObject("body").getBoolean("pending"))
        assertEquals(1, session.events.size)
        assertEquals("sepzok-host-permission", session.events[0].first)
        val detail = JSONObject(session.events[0].second)
        assertEquals("microphone", detail.getString("group"))
        assertTrue(detail.getBoolean("granted"))
        assertEquals(0, session.permissionRequests)
    }

    @Test
    fun missingMicrophoneAsksTheActivityLauncherOnce() {
        val session = FakeSession(granted = false)
        HostPermissionsPlugin.handle(
            FakeHost(session) { true },
            "request",
            """{"group":"microphone"}""",
        )
        assertEquals(1, session.permissionRequests)
        assertEquals(1, session.events.size)
        assertFalse(JSONObject(session.events[0].second).getBoolean("granted"))
    }

    @Test
    fun openSettingsUsesTheActivitySession() {
        val session = FakeSession(granted = true)
        val raw =
            HostPermissionsPlugin.handle(FakeHost(session) { true }, "openSettings", "{}")
        assertEquals(true, JSONObject(raw).getJSONObject("body").getBoolean("opened"))
        assertEquals(1, session.settingsOpens)
    }

    @Test
    fun registeredPluginRejectsMethodsOutsideTheContract() {
        val session = FakeSession(granted = true)
        HostPermissionsPlugin.register(FakeHost(session) { true })
        val raw = PluginRegistry.call("host-permissions", "nope", "{}")
        assertTrue(raw.contains("unknown method"))
    }

    private class FakeHost(
        private val session: HostActivitySession,
        private val on: (String) -> Boolean,
    ) : HostContext {
        override val appContext: android.content.Context
            get() = error("unused")

        override fun activitySession(): HostActivitySession = session

        override fun editionOn(capabilityId: String): Boolean = on(capabilityId)
    }

    private class FakeSession(private val granted: Boolean) : HostActivitySession {
        val events = mutableListOf<Pair<String, String>>()
        var permissionRequests = 0
        var settingsOpens = 0

        override val packageName: String = "app.sepzok.runtime"

        override fun checkSelfPermission(permission: String): Int =
            if (granted) PackageManager.PERMISSION_GRANTED else PackageManager.PERMISSION_DENIED

        override fun shouldShowRequestPermissionRationale(permission: String): Boolean = false

        override fun requestRuntimePermissions(
            permissions: Array<String>,
            onResult: (Map<String, Boolean>) -> Unit,
        ) {
            permissionRequests += 1
            onResult(permissions.associateWith { granted })
        }

        override fun startActivity(intent: Intent): Boolean = false

        override fun launchForResult(intent: Intent, onResult: (resultCode: Int, data: Intent?) -> Unit) = Unit

        override fun openApplicationSettings() {
            settingsOpens += 1
        }

        override fun postPageEvent(eventName: String, detailJson: String) {
            events.add(eventName to detailJson)
        }

        override fun runOnMain(block: () -> Unit) {
            block()
        }

        override fun addResumeListener(listener: () -> Unit): () -> Unit = {}

        override fun notificationsEnabled(): Boolean = true

        override fun canScheduleExactAlarms(): Boolean = true

        override fun canUseFullScreenIntent(): Boolean = true
    }
}
