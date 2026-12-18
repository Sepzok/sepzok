package app.sepzok.runtime

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class HostCrashGuardTest {
    @Test
    fun backgroundExceptionsAreContainedWhileErrorsAndMainEscapesForward() {
        assertFalse(
            HostCrashGuard.shouldForwardToDefaultHandler(
                isMainThread = false,
                error = IllegalArgumentException("Illegal group reference"),
            ),
        )
        assertFalse(
            HostCrashGuard.shouldForwardToDefaultHandler(
                isMainThread = false,
                error = RuntimeException("worker boom"),
            ),
        )
        assertTrue(
            HostCrashGuard.shouldForwardToDefaultHandler(
                isMainThread = false,
                error = OutOfMemoryError("oom"),
            ),
        )
        assertTrue(
            HostCrashGuard.shouldForwardToDefaultHandler(
                isMainThread = true,
                error = IllegalStateException("main escape"),
            ),
        )
    }

    @Test
    fun mainLoopPolicyContainsUpToFuseLimitAndResetsAfterWindow() {
        val policy = HostCrashGuard.MainLoopPolicy(windowMs = 10_000L, maxErrorsInWindow = 3)
        assertTrue(policy.shouldContain(IllegalStateException("e1"), 1_000L))
        assertTrue(policy.shouldContain(IllegalArgumentException("e2"), 2_000L))
        assertTrue(policy.shouldContain(NullPointerException("e3"), 3_000L))
        // 4th error within 10s trips the fuse so the app does not spin forever
        assertFalse(policy.shouldContain(RuntimeException("e4"), 4_000L))
        // Once the window slides past 1_000 + 10_000, new errors can be contained again
        assertTrue(policy.shouldContain(RuntimeException("e5"), 12_500L))
    }

    @Test
    fun mainLoopPolicyNeverContainsErrorsOrStartupLifecycleCrashes() {
        val policy = HostCrashGuard.MainLoopPolicy()
        assertFalse(policy.shouldContain(OutOfMemoryError("oom"), 1_000L))
        assertFalse(policy.shouldContain(StackOverflowError("so"), 2_000L))

        val startupErr = RuntimeException("onCreate failed")
        startupErr.stackTrace =
            arrayOf(
                StackTraceElement("app.sepzok.runtime.MainActivity", "onCreate", "MainActivity.kt", 100),
                StackTraceElement("android.app.ActivityThread", "performLaunchActivity", "ActivityThread.java", 3800),
            )
        assertTrue(HostCrashGuard.isFatalStartupOrWindowError(startupErr))
        assertFalse(policy.shouldContain(startupErr, 3_000L))
    }

    @Test
    fun guardInterceptCatchesThrowableInvokesOnErrorAndReturnsFallback() {
        var seen: Throwable? = null
        val result =
            HostCrashGuard.guardIntercept(
                context = null,
                surface = "test_surface",
                url = "https://example.test/index.html",
                onError = { seen = it },
                fallback = { null },
            ) {
                throw IllegalArgumentException("Illegal group reference")
            }
        assertNull(result)
        assertTrue(seen is IllegalArgumentException)
        assertEquals("Illegal group reference", seen?.message)
    }

    @Test
    fun guardBridgeSwallowsUnexpectedExceptions() {
        var reached = false
        HostCrashGuard.guardBridge(context = null, bridge = "TestBridge", method = "boom") {
            reached = true
            throw IllegalStateException("bad bridge payload")
        }
        assertTrue(reached)
    }
}
