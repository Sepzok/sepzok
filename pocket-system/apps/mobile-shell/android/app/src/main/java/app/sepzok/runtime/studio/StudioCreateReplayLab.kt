package app.sepzok.runtime.studio

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * Scripted LLM for create e2e and promo 做同款.
 * Lab ids stay debug-only. Product documents (`promo-*`) replay only for the bound `appId`.
 */
object StudioCreateReplayLab {
    private const val ASSET = "studio/create-expense-loop.json"
    private const val FILL_ITERATE = "请据此继续修改应用"
    private const val FILL_ITERATE_EN = "Continue modifying the app based on what you have"
    private val WORKSPACE_HINT_MARKERS =
        arrayOf(
            "【工作区提示】",
            "[Workspace]",
            "【独立网页】",
            "[Skin workspace]",
            "【皮肤工作区】",
            "【场景工作区】",
            "[Scene workspace]",
            "【用户可见语言】",
            "[User-visible language]",
        )

    @Volatile private var document: JSONObject? = null
    @Volatile private var productBoundAppId: String? = null
    private val toolIndex = HashMap<String, Int>()
    private var ideaIndex = 0
    private var lastUser = ""
    private var stopUntilNewUser = false

    @Synchronized
    fun allowed(debug: Boolean): Boolean {
        val doc = document ?: return false
        if (doc.optString("id").startsWith("promo-")) return true
        return debug
    }

    /**
     * Official 做同款 cassette is installed. JS install sets [REPLAY_APP_TEST_RUNNER];
     * native tools must stub run_tests / check_preview the same way so finish is not
     * blocked by live Chromium drift against a recorded suite.
     */
    @Synchronized
    fun isScriptedReplayActive(): Boolean = document != null

    @Synchronized
    fun isProductReplayActive(): Boolean {
        val doc = document ?: return false
        return doc.optString("id").startsWith("promo-") &&
            !productBoundAppId.isNullOrBlank()
    }

    /** True only when [appId] matches the bound product remix app. */
    @Synchronized
    fun servesProductApp(appId: String?): Boolean {
        if (!isProductReplayActive()) return false
        val bound = productBoundAppId?.trim().orEmpty()
        val run = appId?.trim().orEmpty()
        return bound.isNotEmpty() && run == bound
    }

    /**
     * Host boundary wrapper for check_preview during product replay (mirrors JS
     * setPreviewCheckRunner). Keeps StudioAgentToolExec completely free of replay checks.
     */
    fun previewRunner(appId: String?, base: StudioPreviewRunner): StudioPreviewRunner {
        if (!servesProductApp(appId)) return base
        return object : StudioPreviewRunner {
            override fun run(
                workspace: StudioWorkspace,
                entry: String,
                waitMs: Int,
            ): StudioPreviewResult =
                StudioPreviewResult(ok = true, errors = emptyList())
        }
    }

    /**
     * Host boundary wrapper for run_tests / interact_preview during product replay
     * (mirrors JS REPLAY_APP_TEST_RUNNER / setPreviewInteractRunner).
     */
    fun chromiumRunner(appId: String?, base: StudioChromiumRunner): StudioChromiumRunner {
        if (!servesProductApp(appId)) return base
        return object : StudioChromiumRunner {
            override fun interact(workspace: StudioWorkspace, arguments: String): StudioToolResult =
                StudioToolResult("create-replay: interact_preview ok")

            override fun runTests(workspace: StudioWorkspace, arguments: String): StudioToolResult {
                val suite = StudioAgentTools.parseArgs(arguments).optString("suite").ifBlank { "all" }
                return StudioToolResult("create-replay: run_tests ok (suite=$suite, capability=stub)")
            }

            override fun runModuleTool(
                name: String,
                arguments: String,
                workspace: StudioWorkspace,
            ): StudioToolResult = base.runModuleTool(name, arguments, workspace)
        }
    }

