package app.sepzok.plugin.compositioninput

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Test

class SpeechImeKeyboardStoreTest {
    @Test
    fun documentHashIsStablePerContent() {
        assertEquals(
            SpeechImeKeyboardStore.documentHash("hello"),
            SpeechImeKeyboardStore.documentHash("hello"),
        )
        assertNotEquals(
            SpeechImeKeyboardStore.documentHash("hello"),
            SpeechImeKeyboardStore.documentHash("hello!"),
        )
    }

    @Test
    fun documentHashIsSha256Hex() {
        // sha256("") = e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855
        assertEquals(
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
            SpeechImeKeyboardStore.documentHash(""),
        )
    }

    @Test
    fun sanitizeAppIdKeepsSafeChars() {
        assertEquals("pocket-kb-1", SpeechImeKeyboardStore.sanitizeAppId("pocket-kb-1"))
        assertEquals("a.b-c_d", SpeechImeKeyboardStore.sanitizeAppId("a.b-c_d"))
        assertEquals("a_b_c", SpeechImeKeyboardStore.sanitizeAppId("a b/c"))
    }

    @Test
    fun titleFromHtmlReadsFirstTitle() {
        assertEquals(
            "My Keyboard",
            SpeechImeKeyboardStore.titleFromHtml("<html><head><title>My Keyboard</title></head><body>x</body></html>"),
        )
        assertEquals("", SpeechImeKeyboardStore.titleFromHtml("<html><body>no title</body></html>"))
    }

    @Test
    fun normalizeKeyboardAppIdMapsHostAliases() {
        assertEquals("", SpeechImeKeyboardStore.normalizeKeyboardAppId(""))
        assertEquals("", SpeechImeKeyboardStore.normalizeKeyboardAppId("  "))
        assertEquals("", SpeechImeKeyboardStore.normalizeKeyboardAppId("__builtin__"))
        assertEquals("__qwerty__", SpeechImeKeyboardStore.normalizeKeyboardAppId("__qwerty__"))
        assertEquals("pocket-kb-1", SpeechImeKeyboardStore.normalizeKeyboardAppId("pocket-kb-1"))
        assertEquals(true, SpeechImeKeyboardStore.isHostKeyboardId(""))
        assertEquals(true, SpeechImeKeyboardStore.isHostKeyboardId("__builtin__"))
        assertEquals(true, SpeechImeKeyboardStore.isHostKeyboardId("__qwerty__"))
        assertEquals(false, SpeechImeKeyboardStore.isHostKeyboardId("pocket-kb-1"))
    }

    @Test
    fun resolveCurrentAppIdKeepsBuiltinWhenEmptyOrMissing() {
        val claims = listOf("custom-a", "custom-b")
        val exists = setOf("custom-a", "custom-b")
        assertEquals(
            "",
            SpeechImeKeyboardStore.resolveCurrentAppId("", claims) { exists.contains(it) },
        )
        assertEquals(
            "",
            SpeechImeKeyboardStore.resolveCurrentAppId("__builtin__", claims) { exists.contains(it) },
        )
        assertEquals(
            "custom-a",
            SpeechImeKeyboardStore.resolveCurrentAppId("custom-a", claims) { exists.contains(it) },
        )
        assertEquals(
            "",
            SpeechImeKeyboardStore.resolveCurrentAppId("custom-a", claims) { false },
        )
        assertEquals(
            "",
            SpeechImeKeyboardStore.resolveCurrentAppId("gone", claims) { exists.contains(it) },
        )
        assertEquals(
            "__qwerty__",
            SpeechImeKeyboardStore.resolveCurrentAppId("__qwerty__", claims) { exists.contains(it) },
        )
    }

    @Test
    fun claimDoesNotStealBuiltinCurrent() {
        assertEquals("", SpeechImeKeyboardStore.currentAfterClaim("", "custom-a"))
        assertEquals("", SpeechImeKeyboardStore.currentAfterClaim("__builtin__", "custom-a"))
        assertEquals("custom-a", SpeechImeKeyboardStore.currentAfterClaim("custom-a", "custom-a"))
        assertEquals("custom-a", SpeechImeKeyboardStore.currentAfterClaim("custom-a", "custom-b"))
        assertEquals(
            "__qwerty__",
            SpeechImeKeyboardStore.currentAfterClaim("__qwerty__", "custom-a"),
        )
    }

    @Test
    fun legacyHeightMigrationDoesNotReenterCurrentLookup() {
        val skip = SpeechImeKeyboardStore.planLegacyHeightMigration(false, false, "__qwerty__", 300)
        assertEquals(false, skip.dropLegacyHeight)
        assertEquals(null, skip.migrateAppId)

        val already = SpeechImeKeyboardStore.planLegacyHeightMigration(true, true, "__qwerty__", 300)
        assertEquals(false, already.dropLegacyHeight)
        assertEquals(null, already.migrateAppId)

        val builtin = SpeechImeKeyboardStore.planLegacyHeightMigration(true, false, "", 300)
        assertEquals(true, builtin.dropLegacyHeight)
        assertEquals(null, builtin.migrateAppId)

        val qwerty = SpeechImeKeyboardStore.planLegacyHeightMigration(true, false, "__qwerty__", 300)
        assertEquals(true, qwerty.dropLegacyHeight)
        assertEquals("__qwerty__", qwerty.migrateAppId)
        assertEquals(300, qwerty.migrateHeight)
    }

    @Test
    fun nextAfterCycleWalksDictationQwertyThenClaims() {
        val claims = listOf("custom-a", "custom-b")
        assertEquals(
            listOf("", "__qwerty__", "custom-a", "custom-b"),
            SpeechImeKeyboardStore.cycleOrder(claims),
        )
        assertEquals("__qwerty__", SpeechImeKeyboardStore.nextAfterCycle("", claims))
        assertEquals("custom-a", SpeechImeKeyboardStore.nextAfterCycle("__qwerty__", claims))
        assertEquals("custom-b", SpeechImeKeyboardStore.nextAfterCycle("custom-a", claims))
        assertEquals("", SpeechImeKeyboardStore.nextAfterCycle("custom-b", claims))
        assertEquals("", SpeechImeKeyboardStore.nextAfterCycle("gone", claims))
        assertEquals(
            "__qwerty__",
            SpeechImeKeyboardStore.nextAfterCycle("", emptyList()),
        )
        assertEquals("", SpeechImeKeyboardStore.nextAfterCycle("__qwerty__", emptyList()))
        assertEquals(
            listOf("", "__qwerty__", "custom-a"),
            SpeechImeKeyboardStore.cycleOrder(listOf("", "__qwerty__", "custom-a", "custom-a")),
        )
    }

    @Test
    fun unclaimReturnsToBuiltin() {
        assertEquals("", SpeechImeKeyboardStore.currentAfterUnclaim("custom-a", "custom-a"))
        assertEquals("custom-b", SpeechImeKeyboardStore.currentAfterUnclaim("custom-b", "custom-a"))
        assertEquals("", SpeechImeKeyboardStore.currentAfterUnclaim("", "custom-a"))
        assertEquals(
            "__qwerty__",
            SpeechImeKeyboardStore.currentAfterUnclaim("__qwerty__", "custom-a"),
        )
    }

}
