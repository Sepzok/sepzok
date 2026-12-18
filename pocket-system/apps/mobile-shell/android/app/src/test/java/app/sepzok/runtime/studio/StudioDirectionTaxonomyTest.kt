package app.sepzok.runtime.studio

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class StudioDirectionTaxonomyTest {
    @Before
    fun reset() {
        StudioDirectionTaxonomy.clearSession()
    }

    @Test
    fun listsSiblingL0Roots() {
        val text = StudioDirectionTaxonomy.list(null, null, 10)
        assertTrue(text.contains("应用"))
        assertTrue(text.contains("游戏"))
        assertTrue(text.contains("并列"))
        assertTrue(text.contains("六类"))
    }

    @Test
    fun doesNotNestGameUnderApp() {
        val roots = StudioDirectionTaxonomy.list(null, null, 10)
        val appLine =
            roots.lineSequence().firstOrNull { it.contains(" · app · 应用") || it.contains("应用") && it.contains("app-d0") }
        assertTrue(appLine != null || roots.contains("app-d0"))
        // Find an app L0 id from listing
        val appId =
            Regex("""(app-d0-[^\s]+)""")
                .find(roots)
                ?.groupValues
                ?.get(1)
        assertTrue(appId != null)
        val kids = StudioDirectionTaxonomy.list(appId, null, 40)
        assertFalse(kids.contains(" · game · "))
        assertFalse(kids.lineSequence().any { it.contains("游戏") && it.contains("game-d") })
    }

    @Test
    fun catalogL4StaysCategoryWords() {
        val stream =
            StudioDirectionTaxonomyTest::class.java.classLoader
                ?.getResourceAsStream("studio/direction-taxonomy.json")
        assertTrue(stream != null)
        val raw = stream!!.bufferedReader().use { it.readText() }
        assertFalse(raw.contains("今日三件"))
        assertFalse(raw.contains("优先级矩阵"))
        assertFalse(raw.contains("会后跟进"))
        assertFalse(raw.contains("今日待办"))
        assertFalse(raw.contains("通勤待办"))
    }
}
