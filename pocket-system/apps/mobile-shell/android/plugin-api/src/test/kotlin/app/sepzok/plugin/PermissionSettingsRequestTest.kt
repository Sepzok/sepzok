package app.sepzok.plugin

import android.content.Intent
import android.content.pm.PackageManager
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PermissionSettingsRequestTest {
    @Test
    fun exactAlarmSettingsWaitForResumeBeforeFinishing() {
        val session = FakeSession(canExact = false)
        var finished = 0
        PermissionSettingsRequest.continueAfterRuntime(session, fullScreenIntent = false) {
            finished += 1
        }
        assertEquals(0, finished)
        assertEquals(1, session.started.size)
        session.resume()
        assertEquals(1, finished)
        session.resume()
        assertEquals(1, finished)
    }

    @Test
    fun grantedAlarmsFinishWithoutSettings() {
        val session = FakeSession(canExact = true)
        var finished = 0
        PermissionSettingsRequest.continueAfterRuntime(session, fullScreenIntent = true) {
            finished += 1
        }
        assertEquals(1, finished)
        assertTrue(session.started.isEmpty())
        assertTrue(session.resumeListeners.isEmpty())
    }

    private class FakeSession(private val canExact: Boolean) : HostActivitySession {
        val started = mutableListOf<Intent>()
        val resumeListeners = mutableListOf<() -> Unit>()

        override val packageName: String = "app.sepzok.runtime"

        override fun checkSelfPermission(permission: String): Int = PackageManager.PERMISSION_GRANTED

        override fun shouldShowRequestPermissionRationale(permission: String): Boolean = false

        override fun requestRuntimePermissions(
            permissions: Array<String>,
            onResult: (Map<String, Boolean>) -> Unit,
        ) {
            onResult(emptyMap())
        }

        override fun startActivity(intent: Intent): Boolean {
            started.add(intent)
            return true
        }

        override fun launchForResult(intent: Intent, onResult: (resultCode: Int, data: Intent?) -> Unit) = Unit

        override fun openApplicationSettings() = Unit

        override fun postPageEvent(eventName: String, detailJson: String) = Unit

        override fun runOnMain(block: () -> Unit) {
            block()
        }

        override fun addResumeListener(listener: () -> Unit): () -> Unit {
            resumeListeners.add(listener)
            return { resumeListeners.remove(listener) }
        }

        override fun notificationsEnabled(): Boolean = true

        override fun canScheduleExactAlarms(): Boolean = canExact

        override fun canUseFullScreenIntent(): Boolean = true

        fun resume() {
            resumeListeners.toList().forEach { it() }
        }
    }
}
