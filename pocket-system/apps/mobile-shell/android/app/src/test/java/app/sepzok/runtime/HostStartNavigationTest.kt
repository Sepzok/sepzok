package app.sepzok.runtime

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class HostStartNavigationTest {
    @Test
    fun launcherMainDoesNotReload() {
        assertFalse(
            HostStartNavigation.shouldReloadWebView(
                action = HostStartNavigation.ACTION_MAIN,
                hasOpenParam = false,
                hasSharePayload = false,
            ),
        )
        assertFalse(
            HostStartNavigation.shouldReloadWebView(
                action = null,
                hasOpenParam = false,
                hasSharePayload = false,
            ),
        )
    }

    @Test
    fun openParamReloadsEvenOnMain() {
        assertTrue(
            HostStartNavigation.shouldReloadWebView(
                action = HostStartNavigation.ACTION_MAIN,
                hasOpenParam = true,
                hasSharePayload = false,
            ),
        )
    }

    @Test
    fun sharePayloadReloads() {
        assertTrue(
            HostStartNavigation.shouldReloadWebView(
                action = HostStartNavigation.ACTION_MAIN,
                hasOpenParam = false,
                hasSharePayload = true,
            ),
        )
    }

    @Test
    fun sendAndViewReloadWithoutPayload() {
        assertTrue(
            HostStartNavigation.shouldReloadWebView(
                action = HostStartNavigation.ACTION_SEND,
                hasOpenParam = false,
                hasSharePayload = false,
            ),
        )
        assertTrue(
            HostStartNavigation.shouldReloadWebView(
                action = HostStartNavigation.ACTION_SEND_MULTIPLE,
                hasOpenParam = false,
                hasSharePayload = false,
            ),
        )
        assertTrue(
            HostStartNavigation.shouldReloadWebView(
                action = HostStartNavigation.ACTION_VIEW,
                hasOpenParam = false,
                hasSharePayload = false,
            ),
        )
    }

    @Test
    fun versionChangeForcesHome() {
        assertTrue(
            HostStartNavigation.shouldForceHomeAfterUpdate(
                lastBootVersionCode = 10,
                currentVersionCode = 11,
                installerLaunched = false,
            ),
        )
        assertTrue(
            HostStartNavigation.shouldForceHomeAfterUpdate(
                lastBootVersionCode = null,
                currentVersionCode = 11,
                installerLaunched = false,
            ),
        )
        assertTrue(
            HostStartNavigation.shouldForceHomeAfterUpdate(
                lastBootVersionCode = 11,
                currentVersionCode = 11,
                installerLaunched = true,
            ),
        )
    }

    @Test
    fun sameVersionWithoutInstallerDoesNotForceHome() {
        assertFalse(
            HostStartNavigation.shouldForceHomeAfterUpdate(
                lastBootVersionCode = 11,
                currentVersionCode = 11,
                installerLaunched = false,
            ),
        )
        assertFalse(
            HostStartNavigation.shouldForceHomeAfterUpdate(
                lastBootVersionCode = null,
                currentVersionCode = 0,
                installerLaunched = false,
            ),
        )
    }
}
