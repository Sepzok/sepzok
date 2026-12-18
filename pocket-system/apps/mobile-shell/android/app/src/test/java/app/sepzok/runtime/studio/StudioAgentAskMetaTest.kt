package app.sepzok.runtime.studio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioAgentAskMetaTest {
    @Test
    fun needsInputBecomesPendingAsk() {
        val next =
            StudioAgentAskMeta.applyEvent(
                type = "needs_input",
                question = "版面可以吗？",
                options = listOf("可以", "再改"),
                purpose = "feedback",
            )
        assertNull(next.liveAsk)
        assertEquals("版面可以吗？", next.pendingAsk?.question)
        assertEquals(listOf("可以", "再改"), next.pendingAsk?.options)
        assertEquals("feedback", next.pendingAsk?.purpose)
        val json = StudioAgentAskMeta.toJson(next.pendingAsk)
        assertEquals("版面可以吗？", json?.optString("question"))
        assertEquals("feedback", json?.optString("purpose"))
    }

    @Test
    fun liveAskClearsPendingAsk() {
        val waiting =
            StudioAgentAskMeta.applyEvent(
                type = "needs_input",
                question = "旧问",
                options = listOf("A"),
                purpose = "choice",
            )
        val next =
            StudioAgentAskMeta.applyEvent(
                type = "live_ask",
                question = "先做哪块？",
                options = listOf("列表", "设置"),
                purpose = "plan",
                prev = waiting,
            )
        assertEquals("先做哪块？", next.liveAsk?.question)
        assertNull(next.pendingAsk)
    }

    @Test
    fun afterUserAnsweredDropsAskMeta() {
        val cleared = StudioAgentAskMeta.afterUserAnswered()
        assertNull(cleared.liveAsk)
        assertNull(cleared.pendingAsk)
    }

    @Test
    fun resumeAskClearsPendingAskInCore() {
        val root = findAndroidAppSrc() ?: return
        val core =
            java.io.File(root, "main/java/app/sepzok/runtime/studio/StudioAgentCore.kt")
                .readText()
        assertTrue(core.contains("StudioAgentAskMeta.afterUserAnswered()"))
        assertTrue(
            Regex(
                """resumeAsk[\s\S]*?afterUserAnswered\(\)[\s\S]*?askGate\?\.complete""",
            ).containsMatchIn(core),
        )
    }

    private fun findAndroidAppSrc(): java.io.File? {
        var dir = java.io.File(".").absoluteFile
        repeat(8) {
            val nested = java.io.File(dir, "apps/mobile-shell/android/app/src")
            val local = java.io.File(dir, "src")
            when {
                java.io.File(nested, "main/java/app/sepzok/runtime/MainActivity.kt").isFile ->
                    return nested
                java.io.File(local, "main/java/app/sepzok/runtime/MainActivity.kt").isFile ->
                    return local
            }
            dir = dir.parentFile ?: return null
        }
        return null
    }
}
