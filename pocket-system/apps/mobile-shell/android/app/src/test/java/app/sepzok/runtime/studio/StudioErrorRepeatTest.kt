package app.sepzok.runtime.studio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioErrorRepeatTest {
    private fun previewFail(line: Int, count: Int, waitMs: Int): String =
        """
        预览检查失败（1 个问题，waitMs=$waitMs）：

        1. [error] foo is not defined
           位置：预览内联文档 约 $line:2（about:srcdoc；非源文件行号）
           堆栈：
        ReferenceError: foo is not defined
            at run (about:srcdoc:$line:2)

        请用 edit_file / write_file 修复后再 check_preview；勿对同一错误空转。禁止每次小改都 check。定位：请按堆栈函数名用 grep_file 查找，勿把 about:srcdoc 行号当成源文件行号。
        本轮 check_preview 第 $count 次（无次数上限）
        console.error（不计失败，供参考）：
        1. [console] tick $count
        """.trimIndent()

    @Test
    fun fingerprintIgnoresSrcdocLineAndCount() {
        val a = previewFail(10, 1, 500)
        val b = previewFail(40, 3, 800)
        assertNotEquals(a, b)
        assertEquals(
            StudioErrorRepeat.fingerprint("check_preview", a),
            StudioErrorRepeat.fingerprint("check_preview", b),
        )
        assertTrue(StudioErrorRepeat.normalizeErrorText(a).contains("[error] foo is not defined"))
        assertFalse(StudioErrorRepeat.normalizeErrorText(a).contains("tick "))
    }

    @Test
    fun stopsOnSeventhIdenticalFailureInARow() {
        assertEquals(7, StudioErrorRepeat.ERROR_REPEAT_LIMIT)
        val state = StudioErrorRepeat.State()
        for (i in 1 until StudioErrorRepeat.ERROR_REPEAT_LIMIT) {
            assertFalse(StudioErrorRepeat.note(state, "check_preview", true, previewFail(10 * i, i, 500)))
        }
        assertEquals(null, state.stop)
        assertTrue(StudioErrorRepeat.note(state, "check_preview", true, previewFail(99, 9, 900)))
        assertEquals("same", state.stop)
        assertTrue(StudioErrorRepeat.message("zh-CN", "same").contains("同一处连续失败了 7 次"))
    }

    @Test
    fun anyToolSuccessResetsCount() {
        val state = StudioErrorRepeat.State()
        val unknown = "未知工具：grep。最接近的工具是 grep_file，请改用它。"
        for (i in 1 until StudioErrorRepeat.ERROR_REPEAT_LIMIT) {
            assertFalse(StudioErrorRepeat.note(state, "grep", true, unknown))
        }
        assertFalse(StudioErrorRepeat.note(state, "read_file", false, "// 文件 a.js"))
        for (i in 1 until StudioErrorRepeat.ERROR_REPEAT_BUDGET - (StudioErrorRepeat.ERROR_REPEAT_LIMIT - 1)) {
            assertFalse(StudioErrorRepeat.note(state, "grep", true, unknown))
        }
        assertEquals(null, state.stop)
    }

    @Test
    fun runTestsCountDoesNotBreakFingerprint() {
        fun fail(n: Int): String =
            """
            应用测试失败（suite=ui, capability=stub）
            #stage=0x0@0,0/block/visible ~
            本轮 run_tests $n/20
            """.trimIndent()
        assertEquals(
            StudioErrorRepeat.fingerprint("run_tests", fail(1)),
            StudioErrorRepeat.fingerprint("run_tests", fail(7)),
        )
        val state = StudioErrorRepeat.State()
        for (i in 1 until StudioErrorRepeat.RUN_TESTS_SPIN_LIMIT) {
            assertFalse(StudioErrorRepeat.note(state, "run_tests", true, fail(i)))
        }
        assertFalse(StudioErrorRepeat.note(state, "write_file", false, "已写入 main.js"))
        assertTrue(StudioErrorRepeat.note(state, "run_tests", true, fail(9)))
        assertEquals("spin", state.stop)
        assertEquals(0, state.totalErrors)
        assertTrue(StudioErrorRepeat.message("zh-CN", "spin").contains("同一条测试失败连续 6 次"))
    }

    @Test
    fun runTestsPassOrDifferentFailureResetsSpin() {
        val state = StudioErrorRepeat.State()
        for (i in 1 until StudioErrorRepeat.RUN_TESTS_SPIN_LIMIT) {
            StudioErrorRepeat.note(state, "run_tests", true, "应用测试失败\n✗ a")
        }
        assertFalse(StudioErrorRepeat.note(state, "run_tests", true, "应用测试失败\n✗ b"))
        assertFalse(StudioErrorRepeat.note(state, "run_tests", false, "应用测试通过"))
        for (i in 1 until StudioErrorRepeat.RUN_TESTS_SPIN_LIMIT) {
            assertFalse(StudioErrorRepeat.note(state, "run_tests", true, "应用测试失败\n✗ a"))
        }
        assertEquals(null, state.stop)
    }

    @Test
    fun runTestsPassAlsoResetsOtherCounts() {
        val state = StudioErrorRepeat.State()
        for (i in 1 until StudioErrorRepeat.ERROR_REPEAT_LIMIT) {
            StudioErrorRepeat.note(state, "edit_file", true, "old_text not found")
        }
        assertFalse(StudioErrorRepeat.note(state, "run_tests", false, "应用测试通过"))
        assertFalse(StudioErrorRepeat.note(state, "edit_file", true, "old_text not found"))
    }

    @Test
    fun unknownToolSuggestsClosestOfferedName() {
        val offered = setOf("list_files", "read_file", "grep_file", "edit_file", "run_tests", "finish")
        assertEquals("grep_file", StudioUnknownTool.closestToolName("grep", offered))
        assertEquals("read_file", StudioUnknownTool.closestToolName("read_flie", offered))
        assertEquals(null, StudioUnknownTool.closestToolName("curl", offered))
        assertEquals(null, StudioUnknownTool.closestToolName("grep", setOf("read_file", "finish")))
        assertEquals(
            "未知工具：grep。最接近的工具是 grep_file，请改用它。",
            StudioUnknownTool.message("grep", offered, "zh-CN"),
        )
        assertEquals("未知工具：curl", StudioUnknownTool.message("curl", offered, "zh-CN"))
        assertEquals(
            "Unknown tool: grep. The closest tool is grep_file; use it instead.",
            StudioUnknownTool.message("grep", offered, "en"),
        )
        assertEquals("Unknown tool: curl", StudioUnknownTool.message("curl", offered, "en"))
    }

    @Test
    fun differentErrorsHitBudget() {
        val state = StudioErrorRepeat.State()
        for (i in 1 until 12) {
            assertFalse(StudioErrorRepeat.note(state, "edit_file", true, "missing $i"))
        }
        assertTrue(StudioErrorRepeat.note(state, "edit_file", true, "missing 12"))
        assertEquals("budget", state.stop)
        assertTrue(StudioErrorRepeat.message("zh-CN", "budget").contains("工具失败已经很多"))
    }

    @Test
    fun finishEmptyStarterStopsOnSecondTry() {
        val zh =
            "还是空白起始页。请先 write_file 写出 index.html / styles.css / main.js 再 check_preview → finish。"
        val en =
            "This is still the blank starter page. write_file index.html / styles.css / main.js, then check_preview → finish."
        val state = StudioErrorRepeat.State()
        assertEquals(2, StudioErrorRepeat.FINISH_EMPTY_STARTER_REPEAT_LIMIT)
        assertFalse(StudioErrorRepeat.note(state, "finish", true, zh))
        assertTrue(StudioErrorRepeat.note(state, "finish", true, zh))
        assertEquals("empty_finish", state.stop)
        assertTrue(StudioErrorRepeat.message("zh-CN", "empty_finish").contains("空白起始页上 finish"))

        val enState = StudioErrorRepeat.State()
        assertFalse(StudioErrorRepeat.note(enState, "finish", true, en))
        assertTrue(StudioErrorRepeat.note(enState, "finish", true, en))
        assertEquals("empty_finish", enState.stop)

        val other = StudioErrorRepeat.State()
        for (i in 1..StudioErrorRepeat.ERROR_REPEAT_LIMIT) {
            assertEquals(
                i == StudioErrorRepeat.ERROR_REPEAT_LIMIT,
                StudioErrorRepeat.note(other, "write_file", true, zh),
            )
        }
        assertEquals("same", other.stop)
    }
}
