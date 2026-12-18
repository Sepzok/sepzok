package app.sepzok.plugin.compositioninput

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ImeQwertyTest {
    @Test
    fun neighborsCoverHomeRowTypos() {
        assertTrue(ImeQwerty.adjacent('n', 'm'))
        assertTrue(ImeQwerty.adjacent('i', 'u'))
        assertTrue(ImeQwerty.adjacent('h', 'g'))
        assertTrue(ImeQwerty.adjacent('w', 'e'))
        assertFalse(ImeQwerty.adjacent('a', 'p'))
        assertFalse(ImeQwerty.adjacent('n', 'n'))
    }

    @Test
    fun substitutionsSwapOneAdjacentKey() {
        val out = ImeQwerty.substitutions("nihao")
        assertTrue(out.contains("mihao"))
        assertTrue(out.contains("nuhao"))
        assertFalse(out.contains("nihao"))
        assertFalse(out.contains("nihaq"))
    }
}
