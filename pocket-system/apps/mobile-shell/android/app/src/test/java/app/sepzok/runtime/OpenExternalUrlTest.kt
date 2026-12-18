package app.sepzok.runtime

import app.sepzok.runtime.bridge.BridgeSystemUi
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class OpenExternalUrlTest {
    @Test
    fun externalUrlErrorAcceptsHttpsOnly() {
        assertNull(BridgeSystemUi.externalUrlError("https://pay.example/checkout"))
        val rejected = "只支持 https 链接。"
        assertEquals(rejected, BridgeSystemUi.externalUrlError("http://pay.example/checkout"))
        assertEquals(rejected, BridgeSystemUi.externalUrlError("https://"))
        assertEquals(rejected, BridgeSystemUi.externalUrlError(""))
        assertEquals(rejected, BridgeSystemUi.externalUrlError("intent://x#Intent;end"))
    }

    @Test
    fun openExternalRidesTheTokenGatedSystemUiRpc() {
        val root = checkNotNull(findAndroidAppSrc()) { "Android app src not found" }
        val bridgeDir = File(root, "main/java/app/sepzok/runtime/bridge")
        val pocket = File(bridgeDir, "PocketBridge.kt").readText()
        assertTrue("no separate JS interface for links", !pocket.contains("fun openExternalUrl("))
        val rpcStart = pocket.indexOf("fun systemUiRpc(")
        check(rpcStart >= 0) { "missing systemUiRpc" }
        val rpc = pocket.substring(rpcStart, pocket.indexOf("/**", rpcStart))
        assertTrue(rpc.contains("hostRpc("))
        assertTrue(rpc.contains("BridgeSystemUi.handle(activity"))

        val ui = File(bridgeDir, "BridgeSystemUi.kt").readText()
        assertTrue(ui.contains("\"openExternal\" -> openExternal(activity, bodyJson)"))
        val start = ui.indexOf("private fun openExternal(")
        check(start >= 0) { "missing openExternal" }
        val body = ui.substring(start, ui.indexOf("fun externalUrlError(", start))
        assertTrue(body.contains("externalUrlError(url)"))
        assertTrue(body.contains("Intent.ACTION_VIEW"))
        assertTrue(body.contains("CATEGORY_BROWSABLE"))
        assertTrue(body.contains("ActivityNotFoundException"))
        assertTrue(body.contains("没有可打开链接的浏览器"))
        assertTrue("resolveActivity hides browsers on Android 11+", !body.contains("resolveActivity("))
    }

    private fun findAndroidAppSrc(): File? {
        var dir = File(".").absoluteFile
        repeat(8) {
            val nested = File(dir, "apps/mobile-shell/android/app/src")
            val local = File(dir, "src")
            when {
                File(nested, "main/java/app/sepzok/runtime/bridge/PocketBridge.kt").isFile -> return nested
                File(local, "main/java/app/sepzok/runtime/bridge/PocketBridge.kt").isFile -> return local
            }
            dir = dir.parentFile ?: return null
        }
        return null
    }
}
