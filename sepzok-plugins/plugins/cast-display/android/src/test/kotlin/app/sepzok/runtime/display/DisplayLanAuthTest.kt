package app.sepzok.runtime.display

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class DisplayLanAuthTest {
    @Test
    fun wrongDeskCodeLocksAndAMatchSetsTheCookie() {
        val desk = DisplayLanAuth.Desk("12345678")
        repeat(4) {
            val denied = DisplayLanAuth.claim(desk, "00000000", "abcd1234", "session")
            assertTrue(denied is DisplayLanAuth.ClaimResult.Reject)
            assertEquals("desk_denied", (denied as DisplayLanAuth.ClaimResult.Reject).error)
        }
        val ok = DisplayLanAuth.claim(desk, "1234 5678", "abcd1234", "session-a")
        assertTrue(ok is DisplayLanAuth.ClaimResult.Ok)
        val opened = ok as DisplayLanAuth.ClaimResult.Ok
        assertEquals("abcd1234", opened.roomCode)
        assertTrue(opened.setCookieHeader.startsWith("Set-Cookie: sepzok_display_desk=session-a;"))
        assertTrue(opened.setCookieHeader.contains("HttpOnly"))
        assertFalse(opened.setCookieHeader.contains("Secure"))
        assertFalse(opened.setCookieHeader.contains("ownerToken"))
        val again = DisplayLanAuth.claim(desk, "12345678", "abcd1234", "session-b")
        assertEquals("desk_used", (again as DisplayLanAuth.ClaimResult.Reject).error)
    }

    @Test
    fun fiveFailuresLockTheCode() {
        val desk = DisplayLanAuth.Desk("12345678")
        repeat(5) {
            DisplayLanAuth.claim(desk, "99999999", "abcd1234", "session")
        }
        val locked = DisplayLanAuth.claim(desk, "12345678", "abcd1234", "session")
        assertEquals("desk_locked", (locked as DisplayLanAuth.ClaimResult.Reject).error)
        assertEquals(null, desk.session)
    }

    @Test
    fun ownerIsTheCookieOrTheRealToken() {
        val token = "owner-token"
        assertEquals("", DisplayLanAuth.presentedOwner("", "", null, token))
        assertEquals("", DisplayLanAuth.presentedOwner("nope", "", "session-a", token))
        assertEquals(token, DisplayLanAuth.presentedOwner(token, "", null, token))
        assertEquals(
            token,
            DisplayLanAuth.presentedOwner(
                "nope",
                "sepzok_display_desk=session-a; other=1",
                "session-a",
                token,
            ),
        )
        assertEquals(
            "",
            DisplayLanAuth.presentedOwner("", "sepzok_display_desk=other", "session-a", token),
        )
    }

    @Test
    fun qrSvgEscapesMarkup() {
        val svg = DisplayLanAuth.qrSvg("<img src=x onerror=alert(1)>")
        assertFalse(svg.contains("<img"))
        assertTrue(svg.contains("&lt;img"))
    }

    @Test
    fun socketPathDoesNotReturnTheOwnerTokenOrOpenCors() {
        val src = readDisplayLanCore()
        assertFalse(src.contains("put(\"ownerToken\""))
        assertFalse(src.contains("Access-Control-Allow-Origin"))
        assertFalse(src.contains("x-pocket-display"))
        assertTrue(src.contains("建房只在手机上开始"))
        assertTrue(src.contains("DisplayLanAuth.claim("))
        assertTrue(src.contains("DisplayLanAuth.presentedOwner("))
        assertTrue(src.contains("DisplayLanAuth.qrSvg("))
        assertTrue(src.contains("DisplayLanAuth.OWNER_HEADER"))
        assertTrue(src.contains("DisplayLanAuth.CLAIM_HEADER"))
        val status = src.substring(src.indexOf("fun status("), src.indexOf("fun stop("))
        assertTrue(status.contains("deskCode"))
        assertTrue(status.contains("currentDesk?.session != null"))
        assertTrue(status.contains("if (current != null && claimed) out.put(\"roomCode\""))
    }

    private fun readDisplayLanCore(): String {
        var dir = File(".").absoluteFile
        repeat(8) {
            val nested =
                File(
                    dir,
                    "plugins/cast-display/android/src/main/kotlin/app/sepzok/runtime/display/DisplayLanCore.kt",
                )
            val local = File(dir, "src/main/kotlin/app/sepzok/runtime/display/DisplayLanCore.kt")
            if (nested.isFile) return nested.readText()
            if (local.isFile) return local.readText()
            dir = dir.parentFile ?: error("missing DisplayLanCore.kt")
        }
        error("missing DisplayLanCore.kt")
    }
}
