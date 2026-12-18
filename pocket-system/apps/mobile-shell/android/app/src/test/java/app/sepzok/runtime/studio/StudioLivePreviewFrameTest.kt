package app.sepzok.runtime.studio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class StudioLivePreviewFrameTest {
    @Test
    fun focusRequiresTheHostTokenBeforeDispatch() {
        val html = checkNotNull(StudioLivePreviewFrame.html("index.html", 390, 844, bezel = true, hostBridgeToken = "test-focus"))
        assertTrue(html.contains("window.__sepzokHostBridgeToken=\"test-focus\""))
        val source = readAndroidFile("main/java/app/sepzok/runtime/studio/StudioPreviewBridges.kt")
            .substringAfter("fun onFocusInput(").substringBefore("internal class StudioPreviewProbeBridge")
        val gate = source.indexOf("if (!host.validHostBridgeToken(hostToken)) return@guardBridge")
        assertTrue(gate >= 0 && source.indexOf("StudioLivePreview.evalOnChrome(") > gate)
    }

    @Test
    fun scanPhaseClipsGlassOnlyAndKeepsChassis() {
        val html = checkNotNull(StudioLivePreviewFrame.html("index.html", 390, 844, bezel = true, scan = "1"))
        assertTrue(html.contains("<html data-scan=\"1\" style=\"--scan-scale:"))
        assertTrue(html.contains("html[data-scan] .stage{transition:clip-path 1.2s linear,opacity .4s}"))
        assertTrue(html.contains("html[data-scan='2'] .stage"))
        assertTrue(html.contains("html[data-scan='2'] .device::before{animation:scan-line"))
        assertTrue(html.contains("--scan-scale:"))
        assertTrue(html.contains("box-shadow:0 0 calc(14px * var(--scan-scale, 1)) calc(2px * var(--scan-scale, 1)) rgba(59,130,246,.55)"))
        assertFalse(html.contains("html[data-scan] .chassis"))
        val settled = checkNotNull(StudioLivePreviewFrame.html("index.html", 390, 844, bezel = true))
        assertFalse(settled.contains("<html data-scan"))
        val bogus = checkNotNull(StudioLivePreviewFrame.html("index.html", 390, 844, bezel = true, scan = "x\" onload=\""))
        assertFalse(bogus.contains("<html data-scan"))
    }

    @Test
    fun bezelFramePassesStatusBarInsetsToLivePage() {
        val html = checkNotNull(StudioLivePreviewFrame.html("index.html", 390, 844, bezel = true))
        assertTrue(html.contains("source:\"sepzok-host-layout\""))
        assertTrue(html.contains("setProperty(\"--safe-t\",\"47px\")"))
        assertTrue(html.contains("setProperty(\"--safe-b\",\"21px\")"))
        assertTrue(html.contains("safeTop:47"))
        assertTrue(html.contains("safeBottom:21"))
        val plain = checkNotNull(StudioLivePreviewFrame.html("index.html", 844, 390, bezel = false))
        assertFalse(plain.contains("sepzok-host-layout"))
    }

    @Test
    fun htmlNestsLiveIframeAndBezelRadius() {
        val html = checkNotNull(StudioLivePreviewFrame.html("index.html", 390, 844, bezel = true))
        assertTrue(html.contains("src=\"/live/index.html\""))
        assertTrue(html.contains("sandbox=\"allow-scripts allow-forms allow-modals allow-popups\""))
        assertFalse(html.contains("allow-same-origin"))
        assertFalse(html.contains("allow=\"camera\""))
        assertTrue(html.contains("__sepzokCameraParentHost"))
        assertTrue(html.contains("getUserMedia"))
        assertTrue(html.contains("createImageBitmap"))
        assertTrue(html.contains("sepzok-camera"))
        assertTrue(html.contains("border-radius:47px"))
        assertTrue(html.contains("class=\"island\""))
        assertTrue(html.contains("island-lens"))
        assertTrue(html.contains("width:126px;height:37px"))
        assertTrue(html.contains("inset 0 0 0 0.5px rgba(255,255,255,0.16)"))
        assertTrue(html.contains("inset 0 0 0 1.5px rgba(0,0,0,0.42)"))
        assertTrue(html.contains("linear-gradient(168deg,#3a3a40 0%,#1c1c1f 22%,#141416 48%,#0a0a0c 100%)"))
        assertTrue(html.contains("0 10px 24px rgba(15,18,24,0.1)"))
        assertTrue(html.contains("0 28px 56px rgba(15,18,24,0.16)"))
        assertFalse(html.contains("#c4c4cc"))
        assertFalse(html.contains("#7a7a84"))
        assertFalse(html.contains("0 0 0 10px #2c2c2e"))
        assertFalse(html.contains("0 10px 22px rgba(20,22,28,0.18)"))
        assertFalse(html.contains("0 18px 40px"))
        assertFalse(html.contains("class=\"notch\""))
        assertTrue(html.contains("class=\"home\""))
        assertTrue(html.contains("class=\"chassis\""))
        assertTrue(html.contains("class=\"btns\""))
        assertTrue(html.contains("class=\"btn is-silent\""))
        assertTrue(html.contains("class=\"btn is-vol-up\""))
        assertTrue(html.contains("class=\"btn is-vol-down\""))
        assertTrue(html.contains("class=\"btn is-power\""))
        assertTrue(html.contains(".chassis{position:absolute;inset:6px"))
        assertTrue(html.contains("border-radius:57px"))
        assertTrue(html.contains(".btn.is-silent{top:148px;left:-14px;width:4px;height:22px}"))
        assertTrue(html.contains(".btn.is-vol-up{top:198px;left:-14px;width:4px;height:42px}"))
        assertTrue(html.contains(".btn.is-vol-down{top:248px;left:-14px;width:4px;height:42px}"))
        assertTrue(html.contains(".btn.is-power{top:220px;right:-14px;width:4px;height:64px}"))
        assertTrue(html.contains("linear-gradient(180deg,#5a5a62 0%,#2e2e34 42%,#121214 100%)"))
        assertFalse(html.contains("left:-13px;width:3px"))
        assertTrue(html.contains("class=\"phone\""))
        assertTrue(html.contains("width=422"))
        assertTrue(html.contains("interactive-widget=overlays-content"))
        assertTrue(html.contains("html,body{margin:0;width:422px;height:876px;overflow:hidden"))
        assertTrue(html.contains("d.source !== \"sepzok-preview\""))
        assertFalse(html.replace("--pocket-preview-safe-t", "").replace("--pocket-preview-safe-b", "").contains("pocket-preview"))
        assertFalse(html.contains("html,body{margin:0;width:100%;height:100%"))
        assertTrue(html.contains(".device{position:absolute;top:16px;left:16px;z-index:1"))
        assertFalse(html.contains("is-wide"))
        assertTrue(html.contains("z-index:1"))
        assertTrue(html.contains(".stage{position:absolute;inset:0;z-index:2}"))
        assertTrue(html.contains("focus-input"))
        assertFalse(html.contains("kb.classList.add(\"is-open\")"))
        assertTrue(html.contains("SepzokPreviewFocus.onFocusInput"))
        assertTrue(html.contains("SepzokPreviewFocus.onFocusInput(window.__sepzokHostBridgeToken, payload)"))
        assertEquals(
            "console.log(1)",
            StudioLivePreviewFrame.injectLiveFocusInputReporterIfHtml("app.js", "console.log(1)"),
        )
        assertTrue(
            StudioLivePreviewFrame.injectLiveFocusInputReporterIfHtml(
                "index.html",
                "<html><body><input></body></html>",
            ).contains("focus-input"),
        )
        assertFalse(html.contains("srcdoc"))
        assertFalse(html.contains("<h1>"))
        assertTrue(html.contains("id=\"rain-canvas\""))
        assertTrue(html.contains("id=\"trial\""))
        assertTrue(html.contains("id=\"trial-text\""))
        assertTrue(html.contains("id=\"trial-dismiss\""))
        assertTrue(html.contains("__sepzokTrialHint"))
        assertTrue(html.contains("SepzokPreviewTrial"))
        assertTrue(html.contains(".trial{position:absolute"))
        assertTrue(html.contains(".trial-dismiss{"))
        assertTrue(html.contains("pointer-events:auto"))
        assertFalse(html.contains(".device:has(> .trial.is-on) > .stage"))
        assertFalse(html.contains(".device:has(> .trial.is-on) > .stage *{pointer-events:none}"))
        assertTrue(
            Regex("""\.trial\{[^}]*pointer-events:none""")
                .containsMatchIn(html),
        )
        assertTrue(
            Regex("""\.trial-dismiss\{[^}]*pointer-events:auto""")
                .containsMatchIn(html),
        )
        assertTrue(Regex("""\.trial\{[^}]*display:none""").containsMatchIn(html))
        assertTrue(html.contains(".trial.is-on{display:flex}"))
        assertTrue(html.contains("el.className=text?'trial is-on':'trial'"))
        assertFalse(html.contains("trialHint"))
        assertTrue(html.contains("GHOST_MAX_MS=10000"))
        assertTrue(html.contains("GHOST_PASSES=3"))
        assertTrue(html.contains("SepzokPreviewRain.exhausted"))
        assertTrue(html.contains("runningSame"))
        assertFalse(html.contains("workspace.files"))
    }

    @Test
    fun previewFrameHtmlClipsOverflowOnRootAndDevice() {
        val html = checkNotNull(StudioLivePreviewFrame.html("index.html", 390, 844, bezel = true))
        assertTrue(
            html.contains(
                "html,body{margin:0;width:422px;height:876px;overflow:hidden;overflow:clip;background:transparent}",
            ),
        )
        assertTrue(html.contains("overflow:hidden;overflow:clip;border-radius:47px;background:#fff}"))
    }

    @Test
    fun plainFrameHasNoBezelChrome() {
        val html = checkNotNull(StudioLivePreviewFrame.html("page.html", 844, 390, bezel = false))
        assertTrue(html.contains("src=\"/live/page.html\""))
        assertTrue(html.contains("border-radius:0"))
        assertTrue(html.contains("class=\"phone\""))
        assertTrue(html.contains(".device{position:absolute;top:0px;left:0px;z-index:1"))
        assertFalse(html.contains("class=\"chassis\""))
        assertTrue(html.contains(".stage{position:absolute;inset:0;z-index:2}"))
        assertFalse(html.contains("class=\"island\""))
        assertFalse(html.contains("class=\"home\""))
    }

    @Test
    fun sameFrameKeyDoesNotReload() {
        val key =
            StudioLivePreviewFrame.FrameKey("a", "index.html", 390, 844, true)
        assertFalse(StudioLivePreviewFrame.shouldLoadDocument(key, key))
        assertTrue(
            StudioLivePreviewFrame.shouldLoadDocument(
                key,
                key.copy(cssWidth = 844, cssHeight = 390),
            ),
        )
        assertTrue(
            StudioLivePreviewFrame.shouldLoadDocument(
                key,
                key.copy(bezel = false),
            ),
        )
        assertTrue(StudioLivePreviewFrame.shouldLoadDocument(null, key))
    }

    @Test
    fun documentLoadWaitsWhenChildNotLaidOut() {
        val key =
            StudioLivePreviewFrame.FrameKey("a", "index.html", 390, 844, true)
        assertEquals(
            StudioLivePreviewFrame.DocumentLoadAction.WAIT_LAYOUT,
            StudioLivePreviewFrame.documentLoadAction(null, key, childWidth = 0),
        )
        assertEquals(
            StudioLivePreviewFrame.DocumentLoadAction.LOAD_NOW,
            StudioLivePreviewFrame.documentLoadAction(null, key, childWidth = 320),
        )
        assertEquals(
            StudioLivePreviewFrame.DocumentLoadAction.SKIP,
            StudioLivePreviewFrame.documentLoadAction(key, key, childWidth = 320),
        )
        assertEquals(
            StudioLivePreviewFrame.DocumentLoadAction.SKIP,
            StudioLivePreviewFrame.documentLoadAction(key, key, childWidth = 0),
        )
    }

    @Test
    fun livePreviewWaitsForLayoutInsteadOfDroppingLoad() {
        val src =
            java.io.File(
                "src/main/java/app/sepzok/runtime/studio/StudioLivePreview.kt",
            ).readText()
        assertTrue(src.contains("OnGlobalLayoutListener"))
        assertTrue(src.contains("documentLoadAction"))
        assertTrue(src.contains("WAIT_LAYOUT"))
        assertTrue(src.contains("clearPendingLoad"))
        assertTrue(
            src.contains("Replace any prior waiter so a newer FrameKey is not dropped"),
        )
        assertFalse(
            Regex(
                """if\s*\(\s*child\.width\s*<=\s*0\s*\)\s*return@post""",
            ).containsMatchIn(src),
        )
        assertFalse(
            Regex(
                """if\s*\(\s*layoutListener\s*==\s*null\s*\)""",
            ).containsMatchIn(src),
        )
    }

    @Test
    fun previewRainRejectsWorkspaceFiles() {
        val out =
            StudioLivePreview.rain(
                org.json.JSONObject()
                    .put("variant", "cover")
                    .put("files", org.json.JSONObject().put("index.html", "<h1>x</h1>")),
            )
        assertFalse(out.getBoolean("ok"))
    }

    @Test
    fun liveEntrySrcStripsSlash() {
        assertEquals("/live/index.html", StudioLivePreviewFrame.liveEntrySrc("/index.html"))
        assertEquals("/live/index.html", StudioLivePreviewFrame.liveEntrySrc("  "))
        assertEquals("/live/pages/home.html", StudioLivePreviewFrame.liveEntrySrc("pages/home.html"))
    }

    @Test
    fun liveEntrySrcRejectsBreakout() {
        assertNull(StudioLivePreviewFrame.liveEntrySrc("\"><script>alert(1)</script>"))
        assertNull(StudioLivePreviewFrame.liveEntrySrc("'onload=alert(1)"))
        assertNull(StudioLivePreviewFrame.liveEntrySrc("../etc/passwd"))
        assertNull(StudioLivePreviewFrame.liveEntrySrc("a/../../b"))
        assertNull(StudioLivePreviewFrame.liveEntrySrc("https://evil.example/x"))
        assertNull(StudioLivePreviewFrame.liveEntrySrc("//evil.example/x"))
        assertNull(StudioLivePreviewFrame.liveEntrySrc("a\\b"))
        assertNull(StudioLivePreviewFrame.liveEntrySrc("a b"))
        assertNull(StudioLivePreviewFrame.liveEntrySrc("a\nb"))
        assertNull(StudioLivePreviewFrame.liveEntrySrc("%2e%2e/x"))
        assertNull(StudioLivePreviewFrame.html("\"><img src=x onerror=alert(1)>", 100, 100, false))
    }

    @Test
    fun escapeHtmlAttrCoversAttributeDelimiters() {
        assertEquals(
            "&amp;&quot;&#39;&lt;&gt;",
            StudioLivePreviewFrame.escapeHtmlAttr("&\"'<>"),
        )
    }

    @Test
    fun previewDocumentUsesADifferentHostAndEscapesTheSrc() {
        assertEquals("preview.appassets.androidplatform.net", StudioLivePreviewFrame.PREVIEW_HOST)
        assertFalse(StudioLivePreviewFrame.PREVIEW_HOST == "appassets.androidplatform.net")
        val frame = readAndroidFile("main/java/app/sepzok/runtime/studio/StudioLivePreviewFrame.kt")
        val htmlAt = frame.indexOf("fun html(")
        val cameraAt = frame.indexOf("fun cameraHostScript(")
        val body = frame.substring(htmlAt, cameraAt)
        val allow = body.indexOf("liveEntrySrc(")
        val escape = body.indexOf("escapeHtmlAttr(")
        val iframe = body.indexOf("iframe src=")
        assertTrue(allow >= 0 && escape > allow && iframe > escape)
        val preview = readAndroidFile("main/java/app/sepzok/runtime/studio/StudioLivePreview.kt")
        assertFalse(preview.contains("appassets.androidplatform.net"))
        val interceptAt = preview.indexOf("fun shouldInterceptRequest(")
        val nextFun = preview.indexOf("frame.addView(", interceptAt)
        val intercept = preview.substring(interceptAt, nextFun)
        assertEquals(1, Regex("return(?:@guardIntercept)? null").findAll(intercept).count())
        assertTrue(intercept.contains("StudioLivePreviewFrame.PREVIEW_HOST"))
        assertTrue(preview.contains("https://\${StudioLivePreviewFrame.PREVIEW_HOST}"))
    }

    private fun readAndroidFile(relative: String): String {
        var dir = File(".").absoluteFile
        repeat(8) {
            val nested = File(dir, "apps/mobile-shell/android/app/src/$relative")
            val local = File(dir, "src/$relative")
            if (nested.isFile) return nested.readText()
            if (local.isFile) return local.readText()
            dir = dir.parentFile ?: error("missing $relative")
        }
        error("missing $relative")
    }
}