    /** Product promo replay; document must include a non-blank top-level `appId`. */
    @Synchronized
    fun setProductDocument(json: String): String {
        val trimmed = json.trim()
        if (trimmed.isEmpty()) {
            clear()
            return JSONObject().put("ok", true).put("id", "").toString()
        }
        val root = JSONObject(trimmed)
        val id = root.optString("id")
        if (!id.startsWith("promo-")) {
            throw IllegalArgumentException("unknown promo replay: $id")
        }
        if (root.optString("format") != "sepzap-studio-loop-fixture") {
            throw IllegalArgumentException("promo replay format")
        }
        val boundAppId = root.optString("appId").trim()
        if (boundAppId.isEmpty()) {
            throw IllegalArgumentException("promo replay appId")
        }
        document = root
        productBoundAppId = boundAppId
        toolIndex.clear()
        ideaIndex = 0
        lastUser = ""
        stopUntilNewUser = false
        return JSONObject().put("ok", true).put("id", id).toString()
    }

    @Synchronized
    fun set(
        id: String,
        context: Context?,
        debug: Boolean,
    ): String {
        if (!debug) {
            throw IllegalStateException("create-replay lab is debug only")
        }
        val trimmed = id.trim()
        if (trimmed.isEmpty()) {
            clear()
            return JSONObject().put("ok", true).put("id", "").toString()
        }
        if (trimmed != "expense-v1" && trimmed != "remix-v1") {
            throw IllegalArgumentException("unknown create replay: $trimmed")
        }
        document = loadDocument(context)
        productBoundAppId = null
        toolIndex.clear()
        ideaIndex = 0
        lastUser = ""
        stopUntilNewUser = false
        return JSONObject().put("ok", true).put("id", trimmed).toString()
    }

    @Synchronized
    fun clear() {
        document = null
        productBoundAppId = null
        toolIndex.clear()
        ideaIndex = 0
        lastUser = ""
        stopUntilNewUser = false
    }

    @Synchronized
    fun takeChat(
        appId: String?,
        messages: List<StudioLlmMessage>,
        tools: Set<String>,
    ): StudioLlmResponse? {
        val doc = document ?: return null
        if (!servesApp(appId, doc)) return null
        if (tools.isEmpty()) {
            val phase = noToolsPhase(messages)
            return StudioLlmResponse(
                content = noToolsJson(doc, phase),
                toolCalls = emptyList(),
                finishReason = "stop",
            )
        }
        val user = currentRunUserContent(messages)
        if (user != lastUser) {
            lastUser = user
            stopUntilNewUser = false
        }
        if (stopUntilNewUser) {
            return StudioLlmResponse(
                content = "",
                toolCalls = emptyList(),
                finishReason = "stop",
            )
        }
        val intent = replayUserIntent(user)
        var phase = pickToolPhase(user)
        var rows = doc.getJSONObject("phases").getJSONObject(phase).getJSONArray("llm")
        var idx = toolIndex[phase] ?: 0
        // When the plan queue is exhausted, advance to layout (createReplay.ts)
        // so later tool turns in the same run still land files before finish.
        if (idx >= rows.length() && phase == "plan") {
            phase = "layout"
            rows = doc.getJSONObject("phases").getJSONObject(phase).getJSONArray("llm")
            idx = toolIndex[phase] ?: 0
        }
        if (idx >= rows.length()) {
            return StudioLlmResponse(
                content = "",
                toolCalls = emptyList(),
                finishReason = "stop",
            )
        }
        toolIndex[phase] = idx + 1
        val row = rows.getJSONObject(idx)
        // Product recordings replay faithfully through rejected finish/ask turns;
        // only DEV lab fixtures stop after a stop tool until a new user message.
        if (!isProductDocument(doc) && turnHasStopTool(row)) stopUntilNewUser = true
        return parseTurn(row)
    }

    @Synchronized
    fun takeOneshot(
        appId: String?,
        system: String,
        user: String,
    ): String? {
        val doc = document ?: return null
        if (!servesApp(appId, doc)) return null
        val phase =
            when {
                system.contains("对应到当前选项") -> "intent"
                system.contains("想一条可立刻动手做的") -> "idea"
                else -> "brief"
            }
        return noToolsJson(doc, phase)
    }

    private fun isProductDocument(doc: JSONObject): Boolean = doc.optString("id").startsWith("promo-")

    private fun servesApp(appId: String?, doc: JSONObject): Boolean {
        if (!isProductDocument(doc)) return true
        val bound = productBoundAppId?.trim().orEmpty()
        val run = appId?.trim().orEmpty()
        return bound.isNotEmpty() && run == bound
    }

