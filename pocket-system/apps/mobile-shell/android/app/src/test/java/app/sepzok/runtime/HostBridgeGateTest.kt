package app.sepzok.runtime

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class HostBridgeGateTest {
    @Test
    fun wrongTokenRunsNoneOfTheSixteenEffects() {
        var calls = 0
        val boom = {
            calls += 1
            "ran"
        }
        val unit = { calls += 1 }
        HostBridgeSession.pinShortcut(false, unit)
        assertFalse(HostBridgeSession.isShortcutPinned(false) { calls += 1; true })
        HostBridgeSession.notifyHostFirstPaint(false, unit)
        HostBridgeSession.setHostLastFrameEligible(false, unit)
        HostBridgeSession.setHeapSampleVerbose(false, unit)
        assertEquals("", HostBridgeSession.consumeSharePayload(false, boom))
        assertEquals("bridge_token", JSONObject(HostBridgeSession.shareOutbound(false, boom)).getString("code"))
        assertEquals("", HostBridgeSession.peekLastCrash(false, boom))
        assertEquals("", HostBridgeSession.peekCrashRing(false, boom))
        assertEquals("", HostBridgeSession.consumeLastCrash(false, boom))
        assertEquals("", HostBridgeSession.consumeCrashRing(false, boom))
        assertEquals("bridge_token", JSONObject(HostBridgeSession.noteJsCrash(false, boom)).getString("code"))
        assertEquals(
            "bridge_token",
            JSONObject(HostBridgeSession.setProductRemixDocument(false, boom)).getString("code"),
        )
        assertEquals(
            "bridge_token",
            JSONObject(HostBridgeSession.setCreateReplayLab(false, boom)).getString("code"),
        )
        assertEquals("bridge_token", JSONObject(HostBridgeSession.memoryInfo(false, boom)).getString("code"))
        assertEquals(
            "bridge_token",
            JSONObject(HostBridgeSession.domesticOpenPricing(false, boom)).getString("code"),
        )
        assertFalse(HostBridgeSession.fusionAuthAvailable(false) { calls += 1; true })
        assertEquals("bridge_token", JSONObject(HostBridgeSession.fusionAuth(false, boom)).getString("code"))
        assertEquals(0, calls)
    }

    @Test
    fun matchingTokenRunsTheEffect() {
        assertTrue(HostBridgeToken.accepted("abc", "abc"))
        assertFalse(HostBridgeToken.accepted("abc", "nope"))
        assertFalse(HostBridgeToken.accepted("abc", null))
        assertFalse(HostBridgeToken.accepted("abc", "  "))
        var pins = 0
        HostBridgeSession.pinShortcut(HostBridgeToken.accepted("abc", "abc")) { pins += 1 }
        assertEquals(1, pins)
        assertEquals("payload", HostBridgeSession.consumeSharePayload(true) { "payload" })
    }

    @Test
    fun paymentRequiresTheCallingMainFrame() {
        val pricing = "https://pay.example/pricing"
        assertFalse(
            HostBridgePageGate.allowPayment(
                "https://appassets.androidplatform.net/index.html",
                pricing,
                true,
            ),
        )
        assertTrue(
            HostBridgePageGate.allowPayment("https://pay.example/pricing?tier=pro", pricing, true),
        )
        assertTrue(
            HostBridgePageGate.allowPayment("https://pay.example:443/checkout", pricing, true),
        )
        assertFalse(HostBridgePageGate.allowPayment("https://pay.example/pricing", pricing, false))
        assertFalse(HostBridgePageGate.allowPayment("http://pay.example/pricing", pricing, true))
        assertFalse(HostBridgePageGate.allowPayment("https://pay.example:8443/pricing", pricing, true))
        assertFalse(HostBridgePageGate.allowPayment("https://evil.example/pricing", pricing, true))
        assertFalse(HostBridgePageGate.allowPayment("https://pay.example/pricing", "", true))
        assertFalse(HostBridgePageGate.allowPayment("", pricing, true))
    }

    @Test
    fun secretsRejectLookalikeHostAndExplicitDefaultPortStillMatches() {
        assertTrue(
            HostBridgePageGate.allowSecretInject(
                "https://appassets.androidplatform.net:443/delivery/abc",
            ),
        )
        assertFalse(
            HostBridgePageGate.allowSecretInject(
                "https://appassets.androidplatform.net.evil.example/index.html",
            ),
        )
        assertFalse(HostBridgePageGate.allowSecretInject("javascript:alert(1)"))
    }

    @Test
    fun bridgeMethodsCheckTheTokenBeforeTheEffect() {
        val src = readMainActivity()
        val checks =
            listOf(
                "pinShortcut" to "requestPinShortcut",
                "isShortcutPinned" to "activity.isShortcutPinned",
                "consumeSharePayload" to "activity.consumeSharePayload",
                "shareOutbound" to "activity.shareOutbound",
                "peekLastCrash" to "NativeCrashLog.peek(",
                "peekCrashRing" to "NativeCrashLog.peekRing",
                "consumeLastCrash" to "NativeCrashLog.consume(",
                "consumeCrashRing" to "NativeCrashLog.consumeRing",
                "noteJsCrash" to "NativeCrashLog.noteJsCrash",
                "setProductRemixDocument" to "setProductDocument",
                "setCreateReplayLab" to "StudioCreateReplayLab.set(",
                "notifyHostFirstPaint" to "dismissLastFrame",
                "setHostLastFrameEligible" to "applyHostLastFrameEligible",
                "setHeapSampleVerbose" to "setVerbose",
                "memoryInfo" to "BridgeMemoryInfo.handle",
            )
        for ((name, effect) in checks) {
            val body = javascriptMethod(src, name)
            val gateAt = body.indexOf("validHostBridgeToken(token)")
            val effectAt = body.indexOf(effect)
            assertTrue("$name missing token check", gateAt >= 0)
            assertTrue("$name missing $effect", effectAt >= 0)
            assertTrue("$name effect runs before the token check", gateAt < effectAt)
        }
        // Real side effects live in Bridge* helpers; entries above only see the call.
        val helpers = readBridgeHelpers()
        assertTrue(helpers.contains("getProcessMemoryInfo"))
        assertTrue(helpers.contains("sepzok-oauth"))
        assertFalse(src.contains("fun oauthGoogleStart"))
        assertFalse(src.contains("fun fusionAuth"))
        assertFalse(src.contains("fun domesticPay"))
        assertFalse(src.contains("fun domesticCheckout"))
        assertFalse(src.contains("fun domesticOpenPricing"))
        val sensor = memberFun(src, "completeSensorCapture")
        val sensorGate = sensor.indexOf("validHostBridgeToken(token)")
        assertTrue("completeSensorCapture missing token check", sensorGate >= 0)
        assertTrue(
            "completeSensorCapture grants before the token check",
            sensor.indexOf("return true") > sensorGate,
        )
        val pluginCall = memberFun(src, "pluginCall")
        val denyAt = pluginCall.indexOf("denyUnlessHostMethod(")
        val dispatchAt = pluginCall.indexOf("PluginRegistry.call(")
        assertFalse(pluginCall.contains("allowPageOrigin("))
        assertTrue(denyAt >= 0 && dispatchAt > denyAt)
        assertTrue(src.contains("BillingBridge.openPricingPage"))
        assertTrue(src.contains("BillingBridge.closePricingPage"))
        assertTrue(src.contains("PricingOverlay.open"))
        val main = File(findAndroidAppSrc()!!, "main/java/app/sepzok/runtime/MainActivity.kt").readText()
        assertFalse(main.contains("PayFrameChannel.install(webView)"))
        val overlay =
            File(findAndroidAppSrc()!!, "main/java/app/sepzok/runtime/PricingOverlay.kt").readText()
        assertTrue(overlay.contains("PayFrameChannel.install(overlay)"))
        val channel =
            File(findAndroidAppSrc()!!, "main/java/app/sepzok/runtime/bridge/PayFrameChannel.kt").readText()
        assertTrue(channel.contains("WebViewFeature.WEB_MESSAGE_LISTENER"))
        assertTrue(channel.contains("addWebMessageListener(webView, JS_NAME"))
        val gateAt = channel.indexOf("PayFrameGate.allow(")
        val callAt = channel.indexOf("PluginRegistry.call(")
        assertTrue(gateAt >= 0 && callAt > gateAt)
        val inject = memberFun(src, "injectNativeGatewaySession")
        val assetAt = inject.indexOf("allowSecretInject(")
        val secretAt = inject.indexOf("hostBridgeToken")
        assertTrue(assetAt >= 0 && secretAt > assetAt)
        assertTrue(
            "PocketBridge calls activity.validHostBridgeToken",
            main.contains("fun validHostBridgeToken("),
        )
    }

    @Test
    fun webViewScrollStaysPinnedOnHostSpa() {
        val main = File(findAndroidAppSrc()!!, "main/java/app/sepzok/runtime/MainActivity.kt").readText()
        val listener = main.substring(main.indexOf("setOnScrollChangeListener"))
        val body = listener.substring(0, listener.indexOf("StudioLivePreview"))
        assertFalse(body.contains("return@setOnScrollChangeListener"))
        assertTrue(body.contains("scrollTo(0, 0)"))
        assertTrue(main.contains("PricingOverlay.handleBack"))
    }

    @Test
    fun billingPageUrlIsThePricingLayerOnly() {
        val main = File(findAndroidAppSrc()!!, "main/java/app/sepzok/runtime/MainActivity.kt").readText()
        val bridge =
            File(findAndroidAppSrc()!!, "main/java/app/sepzok/runtime/bridge/PocketBridge.kt").readText()
        assertTrue(bridge.contains("BillingBridge.topFrameUrl = { activity.pricingFrameUrl() }"))
        val fn = main.substring(main.indexOf("fun pricingFrameUrl("))
        val body = fn.substring(0, fn.indexOf("\n\n"))
        assertTrue(body.contains("PricingOverlay.currentUrl()"))
        assertFalse(body.contains("hostMainFrameUrl"))
    }

    @Test
    fun secretsInjectOnlyOnTheHostAssetOrigin() {
        assertTrue(
            HostBridgePageGate.allowSecretInject(
                "https://appassets.androidplatform.net/index.html?home=1",
            ),
        )
        assertFalse(HostBridgePageGate.allowSecretInject("https://pay.example/pricing"))
        assertFalse(HostBridgePageGate.allowSecretInject("http://appassets.androidplatform.net/index.html"))
        assertFalse(HostBridgePageGate.allowSecretInject(""))
    }

    private fun javascriptMethod(src: String, name: String): String {
        val marker = "fun $name("
        var at = 0
        while (true) {
            val found = src.indexOf(marker, at)
            check(found >= 0) { "missing $marker" }
            val anno = src.lastIndexOf("@JavascriptInterface", found)
            if (anno >= 0 && found - anno < 120) return sliceFun(src, found)
            at = found + marker.length
        }
    }

    private fun memberFun(src: String, name: String): String {
        val found = src.indexOf("fun $name(")
        check(found >= 0) { "missing $name" }
        return sliceFun(src, found)
    }

    private fun sliceFun(src: String, funAt: Int): String {
        val next =
            listOf(
                "\n        @JavascriptInterface",
                "\n        fun ",
                "\n        /**",
                "\n    @JavascriptInterface",
                "\n    fun ",
                "\n    /**",
                "\n    private fun ",
            ).map { src.indexOf(it, funAt + 1) }.filter { it > funAt }
        return src.substring(funAt, next.minOrNull() ?: src.length)
    }

    /** MainActivity + extracted PocketBridge (bridge RPCs live in the latter). */
    private fun readMainActivity(): String {
        val root = findAndroidAppSrc() ?: return ""
        val main = File(root, "main/java/app/sepzok/runtime/MainActivity.kt")
        val bridge = File(root, "main/java/app/sepzok/runtime/bridge/PocketBridge.kt")
        val sensor = File(root, "main/java/app/sepzok/runtime/SensorCaptureAccept.kt")
        if (!main.isFile) return ""
        return main.readText() +
            "\n" + (if (bridge.isFile) bridge.readText() else "") +
            "\n" + (if (sensor.isFile) sensor.readText() else "")
    }

    /** Bodies moved out of PocketBridge — token stays on the entry; effect lives here. */
    private fun readBridgeHelpers(): String {
        val root = findAndroidAppSrc() ?: return ""
        val dir = File(root, "main/java/app/sepzok/runtime/bridge")
        if (!dir.isDirectory) return ""
        return dir
            .listFiles { f -> f.isFile && f.name.startsWith("Bridge") && f.name.endsWith(".kt") }
            ?.sortedBy { it.name }
            ?.joinToString("\n") { it.readText() }
            .orEmpty()
    }

    private fun findAndroidAppSrc(): File? {
        var dir = File(".").absoluteFile
        repeat(8) {
            val nested = File(dir, "apps/mobile-shell/android/app/src")
            val local = File(dir, "src")
            when {
                File(nested, "main/java/app/sepzok/runtime/MainActivity.kt").isFile -> return nested
                File(local, "main/java/app/sepzok/runtime/MainActivity.kt").isFile -> return local
            }
            dir = dir.parentFile ?: return null
        }
        return null
    }
}
