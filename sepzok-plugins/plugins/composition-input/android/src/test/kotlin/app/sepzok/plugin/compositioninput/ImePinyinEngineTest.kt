package app.sepzok.plugin.compositioninput

import java.io.File
import java.io.FileInputStream
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ImePinyinEngineTest {
    private fun engine(): ImePinyinEngine {
        val lex =
            ImePinyinLexicon.parse(
                """
                ni	你	100
                ni	呢	20
                nv	女	90
                hao	好	90
                nihao	你好	80
                ma	吗	70
                """.trimIndent(),
            )
        return ImePinyinEngine(lex)
    }

    @Test
    fun nihaoRanksPhraseFirst() {
        val ime = engine()
        for (ch in "nihao") assertTrue(ime.type(ch))
        val words = ime.candidates().map { it.word }
        assertEquals("你好", words.first())
        assertTrue(words.contains("你"))
        val commit = ime.pickFirst()
        assertEquals("你好", commit?.text)
        assertEquals("", commit?.remaining)
        assertEquals("", ime.composing)
    }

    @Test
    fun pickingShorterWordLeavesRemainingPinyin() {
        val ime = engine()
        for (ch in "nihao") ime.type(ch)
        val you = ime.candidates().indexOfFirst { it.word == "你" }
        assertTrue(you >= 0)
        val commit = ime.pick(you)
        assertEquals("你", commit?.text)
        assertEquals("hao", commit?.remaining)
        assertEquals("hao", ime.composing)
        assertEquals("好", ime.pickFirst()?.text)
    }

    @Test
    fun deleteStaysInComposeThenFallsThrough() {
        val ime = engine()
        ime.type('n')
        ime.type('i')
        assertTrue(ime.delete())
        assertEquals("n", ime.composing)
        assertTrue(ime.delete())
        assertEquals("", ime.composing)
        assertFalse(ime.delete())
    }

    @Test
    fun spaceCommitsFirstCandidate() {
        val ime = engine()
        ime.type('n')
        ime.type('v')
        val commit = ime.pickFirst()
        assertEquals("女", commit?.text)
    }

    @Test
    fun unknownPinyinCanCommitRaw() {
        val ime = engine()
        ime.type('x')
        ime.type('x')
        assertTrue(ime.candidates().isEmpty())
        val commit = ime.commitRaw()
        assertEquals("xx", commit?.text)
        assertEquals("", ime.composing)
    }

    @Test
    fun normalizeMapsUmlautToV() {
        assertEquals("nv", ImePinyinLexicon.normalizePinyin("nü"))
        assertEquals("lv", ImePinyinLexicon.normalizePinyin("lü"))
    }

    @Test
    fun prefixLookupFindsLongerKeys() {
        val lex =
            ImePinyinLexicon.parse(
                """
                ni	你	100
                nihao	你好	80
                nihaoma	你好吗	10
                """.trimIndent(),
            )
        assertEquals(listOf("ni", "nihao", "nihaoma"), lex.keysWithPrefix("ni"))
        assertEquals(listOf("nihao", "nihaoma"), lex.keysWithPrefix("nihao"))
        assertTrue(lex.keysWithPrefix("z").isEmpty())
        assertEquals(listOf("你好", "你好吗"), lex.topPrefixEntries("ni", 8).map { it.word })
    }

    @Test
    fun packagedLexiconContainsEverydayWords() {
        val file = File("src/main/res/raw/ime_pinyin.gz")
        assertTrue("missing $file", file.isFile)
        val lex = FileInputStream(file).use { ImePinyinLexicon.load(it) }
        assertTrue(lex.exact("nihao").any { it.word == "你好" })
        assertTrue(lex.exact("zhongguo").any { it.word == "中国" })
        assertTrue(lex.exact("wo").any { it.word == "我" })
        val ime = ImePinyinEngine(lex)
        for (ch in "woaini") assertTrue(ime.type(ch))
        val joined = ime.candidates().map { it.word }
        assertEquals("我爱你", joined.first())
        assertTrue(joined.contains("我"))
        ime.clear()
        for (ch in "nihaoma") assertTrue(ime.type(ch))
        assertEquals("你好吗", ime.candidates().first().word)
    }

    @Test
    fun joinsSeparateWordsWhenPhraseIsMissing() {
        val ime =
            ImePinyinEngine(
                ImePinyinLexicon.parse(
                    """
                    wo	我	100
                    ai	爱	90
                    ni	你	80
                    hao	好	70
                    ma	吗	60
                    nihao	你好	50
                    """.trimIndent(),
                ),
            )
        for (ch in "woaini") assertTrue(ime.type(ch))
        val words = ime.candidates().map { it.word }
        assertEquals("我爱你", words.first())
        ime.clear()
        for (ch in "nihaoma") assertTrue(ime.type(ch))
        assertEquals("你好吗", ime.candidates().first().word)
        val commit = ime.pickFirst()
        assertEquals("你好吗", commit?.text)
        assertEquals("", commit?.remaining)
    }

    @Test
    fun adjacentTypoStillFindsPhrase() {
        val ime =
            ImePinyinEngine(
                ImePinyinLexicon.parse(
                    """
                    nihao	你好	80
                    ni	你	100
                    """.trimIndent(),
                ),
            )
        for (ch in "mihao") assertTrue(ime.type(ch))
        val hit = ime.candidates().first { it.word == "你好" }
        assertEquals(5, hit.consumed)
        assertEquals(1, hit.errors)
        assertEquals("你好", ime.pickFirst()?.text)
    }

    @Test
    fun exactMatchBeatsAdjacentTypo() {
        val ime =
            ImePinyinEngine(
                ImePinyinLexicon.parse(
                    """
                    hao	好	90
                    gao	高	80
                    """.trimIndent(),
                ),
            )
        for (ch in "hao") ime.type(ch)
        val words = ime.candidates().map { it.word }
        assertEquals("好", words.first())
        assertTrue(words.contains("高"))
    }

    @Test
    fun typoOnFirstLetterStillJoinsWords() {
        val ime =
            ImePinyinEngine(
                ImePinyinLexicon.parse(
                    """
                    wo	我	100
                    ai	爱	90
                    ni	你	80
                    """.trimIndent(),
                ),
            )
        for (ch in "eoaini") assertTrue(ime.type(ch))
        assertEquals("我爱你", ime.candidates().first().word)
    }

    @Test
    fun firstWordStaysPickableAmongManyJoins() {
        val ime =
            ImePinyinEngine(
                ImePinyinLexicon.parse(
                    """
                    wo	我	100
                    wo	握	90
                    wo	窝	80
                    wo	沃	70
                    wo	卧	60
                    ai	爱	90
                    ai	哎	80
                    ai	哀	70
                    ai	癌	60
                    ni	你	80
                    ni	呢	70
                    ni	泥	60
                    ni	逆	50
                    """.trimIndent(),
                ),
            )
        for (ch in "woaini") ime.type(ch)
        val words = ime.candidates().map { it.word }
        assertEquals("我爱你", words.first())
        assertTrue(words.contains("我"))
        val you = words.indexOf("我")
        val commit = ime.pick(you)
        assertEquals("我", commit?.text)
        assertEquals("aini", commit?.remaining)
    }

    @Test
    fun exactSyllableBeatsLongerPrefixCompletion() {
        val ime =
            ImePinyinEngine(
                ImePinyinLexicon.parse(
                    """
                    wo	我	100
                    ai	爱	90
                    ni	你	10
                    nian	年	1000
                    """.trimIndent(),
                ),
            )
        for (ch in "woaini") ime.type(ch)
        assertEquals("我爱你", ime.candidates().first().word)
        ime.clear()
        for (ch in "ni") ime.type(ch)
        val words = ime.candidates().map { it.word }
        assertEquals("你", words.first())
        assertTrue(words.contains("年"))
    }

    @Test
    fun longerLeftMatchBeatsHighFreqLaterWord() {
        val ime =
            ImePinyinEngine(
                ImePinyinLexicon.parse(
                    """
                    ni	你	100
                    haoma	号码	1000
                    nihao	你好	50
                    ma	吗	10
                    """.trimIndent(),
                ),
            )
        for (ch in "nihaoma") ime.type(ch)
        assertEquals("你好吗", ime.candidates().first().word)
    }
}
