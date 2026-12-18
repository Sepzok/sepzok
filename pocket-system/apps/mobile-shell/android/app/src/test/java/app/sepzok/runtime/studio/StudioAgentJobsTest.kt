package app.sepzok.runtime.studio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

class StudioAgentJobsTest {
    @Test
    fun cancelAllUnblocksAwait() {
        val exec = Executors.newSingleThreadExecutor()
        try {
            val jobs = StudioAgentJobs("owner", exec)
            jobs.tryStart("check_preview") {
                Thread.sleep(30_000)
                StudioToolResult("late")
            }
            val waiter = Thread { jobs.awaitCompleted() }
            waiter.start()
            Thread.sleep(80)
            jobs.cancelAll()
            waiter.join(2_000)
            assertFalse(waiter.isAlive)
        } finally {
            exec.shutdownNow()
        }
    }

    @Test
    fun keepsScreenshotUrlsOnCompletedJobs() {
        val jobs = StudioAgentJobs("owner")
        val shot = "data:image/png;base64,aaa"
        val started =
            jobs.tryStart("run_tests") {
                StudioToolResult("应用测试失败", isError = true, images = listOf(shot))
            }
        assertTrue(started.ok)
        val done = jobs.awaitCompleted()
        assertEquals(1, done.size)
        assertEquals(listOf(shot), done[0].images)
        assertTrue(done[0].isError)
    }

    @Test
    fun failOverdueMarksHungJobs() {
        // Jobs must run off the test thread. The default executor runs inline and
        // finishes (or deadlocks) before failOverdue can see a running job.
        val exec = Executors.newCachedThreadPool()
        try {
            val jobs = StudioAgentJobs("owner", exec)
            jobs.tryStart("check_preview") {
                CountDownLatch(1).await(60, TimeUnit.SECONDS)
                StudioToolResult("late")
            }
            Thread.sleep(50)
            val failed = jobs.failOverdue(System.currentTimeMillis() + 120_000)
            assertEquals(1, failed.size)
            assertTrue(failed[0].isError)
            assertTrue(failed[0].content.contains("超时"))
            val done = jobs.awaitCompleted()
            assertEquals(1, done.size)
            assertTrue(done[0].content.contains("超时"))
        } finally {
            exec.shutdownNow()
        }
    }

    @Test
    fun returnsFirstFinishedWithoutWaitingOnHungSibling() {
        // Jobs must run off the test thread, otherwise the first job waits on a gate nobody opens.
        val exec = Executors.newCachedThreadPool()
        try {
            val jobs = StudioAgentJobs("owner", exec)
            val gate = CountDownLatch(1)
            jobs.tryStart("run_tests") {
                gate.await()
                StudioToolResult("fast-ok")
            }
            jobs.tryStart("check_preview") {
                CountDownLatch(1).await(60, TimeUnit.SECONDS)
                StudioToolResult("hung")
            }
            gate.countDown()
            val done = jobs.awaitCompleted()
            assertEquals(1, done.size)
            assertEquals("fast-ok", done[0].content)
        } finally {
            exec.shutdownNow()
        }
    }
}
