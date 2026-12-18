package app.sepzok.runtime.ondevice

import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

class EngineRestartGuardTest {
    @Test
    fun allowsUpToMaxRestartsThenStops() {
        val guard = EngineRestartGuard(maxRestarts = 2, windowMs = 60_000L)
        val t0 = 1_000L
        assertTrue(guard.canRestart(t0))
        guard.noteRestart(t0)
        assertTrue(guard.canRestart(t0 + 10))
        guard.noteRestart(t0 + 10)
        assertFalse(guard.canRestart(t0 + 20))
        assertEquals(2, guard.restartCount())
    }

    @Test
    fun windowExpiryResetsBudget() {
        val guard = EngineRestartGuard(maxRestarts = 1, windowMs = 1_000L)
        guard.noteRestart(1_000L)
        assertFalse(guard.canRestart(1_500L))
        assertTrue(guard.canRestart(2_100L))
    }

    @Test
    fun successClearsRestartsAndStuck() {
        val guard = EngineRestartGuard(maxRestarts = 1, windowMs = 60_000L)
        guard.noteRestart(1_000L)
        guard.markStuck()
        assertFalse(guard.canRestart(1_100L))
        guard.noteSuccess()
        assertFalse(guard.stuck)
        assertTrue(guard.canRestart(1_200L))
        assertEquals(0, guard.restartCount())
    }

    @Test
    fun stuckNeverAutoRestartsEvenWithBudget() {
        val guard = EngineRestartGuard(maxRestarts = 5, windowMs = 60_000L)
        guard.markStuck()
        assertFalse(guard.canRestart(1L))
        guard.noteRestart(1L)
        assertFalse(guard.canRestart(2L))
    }

    @Test
    fun timeoutLeavesTheCallRunning() {
        val executor = Executors.newCachedThreadPool()
        try {
            TimedCalls.run(executor, 40L) {
                Thread.sleep(200L)
                "ok"
            }
            fail("expected timeout")
        } catch (e: AbandonedCallException) {
            assertFalse(e.future.isCancelled)
            assertEquals("ok", e.future.get(2, TimeUnit.SECONDS))
        } finally {
            executor.shutdownNow()
        }
    }

    @Test
    fun visionTimeoutIsLongerThanText() {
        assertEquals(180_000L, EngineRestartGuard.llmChatTimeoutMs(0))
        assertEquals(180_000L, EngineRestartGuard.llmChatTimeoutMs(1))
        assertEquals(0L, EngineRestartGuard.llmChatGraceMs(0))
        assertEquals(60_000L, EngineRestartGuard.llmChatGraceMs(1))
    }

    @Test
    fun graceReturnsIfWorkFinishesAfterSoftTimeout() {
        val executor = Executors.newCachedThreadPool()
        try {
            val result =
                TimedCalls.run(executor, 40L, 400L) {
                    Thread.sleep(80L)
                    "late"
                }
            assertEquals("late", result)
        } finally {
            executor.shutdownNow()
        }
    }

    @Test
    fun timedCallOnInferExecutorStaysOnTheLoadThread() {
        val infer = Executors.newSingleThreadExecutor()
        try {
            val loadThread =
                infer
                    .submit<String> { Thread.currentThread().name }
                    .get(2, TimeUnit.SECONDS)
            val recognizeThread =
                TimedCalls.run(infer, 2_000L) { Thread.currentThread().name }
            assertEquals(loadThread, recognizeThread)
        } finally {
            infer.shutdownNow()
        }
    }

    @Test
    fun graceStillAbandonsADeadlock() {
        val executor = Executors.newCachedThreadPool()
        try {
            TimedCalls.run(executor, 40L, 40L) {
                Thread.sleep(400L)
                "never"
            }
            fail("expected timeout")
        } catch (e: AbandonedCallException) {
            assertFalse(e.future.isCancelled)
            e.future.cancel(true)
        } finally {
            executor.shutdownNow()
        }
    }
}
