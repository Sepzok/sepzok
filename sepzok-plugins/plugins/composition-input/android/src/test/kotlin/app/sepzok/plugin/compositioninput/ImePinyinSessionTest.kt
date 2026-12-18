package app.sepzok.plugin.compositioninput

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ImePinyinSessionTest {
    private fun session(): ImePinyinSession {
        val lex =
            ImePinyinLexicon.parse(
                """
                ni	你	100
                hao	好	90
                nihao	你好	80
                """.trimIndent(),
            )
        return ImePinyinSession(ImePinyinEngine(lex))
    }

    @Test
    fun typeBuildsCandidatesWithoutTheAppShippingADict() {
        val ime = session()
        for (ch in "nihao") {
            val step = ime.type(ch.toString())
            assertTrue(step != null)
        }
        val snap = ime.snap(updateCompose = false)
        assertEquals("nihao", snap.composing)
        assertEquals("你好", snap.candidates.first().word)
        assertTrue(snap.commit.isEmpty())
        assertFalse(snap.deleteField)
    }

    @Test
    fun pickCommitsAndMayLeaveRemaining() {
        val ime = session()
        for (ch in "nihao") ime.type(ch.toString())
        val you = ime.snap().candidates.indexOfFirst { it.word == "你" }
        val step = ime.pick(you)
        assertEquals("你", step.commit)
        assertEquals("hao", step.composing)
        assertEquals("好", ime.finish().commit)
    }

    @Test
    fun deleteFallsThroughWhenNotComposing() {
        val ime = session()
        val step = ime.delete()
        assertTrue(step.deleteField)
        assertTrue(step.composing.isEmpty())
    }

    @Test
    fun finishIsNoopWhenEmpty() {
        val ime = session()
        val step = ime.finish()
        assertFalse(step.updateCompose)
        assertTrue(step.commit.isEmpty())
    }

    @Test
    fun rejectsNonLetters() {
        assertNull(session().type("1"))
        assertNull(session().type(""))
    }

    @Test
    fun claimedPathJoinsWordsAndToleratesAdjacentTypo() {
        val lex =
            ImePinyinLexicon.parse(
                """
                wo	我	100
                ai	爱	90
                ni	你	80
                nihao	你好	70
                """.trimIndent(),
            )
        val ime = ImePinyinSession(ImePinyinEngine(lex))
        for (ch in "woaini") assertTrue(ime.type(ch.toString()) != null)
        assertEquals("我爱你", ime.snap().candidates.first().word)
        ime.clear()
        for (ch in "mihao") assertTrue(ime.type(ch.toString()) != null)
        assertEquals("你好", ime.snap().candidates.first().word)
    }
}
