package app.sepzok.plugin.orientation

import android.content.pm.ActivityInfo
import app.sepzok.plugin.HostActivitySession
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test

class OrientationPluginTest {
    @Test
    fun setLandscapeUsesTheSessionOnTheCallingThread() {
        val session = FakeSession()
        val raw = OrientationPlugin.handle(session, "set", """{"orientation":"landscape"}""")
        val body = JSONObject(raw)
        assertEquals(true, body.getBoolean("ok"))
        assertEquals("landscape", body.getJSONObject("body").getString("orientation"))
        assertEquals(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE, session.orientation)
    }

    @Test
    fun clearSnapsToPortrait() {
        val session = FakeSession()
        OrientationPlugin.handle(session, "clear", "{}")
        assertEquals(ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT, session.orientation)
    }

    @Test
    fun unknownOrientationIsRejected() {
        val raw = OrientationPlugin.handle(FakeSession(), "set", """{"orientation":"spin"}""")
        assertEquals(400, JSONObject(raw).getInt("status"))
    }

    private class FakeSession : HostActivitySession {
        var orientation: Int = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED

        override fun setRequestedOrientation(orientation: Int) {
            this.orientation = orientation
        }

        override val packageName: String = "app.sepzok.test"

        override fun checkSelfPermission(permission: String): Int = 0

        override fun shouldShowRequestPermissionRationale(permission: String): Boolean = false

        override fun requestRuntimePermissions(
            permissions: Array<String>,
            onResult: (Map<String, Boolean>) -> Unit,
        ) = Unit

        override fun startActivity(intent: android.content.Intent): Boolean = false

        override fun launchForResult(
            intent: android.content.Intent,
            onResult: (resultCode: Int, data: android.content.Intent?) -> Unit,
        ) = Unit

        override fun openApplicationSettings() = Unit

        override fun postPageEvent(eventName: String, detailJson: String) = Unit

        override fun runOnMain(block: () -> Unit) = Unit

        override fun addResumeListener(listener: () -> Unit): () -> Unit = {}

        override fun notificationsEnabled(): Boolean = true

        override fun canScheduleExactAlarms(): Boolean = true

        override fun canUseFullScreenIntent(): Boolean = true
    }
}
