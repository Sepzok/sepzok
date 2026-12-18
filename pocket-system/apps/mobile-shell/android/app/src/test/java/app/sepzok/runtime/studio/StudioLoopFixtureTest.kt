package app.sepzok.runtime.studio

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.Parameterized

@RunWith(Parameterized::class)
class StudioLoopFixtureTest(
    private val caseId: String,
) {
    @Test
    fun matchesSharedFixture() {
        val cse = requireNotNull(caseById[caseId]) { "missing case $caseId" }
        runCase(cse)
    }

    companion object {
        private val fixture: JSONObject =
            JSONObject(
                StudioLoopFixtureTest::class.java.classLoader!!
                    .getResourceAsStream("studio/loopFixture.json")!!
                    .bufferedReader()
                    .readText(),
            )

        private val caseById: Map<String, JSONObject> =
            buildMap {
                val cases = fixture.getJSONArray("cases")
                for (i in 0 until cases.length()) {
                    val row = cases.getJSONObject(i)
                    put(row.getString("id"), row)
                }
            }

        @JvmStatic
        @Parameterized.Parameters(name = "{0}")
        fun caseIds(): List<Array<String>> = caseById.keys.map { arrayOf(it) }

        private fun runCase(cse: JSONObject) {
            val systemPrompt = fixture.getString("systemPrompt")
            val llm = ScriptedLlm(cse.getJSONArray("llm"))
            val tools =
                StudioToolExecutor { name, arguments, workspace ->
                    StudioAgentTools.executeDataTool(
                        name,
                        arguments,
                        workspace,
                        preview = InProcessPreview(),
                    )
                }
            val files = jsonStringMap(cse.getJSONObject("files"))
            val toolNames = jsonStringList(cse.getJSONArray("tools")).toSet()
            val history = ArrayList<StudioLlmMessage>()
            val hist = cse.getJSONArray("history")
            for (i in 0 until hist.length()) {
                val h = hist.getJSONObject(i)
                history.add(StudioLlmMessage(h.getString("role"), h.getString("content")))
            }
            val pendingLive = ArrayList<String>()
            val live = cse.optJSONArray("pullLive")
            if (live != null) {
                for (i in 0 until live.length()) {
                    val text = live.optString(i, "").trim()
                    if (text.isNotEmpty()) pendingLive.add(text)
                }
            }
            val jobs =
                if ("check_preview" in toolNames) {
                    StudioAgentJobs("fixture-${cse.getString("id")}")
                } else {
                    null
                }
            val input =
                StudioLoopInput(
                    systemPrompt = systemPrompt,
                    userPrompt = cse.getString("userPrompt"),
                    history = history,
                    files = files,
                    entry = "index.html",
                    name = "fixture",
                    description = "",
                    tools = toolNames,
                    limits =
                        StudioLoopLimits(
                            maxTurns = cse.getInt("maxTurns"),
                            contextCharBudget = cse.getInt("contextCharBudget"),
                            enableThinking = cse.getString("tier") != "turbo",
                            maxCheckPreview = 3,
                        ),
                    workspaceTag = cse.optString("workspaceTag", "app").ifEmpty { "app" },
                    requirePreview = true,
                    requireTests = "never",
                    retryNoToolTextOnce = cse.optBoolean("retryNoToolTextOnce", false),
                    skipEndCheck =
                        StudioLoopDecide.skipNudgeForLoop(
                            skipEndCheck = cse.optBoolean("skipEndCheck", true),
                            runEndCheck = cse.optBoolean("runEndCheck", false),
                        ),
                )
            val expect = cse.getJSONObject("expect")
            val errorKind = expect.optString("errorKind", "")
            val result =
                try {
                    StudioAgentLoop.run(
                        input = input,
                        llm = llm,
                        tools = tools,
                        jobs = jobs,
                        pullLiveInjects =
                            if (pendingLive.isEmpty()) {
                                null
                            } else {
                                {
                                    val out = pendingLive.toList()
                                    pendingLive.clear()
                                    out
                                }
                            },
                    )
                } catch (err: IllegalStateException) {
                    if (errorKind.isEmpty()) throw err
                    assertEquals(expect.getInt("turns"), llm.index)
                    val msg = err.message ?: ""
                    when (errorKind) {
                        "page_need_tool" ->
                            assertTrue(msg.contains("单页") || msg.contains("工具"))
                        "no_answer_no_files" -> assertTrue(msg.contains("没有"))
                        else -> assertTrue(msg.contains("没有"))
                    }
                    val hintKind = expect.optString("userHintKind", "")
                    if (hintKind.isNotEmpty()) {
                        assertHintKind(hintKind, llm.lastMessages)
                    }
                    return
                }
            if (errorKind.isNotEmpty()) {
                fail("expected error $errorKind")
            }
            assertEquals(expect.getString("endReason"), result.endReason)
            assertEquals(expect.getInt("turns"), result.turns)
            if (expect.optBoolean("systemSurvivesTrim", true)) {
                assertTrue(llm.lastMessages.any { it.role == "system" })
                assertEquals("system", llm.lastMessages.first().role)
            }
            if (expect.optBoolean("toolCallShape")) {
                assertTrue(StudioAgentLoop.assertToolCallShape(result.toolCallsSeen))
            }
            val wrote = expect.optString("wrotePath", "")
            if (wrote.isNotEmpty()) {
                assertTrue(result.files.containsKey(wrote))
            }
            val wantFiles = expect.optJSONObject("files")
            if (wantFiles != null) {
                val keys = wantFiles.keys()
                while (keys.hasNext()) {
                    val path = keys.next()
                    assertEquals(wantFiles.getString(path), result.files[path])
                }
            }
            val hintKind = expect.optString("userHintKind", "")
            if (hintKind.isNotEmpty()) {
                assertHintKind(hintKind, llm.lastMessages)
            }
            if (expect.optBoolean("forceFinishTools")) {
                assertTrue("missing finish-only required turn", llm.forceFinishTurns.isNotEmpty())
            }
            val needle = expect.optString("messageContains", "")
            if (needle.isNotEmpty()) {
                val blob =
                    (llm.lastMessages + result.messages).joinToString("\n") { it.content ?: "" }
                assertTrue("missing $needle", blob.contains(needle))
            }
            if (
                !cse.has("resumeUserPrompt") ||
                    !cse.has("resumeLlm") ||
                    !cse.has("expectResume")
            ) {
                return
            }
            val resumeLlm = ScriptedLlm(cse.getJSONArray("resumeLlm"))
            val resumeExpect = cse.getJSONObject("expectResume")
            val second =
                StudioAgentLoop.run(
                    input =
                        input.copy(
                            userPrompt = cse.getString("resumeUserPrompt"),
                            history =
                                listOf(
                                    StudioLlmMessage("user", cse.getString("userPrompt")),
                                    StudioLlmMessage(
                                        "assistant",
                                        result.assistantSummary.ifBlank { "要横排还是竖排？" },
                                    ),
                                ),
                            files = result.files.toMutableMap(),
                        ),
                    llm = resumeLlm,
                    tools = tools,
                )
            assertEquals(resumeExpect.getString("endReason"), second.endReason)
            assertEquals(resumeExpect.getInt("turns"), second.turns)
        }

        private fun assertHintKind(kind: String, messages: List<StudioLlmMessage>) {
            val text =
                messages
                    .filter { it.role == "user" }
                    .joinToString("\n") { it.content ?: "" }
            val ok =
                when (kind) {
                    "length_continue" ->
                        text.contains(StudioLoopDecide.LENGTH_CONTINUE_HINT_ZH) ||
                            text.contains(StudioLoopDecide.LENGTH_CONTINUE_HINT_EN)
                    "nudge_finish" ->
                        text.contains(StudioLoopDecide.FINISH_NOW_HINT_ZH) ||
                            text.contains(StudioLoopDecide.FINISH_NOW_HINT_EN) ||
                            text.contains(StudioLoopDecide.PREVIEW_THEN_FINISH_HINT_ZH) ||
                            text.contains(StudioLoopDecide.PREVIEW_THEN_FINISH_HINT_EN)
                    "page_retry" ->
                        text.contains(StudioLoopDecide.PAGE_RETRY_HINT_ZH) ||
                            text.contains(StudioLoopDecide.PAGE_RETRY_HINT_EN)
                    else -> {
                        fail("unknown hint $kind")
                        false
                    }
                }
            assertTrue("missing $kind hint", ok)
        }
    }

    private class ScriptedLlm(
        private val turns: org.json.JSONArray,
    ) : StudioLlmClient {
        var index = 0
        var lastMessages: List<StudioLlmMessage> = emptyList()

        var lastToolChoice: String = "auto"
        var lastTools: Set<String> = emptySet()
        val forceFinishTurns = ArrayList<Int>()

        override fun chat(
            messages: List<StudioLlmMessage>,
            tools: Set<String>,
            enableThinking: Boolean,
            toolChoice: String,
        ): StudioLlmResponse {
            lastMessages = messages
            lastTools = tools
            lastToolChoice = toolChoice
            if (toolChoice == "required" && tools == setOf("finish")) {
                forceFinishTurns.add(index)
            }
            require(index < turns.length()) { "no more fixture llm turns" }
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
                thinking = row.optString("thinking"),
            )
        }
    }

    private class InProcessPreview : StudioPreviewRunner {
        override fun run(
            workspace: StudioWorkspace,
            entry: String,
            waitMs: Int,
        ): StudioPreviewResult {
            val html = workspace.file(entry) ?: workspace.file("index.html") ?: ""
            val srcdoc = StudioAgentPreview.buildSrcdoc(html)
            val errors = if (srcdoc.contains("throw ")) listOf("runtime") else emptyList()
            return StudioAgentPreview.assemble(errors = errors, srcdoc = srcdoc)
        }
    }
}