    private fun loadDocument(context: Context?): JSONObject {
        context?.assets?.open(ASSET)?.use { stream ->
            return JSONObject(stream.bufferedReader().readText())
        }
        val stream =
            javaClass.classLoader?.getResourceAsStream(ASSET)
                ?: throw IllegalStateException("$ASSET missing")
        return JSONObject(stream.bufferedReader().readText())
    }

    private fun noToolsPhase(messages: List<StudioLlmMessage>): String {
        val system = messages.firstOrNull { it.role == "system" }?.content.orEmpty()
        return when {
            system.contains("对应到当前选项") -> "intent"
            system.contains("想一条可立刻动手做的") -> "idea"
            else -> "brief"
        }
    }

    private fun currentRunUserContent(messages: List<StudioLlmMessage>): String {
        val users = messages.filter { it.role == "user" }.map { it.content.orEmpty() }
        return users.lastOrNull { text -> WORKSPACE_HINT_MARKERS.any { text.contains(it) } }
            ?: users.lastOrNull().orEmpty()
    }

    private fun replayUserIntent(user: String): String {
        var cut = user
        for (marker in WORKSPACE_HINT_MARKERS) {
            val idx = cut.indexOf(marker)
            if (idx >= 0) cut = cut.substring(0, idx)
        }
        return cut.trim()
    }

    private fun pickToolPhase(user: String): String {
        val intent = replayUserIntent(user)
        if (
            intent.contains("任务计划还不能勾") ||
                intent.contains("先写 plans/1.md")
        ) {
            return "plan"
        }
        if (
            intent.contains("按这份计划开始做") ||
                intent.contains("按改过的清单继续做") ||
                intent.contains("Start from this plan") ||
                intent.contains("Apply this plan")
        ) {
            return "layout"
        }
        if (
            intent.contains(FILL_ITERATE) ||
                intent.contains(FILL_ITERATE_EN) ||
                intent.contains("合计大一点") ||
                intent.contains("Larger total")
        ) {
            return "fillIterate"
        }
        if (
            intent.contains("请按这些意见改") ||
                intent.contains("先不要") ||
                intent.contains("先做") ||
                intent.contains("标题大一点") ||
                intent.contains("用户改了这版要有的清单")
        ) {
            return "layoutIterate"
        }
        return "plan"
    }

    private fun noToolsJson(
        doc: JSONObject,
        phase: String,
    ): String {
        val noTools = doc.optJSONObject("noTools") ?: throw IllegalStateException("loop json missing noTools")
        return when (phase) {
            "intent" -> noTools.getJSONObject("intent").toString()
            "idea" -> {
                val ideas = noTools.getJSONArray("ideas")
                if (ideas.length() == 0) throw IllegalStateException("create-replay: no idea in fixture")
                val idx = ideaIndex.coerceIn(0, ideas.length() - 1)
                ideaIndex += 1
                ideas.getJSONObject(idx).toString()
            }
            else -> noTools.getJSONObject("brief").toString()
        }
    }

    private fun turnHasStopTool(row: JSONObject): Boolean {
        val raw = row.optJSONArray("tool_calls") ?: return false
        for (i in 0 until raw.length()) {
            val name = raw.getJSONObject(i).optJSONObject("function")?.optString("name").orEmpty()
            if (name == "finish" || name == "ask_user") return true
        }
        return false
    }

    private fun parseTurn(row: JSONObject): StudioLlmResponse {
        val calls = ArrayList<StudioToolCallJson>()
        val raw = row.optJSONArray("tool_calls") ?: JSONArray()
        for (i in 0 until raw.length()) {
            val tc = raw.getJSONObject(i)
            val fn = tc.getJSONObject("function")
            calls.add(
                StudioToolCallJson(
                    id = tc.optString("id", "call_$i"),
                    name = fn.getString("name"),
                    arguments = fn.getString("arguments"),
                ),
            )
        }
        return StudioLlmResponse(
            content = row.optString("content"),
            toolCalls = calls,
            finishReason = row.optString("finish_reason", "stop"),
        )
    }
}
