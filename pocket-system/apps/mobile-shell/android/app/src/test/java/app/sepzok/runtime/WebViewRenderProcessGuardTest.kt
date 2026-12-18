package app.sepzok.runtime

import android.content.ComponentCallbacks2
import app.sepzok.runtime.studio.StudioLivePreview
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class WebViewRenderProcessGuardTest {
    @Test
    fun everyFileInstantiatingWebViewHandlesOnRenderProcessGone() {
        val root = checkNotNull(findAndroidRuntimeRoot()) { "Android runtime src root not found" }
        val webViewCreate = Regex("""\bWebView\s*\(""")
        val files =
            root.walkTopDown()
                .filter { it.isFile && it.extension == "kt" }
                .filter { webViewCreate.containsMatchIn(it.readText()) }
                .toList()
        assertTrue("Expected at least 5 files creating WebView, got ${files.size}", files.size >= 5)
        val missing =
            files.filter { file ->
                val text = file.readText()
                !text.contains("override fun onRenderProcessGone(")
            }
        assertTrue(
            "Every WebView host must override onRenderProcessGone to prevent OS process kill; missing in: " +
                missing.joinToString { it.relativeTo(root).path },
            missing.isEmpty(),
        )
    }

    @Test
    fun scaledCaptureDimensionsCapsLongEdgeAndRejectsTinySizes() {
        assertEquals(Pair(324, 720), StudioLivePreview.scaledCaptureDimensions(1260, 2800))
        assertEquals(Pair(720, 324), StudioLivePreview.scaledCaptureDimensions(2800, 1260))
        assertEquals(Pair(400, 600), StudioLivePreview.scaledCaptureDimensions(400, 600))
        assertEquals(Pair(720, 720), StudioLivePreview.scaledCaptureDimensions(720, 720))
        assertNull(StudioLivePreview.scaledCaptureDimensions(0, 500))
        assertNull(StudioLivePreview.scaledCaptureDimensions(500, 1))
        assertNull(StudioLivePreview.scaledCaptureDimensions(-10, 500))
    }

    @Test
    fun everyShouldInterceptRequestIsGuardedByHostCrashGuard() {
        val root = checkNotNull(findAndroidRuntimeRoot()) { "Android runtime src root not found" }
        val files =
            root.walkTopDown()
                .filter { it.isFile && it.extension == "kt" }
                .filter { it.readText().contains("override fun shouldInterceptRequest(") }
                .toList()
        assertTrue("Expected at least 4 files overriding shouldInterceptRequest, got ${files.size}", files.size >= 4)
        val missing =
            files.filter { file ->
                !file.readText().contains("HostCrashGuard.guardIntercept(")
            }
        assertTrue(
            "Every shouldInterceptRequest must wrap body with HostCrashGuard.guardIntercept; missing in: " +
                missing.joinToString { it.relativeTo(root).path },
            missing.isEmpty(),
        )
    }

    @Test
    fun noRegexReplaceWithInterpolatedStringTemplate() {
        val root = checkNotNull(findAndroidRuntimeRoot()) { "Android runtime src root not found" }
        // Interpolated "$var" passed as replacement to Regex.replace/replaceFirst triggers
        // Matcher.appendExpandedReplacement and crashes with IllegalArgumentException when var contains '$'.
        val unsafe = Regex("""\.replace(?:First)?\(\s*[a-zA-Z_][a-zA-Z0-9_]*\s*,\s*"[^"]*\$(?!\d)""")
        val bad = ArrayList<String>()
        root.walkTopDown()
            .filter { it.isFile && it.extension == "kt" }
            .forEach { file ->
                file.readLines().forEachIndexed { idx, line ->
                    if (unsafe.containsMatchIn(line) && !line.trimStart().startsWith("//")) {
                        bad.add("${file.relativeTo(root).path}:${idx + 1}: ${line.trim()}")
                    }
                }
            }
        assertTrue(
            "Do not pass interpolated strings to Regex.replace/replaceFirst (use lambda or substring); found:\n" +
                bad.joinToString("\n"),
            bad.isEmpty(),
        )
    }

    @Test
    fun shouldRecordTrimMemoryIgnoresUiHiddenAndBackground() {
        assertTrue(PocketApp.shouldRecordTrimMemory(ComponentCallbacks2.TRIM_MEMORY_RUNNING_CRITICAL))
        assertTrue(PocketApp.shouldRecordTrimMemory(ComponentCallbacks2.TRIM_MEMORY_MODERATE))
        assertTrue(PocketApp.shouldRecordTrimMemory(ComponentCallbacks2.TRIM_MEMORY_COMPLETE))

        assertFalse(PocketApp.shouldRecordTrimMemory(ComponentCallbacks2.TRIM_MEMORY_RUNNING_MODERATE))
        assertFalse(PocketApp.shouldRecordTrimMemory(ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW))
        assertFalse(PocketApp.shouldRecordTrimMemory(ComponentCallbacks2.TRIM_MEMORY_UI_HIDDEN))
        assertFalse(PocketApp.shouldRecordTrimMemory(ComponentCallbacks2.TRIM_MEMORY_BACKGROUND))
    }

    private fun findAndroidRuntimeRoot(): File? {
        var dir = File(".").absoluteFile
        repeat(8) {
            val nested = File(dir, "apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime")
            val local = File(dir, "src/main/java/app/sepzok/runtime")
            when {
                nested.isDirectory -> return nested
                local.isDirectory -> return local
            }
            dir = dir.parentFile ?: return null
        }
        return null
    }
}
