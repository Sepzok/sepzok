package app.sepzok.plugin.compositioninput

import org.junit.Assert.assertTrue
import org.junit.Test

class ImeKeyboardWebViewTest {
    @Test
    fun shimInstallsPadPointers() {
        val html = ImeKeyboardWebView.injectShim("<html><head></head></html>", "tok")
        assertTrue(html.contains("__sepzokImePadPointers"))
        assertTrue(html.contains("data-ime-hold"))
        assertTrue(html.contains("isTrusted"))
        assertTrue(html.contains(".ime-key, .key"))
        assertTrue(html.contains(ImeKeyboardWebView.IME_PAD_POINTERS_SCRIPT))
    }

    @Test
    fun shimFitsSlotHeight() {
        val html = ImeKeyboardWebView.injectShim("<html><head></head></html>", "tok")
        assertTrue(html.contains("data-pocket-ime-fit"))
        assertTrue(html.contains("overflow:hidden!important"))
        assertTrue(html.contains("--vvh:100%!important"))
        assertTrue(html.contains("max-height:100%!important"))
    }
}
