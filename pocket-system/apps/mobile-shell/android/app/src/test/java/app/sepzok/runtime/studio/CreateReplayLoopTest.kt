package app.sepzok.runtime.studio

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CreateReplayLoopTest {
    private val fixture: JSONObject =
        JSONObject(
            javaClass.classLoader!!
                .getResourceAsStream("studio/create-expense-loop.json")!!
                .bufferedReader()
                .readText(),
        )

    @Test
    fun planPhaseDoesNotWriteFiles() {
        val events = ArrayList<StudioAgentLoop.JSONObjectEvent>()
        val files = starterFiles()
        val before = files["index.html"]
        val result = runPhase("plan", files, events)
        assertEquals("finished", result.endReason)
        assertEquals(before, result.files["index.html"])
        assertFalse(events.any { it.toolName == "write_file" })
        assertTrue(events.any { it.toolName == "update_create_plan" })
    }

    @Test
    fun productReplayDoesNotServeLoopForOtherAppId() {
        val boundApp = "loop-app-a"
        StudioCreateReplayLab.setProductDocument(
            """
            {"format":"sepzap-studio-loop-fixture","id":"promo-loop-test","appId":"$boundApp","phases":{"plan":{"llm":[{"content":"","tool_calls":[{"id":"c1","type":"function","function":{"name":"update_create_plan","arguments":"{}"}}],"finish_reason":"stop"}]},"layout":{"llm":[]},"layoutIterate":{"llm":[]},"fill":{"llm":[]},"fillIterate":{"llm":[]}},"noTools":{"intent":{},"ideas":[{"title":"x","goal":"y"}],"brief":{"recap":"z"}}}
            """.trimIndent(),
        )
        try {
            val replayLlm =
                object : StudioLlmClient {
                    override fun chat(
                        messages: List<StudioLlmMessage>,
                        tools: Set<String>,
                        enableThinking: Boolean,
                        toolChoice: String,
                    ): StudioLlmResponse {
                        // null = the real-model path; it answers on its own, never the promo turns.
                        return StudioCreateReplayLab.takeChat("other-app", messages, tools)
                            ?: StudioLlmResponse("真实模型回复", emptyList(), "stop")
                    }
                }
            val events = ArrayList<StudioAgentLoop.JSONObjectEvent>()
            val result =
                StudioAgentLoop.run(
                    input =
                        StudioLoopInput(
                            systemPrompt = fixture.getString("systemPrompt"),
                            userPrompt = "记花销，能加一笔和看合计",
                            history = emptyList(),
                            files = starterFiles(),
                            entry = "index.html",
                            name = "记花销",
                            description = "",
                            tools = setOf("update_create_plan"),
                            limits = StudioLoopLimits(8, 400_000, false, 3),
                            workspaceTag = "app",
                            requirePreview = true,
                            requireTests = "never",
                        ),
                    llm = replayLlm,
                    tools =
                        StudioToolExecutor { _, _, _ ->
                            StudioToolResult(content = "ok")
                        },
                    onEvent = { ev -> events.add(ev) },
                )
            assertEquals("finished", result.endReason)
            assertTrue(events.none { it.toolName == "update_create_plan" })
        } finally {
            StudioCreateReplayLab.clear()
        }
    }

    @Test
    fun firstRunWritesPersistWithDirtyPaths() {
        val events = ArrayList<StudioAgentLoop.JSONObjectEvent>()
        val result = runPhase("layout", files = starterFiles(), events)
        assertEquals("finished", result.endReason)
        assertTrue(result.files["main.js"]!!.contains("localStorage"))
        assertTrue(result.files["main.js"]!!.contains("pocket.expense"))
        assertTrue(events.any { it.type == "tool_start" && it.toolName == "read_file" })
        assertTrue(
            events.any {
                it.type == "tool_end" &&
                    it.toolName == "write_file" &&
                    it.dirtyPaths?.contains("main.js") == true
            },
        )
        val index = StudioWorkspaceCrossing.workspaceIndex(result.files)
        val paths = index.getJSONArray("files")
        val listed = (0 until paths.length()).map { paths.getJSONObject(it).getString("path") }
        assertTrue(listed.contains("main.js"))
        assertTrue(listed.contains("index.html"))
    }

    private fun starterFiles(): MutableMap<String, String> {
        val raw = fixture.getJSONObject("starterFiles")
        val out = HashMap<String, String>()
        for (key in raw.keys()) {
            out[key] = raw.getString(key)
        }
        return out
    }

    private fun runPhase(
        phase: String,
        files: MutableMap<String, String>,
        events: MutableList<StudioAgentLoop.JSONObjectEvent>? = null,
    ): StudioLoopResult {
        val tools =
            fixture.getJSONArray("tools").let { arr ->
                (0 until arr.length()).map { arr.getString(it) }.toSet()
            }
        val llmTurns = fixture.getJSONObject("phases").getJSONObject(phase).getJSONArray("llm")
        return StudioAgentLoop.run(
            input =
                StudioLoopInput(
                    systemPrompt = fixture.getString("systemPrompt"),
                    userPrompt = "记花销，能加一笔和看合计",
                    history = emptyList(),
                    files = files,
                    entry = "index.html",
                    name = "记花销",
                    description = "",
                    tools = tools,
                    limits = StudioLoopLimits(8, 400_000, false, 3),
                    workspaceTag = "app",
                    requirePreview = true,
                    requireTests = "never",
                ),
            llm = ScriptedLlm(llmTurns),
            tools =
                StudioToolExecutor { name, arguments, workspace ->
                    StudioAgentTools.executeDataTool(
                        name,
                        arguments,
                        workspace,
                        preview = InProcessPreview(),
                    )
                },
            onEvent = { ev -> events?.add(ev) },
        )
    }

    private class ScriptedLlm(
        private val turns: JSONArray,
    ) : StudioLlmClient {
        var index = 0

        override fun chat(
            messages: List<StudioLlmMessage>,
            tools: Set<String>,
            enableThinking: Boolean,
            toolChoice: String,
        ): StudioLlmResponse {
            if (index >= turns.length()) {
                return StudioLlmResponse(
                    content = "",
                    toolCalls = emptyList(),
                    finishReason = "stop",
                )
            }
            val row = turns.getJSONObject(index)
            index += 1
            val calls = ArrayList<StudioToolCallJson>()
            val raw = row.getJSONArray("tool_calls")
            for (i in 0 until raw.length()) {
                val tc = raw.getJSONObject(i)
                val fn = tc.getJSONObject("function")
                calls.add(
                    StudioToolCallJson(
                        id = tc.getString("id"),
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

    private class InProcessPreview : StudioPreviewRunner {
        override fun run(
            workspace: StudioWorkspace,
            entry: String,
            waitMs: Int,
        ): StudioPreviewResult {
            val html =
                workspace.file(entry) ?: workspace.file("index.html") ?: ""
            val srcdoc = StudioAgentPreview.buildSrcdoc(html)
            val errors =
                if (srcdoc.contains("throw ")) listOf("runtime") else emptyList()
            return StudioAgentPreview.assemble(errors = errors, srcdoc = srcdoc)
        }
    }
}
