package app.sepzok.plugin.compositioninput

import app.sepzok.plugin.compositioninput.R
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ImeSecretKeysTest {
    @Test
    fun pinPadHasDigitsAndNoLetters() {
        assertEquals((0..9).map { it.toString() }.toSet(), ImeSecretKeys.pinDigits())
        val kinds = ImeSecretKeys.pinRows().flatten().map { it.kind }.toSet()
        assertTrue(kinds.contains(ImeSecretKeys.Kind.DELETE))
        assertTrue(kinds.contains(ImeSecretKeys.Kind.ENTER))
        assertTrue(kinds.contains(ImeSecretKeys.Kind.SWITCH))
        assertFalse(ImeSecretKeys.pinRows().flatten().any { it.label == "q" })
    }

    @Test
    fun letterPageIsQwertyWithoutCustomHooks() {
        val letters = ImeSecretKeys.letterGlyphs()
        assertEquals(26, letters.size)
        assertTrue(letters.containsAll(listOf("q", "a", "z")))
        assertEquals("Q", ImeSecretKeys.glyph(ImeSecretKeys.letterRows()[0][0], true))
        val kinds = ImeSecretKeys.letterRows().flatten().map { it.kind }.toSet()
        assertTrue(kinds.contains(ImeSecretKeys.Kind.SHIFT))
        assertTrue(kinds.contains(ImeSecretKeys.Kind.SYMBOLS))
        assertFalse(kinds.contains(ImeSecretKeys.Kind.LETTERS))
        assertFalse(kinds.contains(ImeSecretKeys.Kind.LANG))
    }

    @Test
    fun everydayLetterPageAddsLangToggle() {
        val kinds = ImeSecretKeys.letterRows(langToggle = true).flatten().map { it.kind }.toSet()
        assertTrue(kinds.contains(ImeSecretKeys.Kind.LANG))
        assertTrue(kinds.contains(ImeSecretKeys.Kind.SWITCH))
        val symbolKinds =
            ImeSecretKeys.symbolRows(langToggle = true).flatten().map { it.kind }.toSet()
        assertTrue(symbolKinds.contains(ImeSecretKeys.Kind.LANG))
        assertFalse(ImeSecretKeys.symbolRows().flatten().any { it.kind == ImeSecretKeys.Kind.LANG })
    }

    @Test
    fun symbolPageHasDigitsAndReturnsToLetters() {
        val labels =
            ImeSecretKeys.symbolRows().flatten().filter { it.kind == ImeSecretKeys.Kind.CHAR }.map { it.label }
        assertTrue(labels.containsAll(listOf("1", "@", "#", "?")))
        val kinds = ImeSecretKeys.symbolRows().flatten().map { it.kind }.toSet()
        assertTrue(kinds.contains(ImeSecretKeys.Kind.LETTERS))
        assertFalse(kinds.contains(ImeSecretKeys.Kind.SHIFT))
    }

    @Test
    fun enterKindFollowsImeAction() {
        assertEquals(ImeSecretKeys.EnterKind.GO, ImeSecretKeys.enterKind(2))
        assertEquals(ImeSecretKeys.EnterKind.SEARCH, ImeSecretKeys.enterKind(3))
        assertEquals(ImeSecretKeys.EnterKind.SEND, ImeSecretKeys.enterKind(4))
        assertEquals(ImeSecretKeys.EnterKind.NEXT, ImeSecretKeys.enterKind(5))
        assertEquals(ImeSecretKeys.EnterKind.DONE, ImeSecretKeys.enterKind(6))
        assertEquals(ImeSecretKeys.EnterKind.PREVIOUS, ImeSecretKeys.enterKind(7))
        assertEquals(ImeSecretKeys.EnterKind.DONE, ImeSecretKeys.enterKind(0))
        assertEquals(ImeSecretKeys.EnterKind.DONE, ImeSecretKeys.enterKind(1))
        assertEquals(ImeSecretKeys.EnterKind.DONE, ImeSecretKeys.enterKind(12345))
        assertEquals(R.string.ime_key_enter, ImeSecretKeys.enterLabelRes(ImeSecretKeys.EnterKind.DONE))
        assertEquals(R.string.ime_action_send, ImeSecretKeys.enterLabelRes(ImeSecretKeys.EnterKind.SEND))
    }

}