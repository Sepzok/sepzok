package app.sepzok.runtime.studio

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ToolScheduleTest {
    private fun write(path: String, append: Boolean = false): ToolSchedule.PlannedCall {
        val args = JSONObject().put("path", path).put("contents", "x")
        if (append) args.put("append", true)
        return ToolSchedule.PlannedCall(name = "write_file", arguments = args.toString())
    }

    @Test
    fun unknownToolsAreExclusive() {
        assertFalse(ToolSchedule.isConcurrencySafe("mystery_tool"))
        assertFalse(ToolSchedule.isConcurrencySafe("set_meta", """{"name":"a"}"""))
        assertFalse(ToolSchedule.isConcurrencySafe("check_preview"))
        assertFalse(ToolSchedule.isConcurrencySafe("ensure_art_media"))
        assertFalse(ToolSchedule.isConcurrencySafe("sprite_build"))
        assertFalse(ToolSchedule.isConcurrencySafe("run_data_migration"))
        assertFalse(ToolSchedule.isConcurrencySafe("run_db_migration"))
        assertFalse(ToolSchedule.isConcurrencySafe("restore_app_version"))
        assertFalse(ToolSchedule.isConcurrencySafe("commit_app_version"))
    }

    @Test
    fun readOnlyNamesAreParallel() {
        assertTrue(ToolSchedule.isConcurrencySafe("read_file", """{"path":"a.js"}"""))
        assertTrue(ToolSchedule.isConcurrencySafe("list_files"))
        assertTrue(ToolSchedule.isConcurrencySafe("list_platform_examples"))
        assertTrue(ToolSchedule.isConcurrencySafe("grep_file", """{"path":"a.js"}"""))
        assertTrue(ToolSchedule.isConcurrencySafe("search_harness_rules"))
        assertTrue(ToolSchedule.isConcurrencySafe("search_app_history"))
        assertTrue(ToolSchedule.isConcurrencySafe("read_app_history"))
        assertTrue(ToolSchedule.isConcurrencySafe("list_app_storage"))
        assertTrue(ToolSchedule.isConcurrencySafe("list_app_versions"))
        assertTrue(ToolSchedule.isConcurrencySafe("summarize_installed_app"))
    }

    @Test
    fun writeIsParallelOnlyWhenPathIsFree() {
        assertTrue(ToolSchedule.isConcurrencySafe("write_file", """{"path":"a.html"}"""))
        assertFalse(
            ToolSchedule.isConcurrencySafe(
                "write_file",
                """{"path":"a.html"}""",
                inFlightPaths = setOf("a.html"),
            ),
        )
        assertTrue(
            ToolSchedule.isConcurrencySafe(
                "write_file",
                """{"path":"b.css"}""",
                inFlightPaths = setOf("a.html"),
            ),
        )
        assertFalse(
            ToolSchedule.isConcurrencySafe(
                "write_file",
                """{"path":"a.html","append":true}""",
                inFlightPaths = setOf("a.html"),
            ),
        )
    }

    @Test
    fun htmlCssJsWritesShareOneGroup() {
        val groups =
            ToolSchedule.planToolGroups(
                listOf(write("index.html"), write("styles.css"), write("main.js")),
            )
        assertEquals(1, groups.size)
        assertEquals(
            listOf("index.html", "styles.css", "main.js"),
            groups[0].map { ToolSchedule.toolPath(it.arguments) },
        )
    }

    @Test
    fun threeWritesToSameIndexHtmlAreNotOneGroup() {
        val groups =
            ToolSchedule.planToolGroups(
                listOf(write("index.html"), write("index.html"), write("index.html")),
            )
        assertEquals(3, groups.size)
        for (group in groups) assertEquals(1, group.size)
    }

    @Test
    fun maxParallelOneSplitsHtmlCssJs() {
        val groups =
            ToolSchedule.planToolGroups(
                listOf(write("index.html"), write("styles.css"), write("main.js")),
                maxParallel = 1,
            )
        assertEquals(3, groups.size)
        for (group in groups) assertEquals(1, group.size)
    }

    @Test
    fun defaultMaxParallelIsFour() {
        assertEquals(4, ToolSchedule.DEFAULT_MAX_PARALLEL)
        val groups =
            ToolSchedule.planToolGroups(
                listOf(
                    write("a.html"),
                    write("b.css"),
                    write("c.js"),
                    write("d.json"),
                    write("e.md"),
                ),
            )
        assertEquals(2, groups.size)
        assertEquals(4, groups[0].size)
        assertEquals(1, groups[1].size)
    }
}
