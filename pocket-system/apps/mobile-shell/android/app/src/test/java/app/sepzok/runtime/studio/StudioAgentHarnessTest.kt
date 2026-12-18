package app.sepzok.runtime.studio

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class StudioAgentHarnessTest {
    @Test
    fun testScriptAliasesPocketTest() {
        val src = StudioAgentHarness.test()
        assertTrue(src.contains("window.sepzokTest = api"))
        assertTrue(src.contains("window.sepzapTest = api"))
        assertTrue(src.contains("window.zaogetTest = api"))
        assertTrue(src.contains("window.pocketTest = api"))
        assertTrue(src.contains("expectVisible"))
        assertTrue(src.contains("expectText"))
    }

    @Test
    fun interactScriptPollsWaitAndUsesStableRefs() {
        val src = StudioAgentHarness.interact()
        assertTrue(src.contains("setTimeout(tick, 50)"))
        assertTrue(src.contains("'e' + n"))
        assertTrue(src.contains("noteInteract"))
        assertFalse(src.contains("querySelector(ref)"))
    }

    @Test
    fun helpersHookConsoleLogAndErrors() {
        val src = StudioAgentHarness.helpers()
        assertTrue(src.contains("hookConsole('log')"))
        assertTrue(src.contains("hookConsole('info')"))
        assertTrue(src.contains("hookConsole('warn')"))
        assertTrue(src.contains("hookConsole('error')"))
        assertTrue(src.contains("addEventListener('error'"))
        assertTrue(src.contains("unhandledrejection"))
        assertTrue(src.contains("needHostShot"))
        assertFalse(src.contains("noteReady"))
    }

    @Test
    fun injectsClassicScriptTagsNotInlineProbe() {
        val html =
            StudioAgentHarness.inject(
                "<!doctype html><html><body></body></html>",
                helpers = true,
                interact = true,
                test = true,
            )
        assertTrue(html.contains("__sepzok-agent-helpers.js"))
        assertTrue(html.contains("__sepzok-agent-interact.js"))
        assertTrue(html.contains("__sepzok-agent-test.js"))
    }

    @Test
    fun injectsExtrasWithDollarSignsAndTemplateLiteralsWithoutCrashing() {
        val script =
            """
            const price = `${'$'}{total}`;
            const re = 'abc'.replace(/(a)/, '${'$'}1-${'$'}0-\\${'$'}');
            const end = '</script><script>ok</script>';
            """.trimIndent()
        val html =
            StudioAgentHarness.inject(
                "<!doctype html><html><BODY><div id=\"app\"></div></BODY></html>",
                helpers = true,
                test = true,
                extras = listOf(script),
            )
        assertTrue(html.contains("`${'$'}{total}`"))
        assertTrue(html.contains("'${'$'}1-${'$'}0-\\\\${'$'}'"))
        assertTrue(html.contains("<\\/script>"))
        assertTrue(html.endsWith("</BODY></html>"))

        val noBody =
            StudioAgentHarness.inject(
                "<div>no body</div>",
                helpers = false,
                extras = listOf("const x = `${'$'}{y}`;"),
            )
        assertTrue(noBody.contains("`${'$'}{y}`"))
    }

    @Test
    fun toolHostReusesLiveSessionInsteadOfDestroyingEachCall() {
        val src =
            listOf(
                File("src/main/java/app/sepzok/runtime/studio/StudioToolHost.kt"),
                File("../../../../../src/main/java/app/sepzok/runtime/studio/StudioToolHost.kt"),
            ).firstOrNull { it.isFile }?.readText() ?: walkToToolHost()
        assertTrue(src.contains("ensureLivePage"))
        assertTrue(src.contains("drawPreviewJpeg"))
        assertTrue(src.contains("waitForTestDone"))
        assertTrue(src.contains("noteTest"))
        assertTrue(src.contains("destroyIdlePreview"))
        val interactFn =
            src.substringAfter("override fun interact(").substringBefore("override fun runTests")
        assertFalse(interactFn.contains("web.destroy()"))
        assertTrue(interactFn.contains("ensureLivePage"))
    }

    private fun walkToToolHost(): String {
        var dir: File? = File(System.getProperty("user.dir") ?: ".")
        repeat(8) {
            val current = dir ?: return@repeat
            val file =
                File(current, "apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioToolHost.kt")
            if (file.isFile) return file.readText()
            val nested =
                File(current, "src/main/java/app/sepzok/runtime/studio/StudioToolHost.kt")
            if (nested.isFile) return nested.readText()
            dir = current.parentFile
        }
        throw IllegalStateException("missing StudioToolHost.kt")
    }
}
