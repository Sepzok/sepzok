package app.sepzok.runtime.studio

/**
 * Same-error fingerprint stop. Must stay aligned with
 * `src/lib/agent/kernel/errorRepeat.ts`.
 */
object StudioErrorRepeat {
    /** Same error fingerprint this many times with no tool success in between stops the turn. */
    const val ERROR_REPEAT_LIMIT = 7
    const val ERROR_REPEAT_BUDGET = 12
    const val FINISH_EMPTY_STARTER_REPEAT_LIMIT = 2

    /**
     * run_tests 是「改 → 测 → 再改」的验收闸门，失败不走 ERROR_REPEAT_LIMIT，也不计入
     * ERROR_REPEAT_BUDGET。同一条失败连续出现这么多次才算空转，这时停轮。
     */
    const val RUN_TESTS_SPIN_LIMIT = 6
    private const val RUN_TESTS_TOOL = "run_tests"

    private val EMPTY_STARTER_FINISH_RE =
        Regex("""空白起始页|blank starter page""", RegexOption.IGNORE_CASE)

    class State {
        val counts = linkedMapOf<String, Int>()
        var totalErrors: Int = 0
        var stop: String? = null

        /** Consecutive identical run_tests failures (reset by a run_tests success or a different failure). */
        var runTestsSpinFingerprint: String? = null
        var runTestsSpinCount: Int = 0
    }

    fun normalizeErrorText(content: String): String {
        var text = content
        text = text.replace(Regex("""console\.error（不计失败，供参考）：[\s\S]*$"""), "")
        text = text.replace(Regex("""运行日志（不计失败，供参考）：[\s\S]*$"""), "")
        text =
            text.replace(
                Regex(
                    """console\.error \(does not fail the check; for reference\):[\s\S]*$""",
                    RegexOption.IGNORE_CASE,
                ),
                "",
            )
        text =
            text.replace(
                Regex(
                    """Runtime logs \(does not fail the check; for reference\):[\s\S]*$""",
                    RegexOption.IGNORE_CASE,
                ),
                "",
            )
        text = text.replace(Regex("""(?:^|\n)\s*(?:位置：|Location:)[^\n]*""", RegexOption.IGNORE_CASE), "")
        text =
            text.replace(
                Regex(
                    """(?:^|\n)\s*(?:堆栈：|Stack:)\s*\n[\s\S]*?(?=\n\n|\n\s*\d+\.\s*\[|$)""",
                    RegexOption.IGNORE_CASE,
                ),
                "\n",
            )
        text = text.replace(Regex("""本轮 check_preview 第 \d+ 次（无次数上限）"""), "")
        text = text.replace(Regex("""本轮 check_preview \d+/\d+"""), "")
        text = text.replace(Regex("""check_preview #\d+ this run[^\n]*""", RegexOption.IGNORE_CASE), "")
        text = text.replace(Regex("""本轮 run_tests 第 \d+ 次（不限）"""), "")
        text = text.replace(Regex("""本轮 run_tests \d+/\d+"""), "")
        text = text.replace(Regex("""run_tests #\d+ this run[^\n]*""", RegexOption.IGNORE_CASE), "")
        text = text.replace(Regex("""waitMs=\d+"""), "waitMs")
        text = text.replace(Regex("""about:srcdoc:\d+:\d+""", RegexOption.IGNORE_CASE), "about:srcdoc")

        val cores = ArrayList<String>()
        val numbered = Regex("""^\s*\d+\.\s*\[(\w+)\]\s*(.+)$""", RegexOption.MULTILINE)
        for (match in numbered.findAll(text)) {
            cores.add("[${match.groupValues[1]}] ${match.groupValues[2].trim()}")
        }
        if (cores.isNotEmpty()) {
            return cores.joinToString(" | ").replace(Regex("""\s+"""), " ").trim().take(240)
        }
        return text.replace(Regex("""\s+"""), " ").trim().take(240)
    }

    fun fingerprint(name: String, content: String): String = "$name:${normalizeErrorText(content)}"

    fun isEmptyStarterFinishError(name: String, content: String): Boolean =
        name == "finish" && EMPTY_STARTER_FINISH_RE.containsMatchIn(content)

    private fun repeatLimitFor(name: String, content: String): Int =
        if (isEmptyStarterFinishError(name, content)) {
            FINISH_EMPTY_STARTER_REPEAT_LIMIT
        } else {
            ERROR_REPEAT_LIMIT
        }

    /** Record one tool result. Returns true when this run should stop. */
    fun note(state: State, name: String, isError: Boolean, content: String): Boolean {
        if (!isError) {
            state.counts.clear()
            if (name == RUN_TESTS_TOOL) {
                state.runTestsSpinFingerprint = null
                state.runTestsSpinCount = 0
            }
            return false
        }
        if (name == RUN_TESTS_TOOL) return noteRunTestsFailure(state, content)
        state.totalErrors += 1
        val fp = fingerprint(name, content)
        val next = (state.counts[fp] ?: 0) + 1
        state.counts[fp] = next
        val limit = repeatLimitFor(name, content)
        if (next >= limit) {
            state.stop =
                if (isEmptyStarterFinishError(name, content)) {
                    "empty_finish"
                } else {
                    "same"
                }
            return true
        }
        if (state.totalErrors >= ERROR_REPEAT_BUDGET) {
            state.stop = "budget"
            return true
        }
        return false
    }

    private fun noteRunTestsFailure(state: State, content: String): Boolean {
        val fp = fingerprint(RUN_TESTS_TOOL, content)
        state.runTestsSpinCount =
            if (state.runTestsSpinFingerprint == fp) state.runTestsSpinCount + 1 else 1
        state.runTestsSpinFingerprint = fp
        if (state.runTestsSpinCount >= RUN_TESTS_SPIN_LIMIT) {
            state.stop = "spin"
            return true
        }
        return false
    }

    fun message(locale: String, stop: String? = null): String {
        if (stop == "spin") {
            return if (StudioToolCopy.isEn(locale)) {
                "Stopped after the same test failure repeated $RUN_TESTS_SPIN_LIMIT times in a row. Fix the code before running tests again; finish stays blocked until tests pass. This turn is incomplete."
            } else {
                "同一条测试失败连续 $RUN_TESTS_SPIN_LIMIT 次，这一轮先停下。先改代码再跑测试；测试没过不能 finish。"
            }
        }
        if (stop == "budget") {
            return if (StudioToolCopy.isEn(locale)) {
                "Stopped after 12 tool failures in this turn. This turn is incomplete."
            } else {
                "这一轮工具失败已经很多，先停下。"
            }
        }
        if (stop == "empty_finish") {
            return if (StudioToolCopy.isEn(locale)) {
                "Stopped after finish failed on the blank starter page $FINISH_EMPTY_STARTER_REPEAT_LIMIT times. write_file index.html / styles.css / main.js first. This turn is incomplete."
            } else {
                "空白起始页上 finish 已连续失败 $FINISH_EMPTY_STARTER_REPEAT_LIMIT 次，这一轮先停下。请先 write_file 写出 index.html / styles.css / main.js。"
            }
        }
        return if (StudioToolCopy.isEn(locale)) {
            "Stopped after the same error repeated $ERROR_REPEAT_LIMIT times in a row. This turn is incomplete."
        } else {
            "同一处连续失败了 $ERROR_REPEAT_LIMIT 次，这一轮先停下。"
        }
    }
}
