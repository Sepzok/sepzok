package app.sepzok.plugin

import android.content.pm.PackageManager
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class HostPermissionsDeclaredTest {
  @Test
  fun undeclaredMicrophoneGroupIsUnavailableAndNotRequested() {
      val session =
          FakeSession(
              granted = false,
              declared = setOf(HostPermissions.manifestNames(HostPermissions.Group.CAMERA).first()),
          )
      val status =
          HostPermissions.statusJson(session, HostPermissions.Group.MICROPHONE) { true }
      assertEquals("unavailable", status.getString("status"))
      assertEquals(0, HostPermissions.missingRuntime(session, HostPermissions.Group.MICROPHONE).size)
      assertFalse(HostPermissions.isGroupGranted(session, HostPermissions.Group.MICROPHONE))
  }

    @Test
    fun declaredMicrophoneStillPromptsWhenDenied() {
        val mic = HostPermissions.manifestNames(HostPermissions.Group.MICROPHONE).first()
        val session = FakeSession(granted = false, declared = setOf(mic))
        assertTrue(HostPermissions.groupDeclaredInPackage(session, HostPermissions.Group.MICROPHONE))
        assertEquals(1, HostPermissions.missingRuntime(session, HostPermissions.Group.MICROPHONE).size)
    }

    private class FakeSession(
        private val granted: Boolean,
        private val declared: Set<String>,
    ) : HostActivitySession {
        override val packageName: String = "app.sepzok.runtime"

        override fun checkSelfPermission(permission: String): Int =
            if (granted) PackageManager.PERMISSION_GRANTED else PackageManager.PERMISSION_DENIED

        override fun isPermissionDeclared(permission: String): Boolean = permission in declared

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

        override fun runOnMain(block: () -> Unit) {
            block()
        }

        override fun addResumeListener(listener: () -> Unit): () -> Unit = {}

        override fun notificationsEnabled(): Boolean = true

        override fun canScheduleExactAlarms(): Boolean = true

        override fun canUseFullScreenIntent(): Boolean = true
    }
}