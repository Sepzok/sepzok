package app.sepzok.runtime.studio

import org.json.JSONArray
import org.json.JSONObject

/** Twin of src/lib/agent/appTestRunner.ts path/gate helpers. */
object StudioAppTests {
    private val UI_TEST_RE = Regex("""^tests/ui(?:-[^/]+)?\.js$""")
    private val UNIT_TEST_RE = Regex("""^tests/unit(?:-[^/]+)?\.js$""")
    private val UI_WALK_RE =
        Regex("""\b(?:suyzoyTest|sepzapTest|zaogetTest|pocketTest)\.(?:click|fill|expectText)\s*\(""")

    fun normalizePath(path: String): String {
        var p = path.trim()
        if (p.startsWith("./")) p = p.substring(2)
        if (p.startsWith("/")) p = p.substring(1)
        return p
    }

    fun isTestAsset(path: String): Boolean = normalizePath(path).startsWith("tests/")

    fun listUiTestPaths(workspace: StudioWorkspace): List<String> {
        return workspace.workingSet.allPaths()
            .filter { UI_TEST_RE.matches(normalizePath(it)) }
            .sorted()
    }

    fun listUnitTestPaths(workspace: StudioWorkspace): List<String> {
        return workspace.workingSet.allPaths()
            .filter { UNIT_TEST_RE.matches(normalizePath(it)) }
            .sorted()
    }

    fun hasRunnable(workspace: StudioWorkspace): Boolean {
        return listUiTestPaths(workspace).isNotEmpty() || listUnitTestPaths(workspace).isNotEmpty()
    }

    fun uiTestLacksMainPath(source: String): Boolean = !UI_WALK_RE.containsMatchIn(source)

    fun thinUiTestRejectMessage(workspace: StudioWorkspace): String? {
        val paths = listUiTestPaths(workspace)
        if (paths.isEmpty()) return null
        val combined = paths.joinToString("\n") { workspace.file(it).orEmpty() }
        if (!uiTestLacksMainPath(combined)) return null
        return "tests/ui.js 必须点按或核对主路径文本（click / fill / expectText），不能只 expectVisible。"
    }

    fun testsRequirePresent(requireTests: String, startedUsable: Boolean): Boolean {
        if (requireTests == "always") return true
        if (requireTests == "after_usable" && startedUsable) return true
        return false
    }

    fun testsRequireUi(requireTests: String, startedUsable: Boolean): Boolean {
        return requireTests == "after_usable" && startedUsable
    }

    fun suiteCoversPresent(
        suite: String?,
        presentUi: Boolean,
        presentUnit: Boolean,
    ): Boolean {
        if (suite.isNullOrBlank()) return false
        if (!presentUi && !presentUnit) return true
        if (suite == "all") return true
        if (suite == "ui") return presentUi && !presentUnit
        if (suite == "unit") return presentUnit && !presentUi
        return false
    }

    fun gateSatisfied(
        workspace: StudioWorkspace,
        requirePresent: Boolean,
        requireUi: Boolean,
    ): Boolean {
        val ui = listUiTestPaths(workspace).isNotEmpty()
        val unit = listUnitTestPaths(workspace).isNotEmpty()
        if (requireUi && !ui) return false
        if (!ui && !unit) return !requirePresent
        if (workspace.lastRunTestsUnsupported) return true
        if (!workspace.lastRunTestsOk) return false
        return suiteCoversPresent(workspace.lastRunTestsSuite, ui, unit)
    }

    fun evaluateRunTestsOk(
        workspace: StudioWorkspace,
        resultOk: Boolean,
        empty: Boolean,
        unsupported: Boolean,
        suite: String,
    ): Boolean {
        val covered =
            suiteCoversPresent(
                suite,
                listUiTestPaths(workspace).isNotEmpty(),
                listUnitTestPaths(workspace).isNotEmpty(),
            )
        return !unsupported &&
            ((empty && !hasRunnable(workspace)) || (resultOk && !empty && covered))
    }

    fun interactHash(workspace: StudioWorkspace): String {
        val keys =
            workspace.workingSet.allPaths().filter { !isTestAsset(it) }.sorted()
        return buildString {
            append("entry:")
            append(workspace.entry)
            append('\n')
            for (key in keys) {
                append(key)
                append('\n')
                append(workspace.file(key).orEmpty())
                append("\n\u0000")
            }
        }
    }

    fun testsFinishReason(workspace: StudioWorkspace): String? {
        if (!workspace.mutatedThisRun) return null
        if (workspace.workspaceTag != "app" && workspace.workspaceTag != "light-app") return null
        if (workspace.requireTests == "never") return null
        val requireUi = testsRequireUi(workspace.requireTests, workspace.startedUsable)
        val requirePresent = testsRequirePresent(workspace.requireTests, workspace.startedUsable)
        val thin = thinUiTestRejectMessage(workspace)
        if (requireUi && thin != null) return thin
        if (requireUi && listUiTestPaths(workspace).isEmpty()) {
            return "已是可用应用，改主路径须维护 tests/ui.js（含 click / fill / expectText）并 run_tests 通过。"
        }
        if (!gateSatisfied(workspace, requirePresent, requireUi)) {
            if (requirePresent || hasRunnable(workspace)) {
                return "须 run_tests 通过才能 finish。"
            }
        }
        return null
    }

    fun formatRunTests(
        ok: Boolean,
        empty: Boolean,
        unsupported: Boolean,
        suite: String,
        message: String,
        results: JSONArray,
        runtimeErrors: List<String>,
        screenshotCount: Int,
        runCount: Int,
    ): String {
        if (unsupported) {
            return listOf(
                "当前环境无法运行应用测试（无 DOM）。",
                "在安装版随造里再试；Node 单测请注入 setAppTestRunner。",
                "本轮 run_tests 第 $runCount 次（不限）",
            ).joinToString("\n")
        }
        if (empty) {
            return listOf(
                message.ifBlank { "未找到可跑测试文件（tests/ui.js / tests/unit.js 等）" },
                "本轮 run_tests 第 $runCount 次（不限）",
            ).joinToString("\n")
        }
        val lines = ArrayList<String>()
        lines.add(
            if (ok) "应用测试通过（suite=$suite, capability=stub）"
            else "应用测试失败（suite=$suite, capability=stub）",
        )
        if (message.isNotBlank()) lines.add(message)
        val cap = results.length().coerceAtMost(20)
        for (i in 0 until cap) {
            val row = results.optJSONObject(i) ?: continue
            val mark = if (row.optBoolean("ok")) "✓" else "✗"
            val name = row.optString("name")
            val detail = row.optString("detail")
            lines.add("$mark $name${if (detail.isNotBlank()) " — $detail" else ""}")
        }
        if (runtimeErrors.isNotEmpty()) {
            lines.add("运行时错误：")
            for (err in runtimeErrors.take(5)) lines.add("- $err")
        }
        if (screenshotCount > 0) {
            lines.add("已附 $screenshotCount 张截图，请根据截图目视检查 UI 是否符合需求（非像素基线比对）。")
        }
        lines.add("本轮 run_tests 第 $runCount 次（不限）")
        return lines.joinToString("\n")
    }

    fun parseDonePayload(raw: String?): JSONObject? {
        if (raw.isNullOrBlank()) return null
        return try {
            val obj = JSONObject(raw)
            if (obj.optString("type") == "done") {
                val payload = obj.opt("payload")
                if (payload is JSONObject) payload else obj
            } else {
                obj.optJSONObject("payload") ?: obj
            }
        } catch (_: Exception) {
            null
        }
    }
}
