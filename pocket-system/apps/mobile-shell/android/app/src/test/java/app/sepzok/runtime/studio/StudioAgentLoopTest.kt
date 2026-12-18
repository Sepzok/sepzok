package app.sepzok.runtime.studio

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioAgentLoopTest {
    @Test
    fun resolveLimitsIgnoresWebviewCharBudget() {
        val limits =
            StudioAgentLoop.resolveLimits(
                tier = "standard",
                packMaxTurns = 80,
                packContextCharBudget = 400_000,
                packEnableThinking = true,
                packMaxCheckPreview = 3,
            )
        assertEquals(StudioAgentLoop.NATIVE_CONTEXT_CHAR_BUDGET, limits.contextCharBudget)
        assertTrue(limits.contextCharBudget > 400_000)
        assertEquals(80, limits.maxTurns)
        assertEquals(3, limits.maxCheckPreview)
    }

    @Test
    fun clampMinicpmBudgetCapsNativeDefault() {
        val wide =
            StudioLoopLimits(
                maxTurns = 12,
                contextCharBudget = StudioAgentLoop.NATIVE_CONTEXT_CHAR_BUDGET,
                enableThinking = true,
                maxCheckPreview = null,
            )
        val clamped = StudioAgentLoop.clampMinicpmBudget(wide)
        assertEquals(StudioAgentLoop.MINICPM_CONTEXT_CHAR_BUDGET, clamped.contextCharBudget)
        assertEquals(12, clamped.maxTurns)
        val already =
            StudioAgentLoop.clampMinicpmBudget(
                StudioLoopLimits(12, 2_400, true, null),
            )
        assertEquals(2_400, already.contextCharBudget)
    }

    @Test
    fun resolveLimitsHonorsOnDevicePackCharBudget() {
        val limits =
            StudioAgentLoop.resolveLimits(
                tier = "standard",
                packMaxTurns = 12,
                packContextCharBudget = 2_400,
                packEnableThinking = true,
                packMaxCheckPreview = null,
            )
        assertEquals(2_400, limits.contextCharBudget)
        assertEquals(12, limits.maxTurns)
    }

    @Test
    fun resolveLimitsDefaultsCheckPreviewUnlimited() {
        for (tier in listOf("turbo", "standard", "siege", "uncapped")) {
            val limits =
                StudioAgentLoop.resolveLimits(
                    tier = tier,
                    packMaxTurns = null,
                    packContextCharBudget = null,
                    packEnableThinking = null,
                    packMaxCheckPreview = null,
                )
            assertEquals(null, limits.maxCheckPreview)
            assertEquals(null, limits.maxTurns)
        }
    }

    @Test
    fun backgroundToolsOmitJobList() {
        assertFalse(StudioAgentJobs.BACKGROUND_TOOLS.contains("job_list"))
    }

    @Test
    fun nativeLoopKeepsOfficialBudgetAndKeepsLatestWriteBody() {
        val photo = "data:image/png;base64," + "HEAPCOPY_A_BIN_".repeat(80)
        val disk =
            MemoryFileBackend(
                linkedMapOf(
                    "index.html" to "<p>small</p>",
                    "assets/photo.bin" to photo,
                ),
            )
        val writeArgs =
            JSONObject()
                .put("path", "pages/extra.html")
                .put("contents", "<p>new</p>")
                .toString()
        val turns =
            org.json.JSONArray()
                .put(
                    JSONObject()
                        .put("content", "")
                        .put(
                            "tool_calls",
                            org.json.JSONArray().put(
                                JSONObject()
                                    .put("id", "c1")
                                    .put(
                                        "function",
                                        JSONObject()
                                            .put("name", "write_file")
                                            .put("arguments", writeArgs),
                                    ),
                            ),
                        )
                        .put("finish_reason", "stop"),
                )
                .put(
                    JSONObject()
                        .put("content", "done")
                        .put("tool_calls", org.json.JSONArray())
                        .put("finish_reason", "stop"),
                )
        val llm = ScriptedLlm(turns)
        val result =
            StudioAgentLoop.run(
                input =
                    StudioLoopInput(
                        systemPrompt = "sys",
                        userPrompt = "add page",
                        history = emptyList(),
                        files = mutableMapOf(),
                        entry = "index.html",
                        name = "t",
                        description = "",
                        tools = setOf("write_file", "finish"),
                        limits =
                            StudioLoopLimits(
                                80,
                                StudioAgentLoop.NATIVE_CONTEXT_CHAR_BUDGET,
                                false,
                                3,
                            ),
                        workspaceTag = "app",
                        requirePreview = false,
                        requireTests = "never",
                        skipEndCheck = true,
                        fileBackend = disk,
                    ),
                llm = llm,
                tools =
                    StudioToolExecutor { name, arguments, workspace ->
                        StudioAgentTools.executeDataTool(name, arguments, workspace)
                    },
            )
        assertEquals("finished", result.endReason)
        val pack =
            llm.lastMessages.joinToString("\n") { message ->
                buildString {
                    append(message.content ?: "")
                    message.toolCalls?.forEach { append(it.arguments) }
                }
            }
        assertFalse(pack.contains(photo))
        assertTrue(pack.contains("<p>new</p>"))
        assertFalse(pack.contains("_compressed"))
        assertTrue(pack.contains("pages/extra.html"))
        assertFalse(pack.contains(StudioAgentCompact.SUMMARY_HEAD))
        assertEquals("<p>new</p>", disk.read("pages/extra.html"))
        assertFalse(result.files.containsKey("assets/photo.bin"))
    }

    @Test
    fun nativeLoopKeepsWriteBodiesOnLaterTurns() {
        val oldArgs =
            JSONObject().put("path", "a.js").put("contents", "SECRET_OLD").toString()
        val newArgs =
            JSONObject().put("path", "b.js").put("contents", "SECRET_NEW").toString()
        val turns =
            org.json.JSONArray()
                .put(
                    JSONObject()
                        .put("content", "")
                        .put("tool_calls", org.json.JSONArray().put(writeCall("c1", oldArgs)))
                        .put("finish_reason", "stop"),
                )
                .put(
                    JSONObject()
                        .put("content", "")
                        .put("tool_calls", org.json.JSONArray().put(writeCall("c2", newArgs)))
                        .put("finish_reason", "stop"),
                )
                .put(
                    JSONObject()
                        .put("content", "done")
                        .put("tool_calls", org.json.JSONArray())
                        .put("finish_reason", "stop"),
                )
        val llm = ScriptedLlm(turns)
        val result =
            StudioAgentLoop.run(
                input =
                    StudioLoopInput(
                        systemPrompt = "sys",
                        userPrompt = "edit",
                        history = emptyList(),
                        files = mutableMapOf(),
                        entry = "index.html",
                        name = "t",
                        description = "",
                        tools = setOf("write_file", "finish"),
                        limits =
                            StudioLoopLimits(
                                80,
                                StudioAgentLoop.NATIVE_CONTEXT_CHAR_BUDGET,
                                false,
                                3,
                            ),
                        workspaceTag = "app",
                        requirePreview = false,
                        requireTests = "never",
                        skipEndCheck = true,
                    ),
                llm = llm,
                tools =
                    StudioToolExecutor { name, arguments, workspace ->
                        StudioAgentTools.executeDataTool(name, arguments, workspace)
                    },
            )
        assertEquals("finished", result.endReason)
        val toolCallArgs =
            llm.lastMessages
                .flatMap { it.toolCalls.orEmpty() }
                .joinToString("\n") { it.arguments }
        assertTrue(toolCallArgs.contains("SECRET_NEW"))
        assertTrue(toolCallArgs.contains("SECRET_OLD"))
        assertFalse(toolCallArgs.contains("_compressed"))
        assertTrue(toolCallArgs.contains("a.js"))
        assertEquals("SECRET_OLD", result.files["a.js"])
        assertEquals("SECRET_NEW", result.files["b.js"])
    }

    @Test
    fun parallelWritesUseScheduleAndOmitMessagesFromEvents() {
        val html = JSONObject().put("path", "index.html").put("contents", "<p>h</p>").toString()
        val css = JSONObject().put("path", "styles.css").put("contents", "p{}").toString()
        val js = JSONObject().put("path", "main.js").put("contents", "void 0").toString()
        val turns =
            org.json.JSONArray()
                .put(
                    JSONObject()
                        .put("content", "")
                        .put(
                            "tool_calls",
                            org.json.JSONArray()
                                .put(
                                    JSONObject()
                                        .put("id", "w1")
                                        .put(
                                            "function",
                                            JSONObject().put("name", "write_file").put("arguments", html),
                                        ),
                                )
                                .put(
                                    JSONObject()
                                        .put("id", "w2")
                                        .put(
                                            "function",
                                            JSONObject().put("name", "write_file").put("arguments", css),
                                        ),
                                )
                                .put(
                                    JSONObject()
                                        .put("id", "w3")
                                        .put(
                                            "function",
                                            JSONObject().put("name", "write_file").put("arguments", js),
                                        ),
                                ),
                        )
                        .put("finish_reason", "stop"),
                )
                .put(
                    JSONObject()
                        .put("content", "done")
                        .put("tool_calls", org.json.JSONArray())
                        .put("finish_reason", "stop"),
                )
        val llm = ScriptedLlm(turns)
        val events = ArrayList<StudioAgentLoop.JSONObjectEvent>()
        val sink = StudioAgentEventSink()
        val result =
            StudioAgentLoop.run(
                input =
                    StudioLoopInput(
                        systemPrompt = "SYSTEM_PREFIX_BODY",
                        userPrompt = "add files",
                        history = emptyList(),
                        files = mutableMapOf(),
                        entry = "index.html",
                        name = "t",
                        description = "",
                        tools = setOf("write_file", "finish"),
                        limits = StudioLoopLimits(8, 400_000, false, 3),
                        workspaceTag = "app",
                        requirePreview = false,
                        requireTests = "never",
                        skipEndCheck = true,
                    ),
                llm = llm,
                tools =
                    StudioToolExecutor { name, arguments, workspace ->
                        StudioAgentTools.executeDataTool(name, arguments, workspace)
                    },
                onEvent = { events.add(it) },
                trace = sink,
            )
        assertEquals("finished", result.endReason)
        assertEquals("<p>h</p>", result.files["index.html"])
        assertEquals("p{}", result.files["styles.css"])
        assertEquals("void 0", result.files["main.js"])
        val planned =
            listOf(
                ToolSchedule.PlannedCall("write_file", html, 0),
                ToolSchedule.PlannedCall("write_file", css, 1),
                ToolSchedule.PlannedCall("write_file", js, 2),
            )
        assertEquals(1, ToolSchedule.planToolGroups(planned).size)
        assertTrue(events.none { it.type == "llm_request" || it.type == "llm_response" })
        val joined = sink.lines.joinToString("\n")
        val requests = sink.lines.map { JSONObject(it) }.filter { it.getString("kind") == "llm_request" }
        assertEquals(2, requests.size)
        val firstMsgs = requests[0].getJSONObject("payload").getJSONArray("messages")
        for (i in 0 until firstMsgs.length()) {
            assertFalse(firstMsgs.getJSONObject(i).optString("role") == "system")
        }
        val second = requests[1].getJSONObject("payload")
        assertTrue(second.optBoolean("reusedPrefix"))
        val secondMsgs = second.getJSONArray("messages")
        for (i in 0 until secondMsgs.length()) {
            assertFalse(secondMsgs.getJSONObject(i).optString("content").contains("SYSTEM_PREFIX_BODY"))
        }
        assertFalse(joined.contains("<p>h</p>"))
    }

    @Test
    fun platformExampleAliasPassesAllowlist() {
        val seen = ArrayList<String>()
        val turns =
            org.json.JSONArray()
                .put(
                    JSONObject()
                        .put("content", "")
                        .put(
                            "tool_calls",
                            org.json.JSONArray().put(
                                JSONObject()
                                    .put("id", "c1")
                                    .put(
                                        "function",
                                        JSONObject()
                                            .put("name", "list_platform_example")
                                            .put("arguments", "{}"),
                                    ),
                            ),
                        )
                        .put("finish_reason", "stop"),
                )
                .put(
                    JSONObject()
                        .put("content", "ok")
                        .put("tool_calls", org.json.JSONArray())
                        .put("finish_reason", "stop"),
                )
        val result =
            StudioAgentLoop.run(
                input =
                    StudioLoopInput(
                        systemPrompt = "sys",
                        userPrompt = "q",
                        history = emptyList(),
                        files = mutableMapOf("index.html" to "<p></p>"),
                        entry = "index.html",
                        name = "t",
                        description = "",
                        tools = setOf("list_platform_examples", "finish"),
                        limits = StudioLoopLimits(8, 400_000, false, 3),
                        workspaceTag = "app",
                        requirePreview = false,
                        requireTests = "never",
                        skipEndCheck = true,
                    ),
                llm = ScriptedLlm(turns),
                tools =
                    StudioToolExecutor { name, _, _ ->
                        seen.add(name)
                        StudioToolResult("平台能力代码参考")
                    },
            )
        assertEquals("finished", result.endReason)
        assertEquals(listOf("list_platform_examples"), seen)
        assertTrue(result.toolCallsSeen.any { it.name == "list_platform_examples" })
        assertTrue(result.toolCallsSeen.none { it.name == "list_platform_example" })
    }

    @Test
    fun unknownToolFeedsBackAndContinues() {
        val seen = ArrayList<String>()
        val html = "<!doctype html><title>ok</title>"
        val turns =
            org.json.JSONArray()
                .put(
                    JSONObject()
                        .put("content", "")
                        .put(
                            "tool_calls",
                            org.json.JSONArray()
                                .put(
                                    JSONObject()
                                        .put("id", "bad")
                                        .put(
                                            "function",
                                            JSONObject()
                                                .put("name", "not_a_real_tool")
                                                .put("arguments", "{}"),
                                        ),
                                )
                                .put(
                                    JSONObject()
                                        .put("id", "off")
                                        .put(
                                            "function",
                                            JSONObject()
                                                .put("name", "delete_file")
                                                .put(
                                                    "arguments",
                                                    JSONObject().put("path", "index.html").toString(),
                                                ),
                                        ),
                                ),
                        )
                        .put("finish_reason", "stop"),
                )
                .put(
                    JSONObject()
                        .put("content", "改用正式工具继续")
                        .put("tool_calls", org.json.JSONArray())
                        .put("finish_reason", "stop"),
                )
        val events = ArrayList<String>()
        val result =
            StudioAgentLoop.run(
                input =
                    StudioLoopInput(
                        systemPrompt = "sys",
                        userPrompt = "q",
                        history = emptyList(),
                        files = mutableMapOf("index.html" to html),
                        entry = "index.html",
                        name = "t",
                        description = "",
                        tools = setOf("write_file", "finish"),
                        limits = StudioLoopLimits(8, 400_000, false, 3),
                        workspaceTag = "app",
                        requirePreview = false,
                        requireTests = "never",
                        skipEndCheck = true,
                    ),
                llm = ScriptedLlm(turns),
                tools =
                    StudioToolExecutor { name, _, _ ->
                        seen.add(name)
                        StudioToolResult("should-not-run")
                    },
                onEvent = { events.add("${it.type}:${it.toolName ?: it.text ?: ""}") },
            )
        assertEquals("finished", result.endReason)
        assertTrue(seen.isEmpty())
        assertEquals(html, result.files["index.html"])
        assertTrue(result.messages.any { it.role == "tool" && (it.content ?: "").contains("未知工具") })
        assertTrue(events.any { it.startsWith("tool_start:not_a_real_tool") })
        assertTrue(events.any { it.startsWith("tool_end:not_a_real_tool") })
        assertTrue(events.none { it == "error:未知工具：not_a_real_tool" })
    }

    @Test
    fun thinkingEventBeforeText() {
        val types = ArrayList<String>()
        val llm =
            ScriptedLlm(
                org.json.JSONArray(
                    """[{"content":"好","thinking":"先想一步","tool_calls":[],"finish_reason":"stop"}]""",
                ),
            )
        val result =
            StudioAgentLoop.run(
                input =
                    StudioLoopInput(
                        systemPrompt = "sys",
                        userPrompt = "q",
                        history = emptyList(),
                        files = mutableMapOf("index.html" to "<p></p>"),
                        entry = "index.html",
                        name = "t",
                        description = "",
                        tools = setOf("finish"),
                        limits = StudioLoopLimits(8, 400_000, true, 3),
                        workspaceTag = "app",
                        requirePreview = false,
                        requireTests = "never",
                    ),
                llm = llm,
                tools = StudioToolExecutor { _, _, _ -> StudioToolResult("") },
                onEvent = { types.add(it.type) },
            )
        assertEquals("finished", result.endReason)
        assertEquals(listOf("turn", "thinking", "text", "done"), types)
    }

    @Test
    fun jobsNullRunsPreviewInline() {
        val turns =
            org.json.JSONArray()
                .put(
                    JSONObject()
                        .put("content", "")
                        .put(
                            "tool_calls",
                            org.json.JSONArray().put(
                                JSONObject()
                                    .put("id", "p1")
                                    .put(
                                        "function",
                                        JSONObject().put("name", "check_preview").put("arguments", "{}"),
                                    ),
                            ),
                        )
                        .put("finish_reason", "stop"),
                )
                .put(
                    JSONObject()
                        .put("content", "done")
                        .put("tool_calls", org.json.JSONArray())
                        .put("finish_reason", "stop"),
                )
        val llm = ScriptedLlm(turns)
        val result =
            StudioAgentLoop.run(
                input =
                    StudioLoopInput(
                        systemPrompt = "sys",
                        userPrompt = "preview",
                        history = emptyList(),
                        files = mutableMapOf("index.html" to "<!doctype html><title>ok</title>"),
                        entry = "index.html",
                        name = "t",
                        description = "",
                        tools = setOf("check_preview"),
                        limits = StudioLoopLimits(8, 400_000, false, 3),
                        workspaceTag = "app",
                        requirePreview = false,
                        requireTests = "never",
                        skipEndCheck = true,
                    ),
                llm = llm,
                tools =
                    StudioToolExecutor { name, arguments, workspace ->
                        StudioAgentTools.executeDataTool(
                            name,
                            arguments,
                            workspace,
                            preview =
                                object : StudioPreviewRunner {
                                    override fun run(
                                        workspace: StudioWorkspace,
                                        entry: String,
                                        waitMs: Int,
                                    ): StudioPreviewResult =
                                        StudioPreviewResult(ok = true, errors = emptyList())
                                },
                        )
                    },
                jobs = null,
            )
        assertEquals("finished", result.endReason)
        val toolText =
            result.messages.filter { it.role == "tool" }.joinToString("\n") { it.content ?: "" }
        assertFalse(toolText.contains("已开始"))
        assertTrue(toolText.isNotBlank())
        assertFalse(
            result.messages.any { it.role == "user" && (it.content ?: "").contains("【任务") },
        )
    }

    @Test
    fun cutKeepsToolPairsTogether() {
        val messages = ArrayList<StudioLlmMessage>()
        messages.add(StudioLlmMessage("system", "sys"))
        messages.add(StudioLlmMessage("user", "old"))
        messages.add(
            StudioLlmMessage(
                "assistant",
                null,
                toolCalls = listOf(StudioToolCallJson("a", "read_file", """{"path":"old.js"}""")),
            ),
        )
        messages.add(StudioLlmMessage("tool", "x".repeat(200), toolCallId = "a"))
        messages.add(StudioLlmMessage("user", "now"))
        messages.add(
            StudioLlmMessage(
                "assistant",
                null,
                toolCalls = listOf(StudioToolCallJson("b", "read_file", """{"path":"new.js"}""")),
            ),
        )
        messages.add(StudioLlmMessage("tool", "y".repeat(200), toolCallId = "b"))
        messages.add(
            StudioLlmMessage(
                "assistant",
                null,
                toolCalls = listOf(StudioToolCallJson("c", "read_file", """{"path":"tail.js"}""")),
            ),
        )
        messages.add(StudioLlmMessage("tool", "z".repeat(200), toolCallId = "c"))
        val cut = StudioAgentCompact.findCutIndex(messages, keepRecentChars = 80)
        assertTrue(cut > 1)
        val tail = messages.subList(cut, messages.size)
        assertTrue(tail[0].role != "tool")
        for (i in tail.indices) {
            if (tail[i].role != "tool") continue
            assertTrue(i > 0)
            assertEquals("assistant", tail[i - 1].role)
            assertTrue(!tail[i - 1].toolCalls.isNullOrEmpty())
        }
    }

    @Test
    fun rebuildPutsCheckpointBeforeTail() {
        val messages = ArrayList<StudioLlmMessage>()
        messages.add(StudioLlmMessage("system", "sys"))
        messages.add(StudioLlmMessage("user", "做记账"))
        messages.add(
            StudioLlmMessage(
                "assistant",
                null,
                toolCalls = listOf(StudioToolCallJson("a", "read_file", """{"path":"a.js"}""")),
            ),
        )
        messages.add(StudioLlmMessage("tool", "z".repeat(4000), toolCallId = "a"))
        messages.add(StudioLlmMessage("user", "改成待办"))
        messages.add(
            StudioLlmMessage(
                "assistant",
                null,
                toolCalls = listOf(StudioToolCallJson("b", "read_file", """{"path":"b.js"}""")),
            ),
        )
        messages.add(StudioLlmMessage("tool", "z".repeat(4000), toolCallId = "b"))
        messages.add(
            StudioLlmMessage(
                "assistant",
                null,
                toolCalls = listOf(StudioToolCallJson("c", "read_file", """{"path":"c.js"}""")),
            ),
        )
        messages.add(StudioLlmMessage("tool", "z".repeat(4000), toolCallId = "c"))
        val ok =
            StudioAgentCompact.rebuildWithCheckpoint(
                messages,
                "改成待办",
                null,
                keepRecentChars = 500,
            )
        assertTrue(ok)
        assertEquals("system", messages[0].role)
        assertEquals("user", messages[1].role)
        assertTrue(StudioAgentCompact.isCheckpoint(messages[1].content))
        val ckpt = messages[1].content ?: ""
        assertTrue(ckpt.startsWith("【对话摘要】") || ckpt.startsWith("【压缩检查点】"))
        assertTrue(ckpt.contains("不是新的用户要求"))
        assertFalse(ckpt.contains("请接着当前工作区继续"))
        val currentAt = ckpt.indexOf("当前需求：")
        val earlierAt = ckpt.indexOf("更早要求")
        assertTrue(currentAt >= 0 && earlierAt > currentAt)
        assertTrue(ckpt.substring(currentAt, earlierAt).contains("改成待办"))
        assertTrue(messages.size > 2)
        assertEquals(1, StudioAgentCompact.countSummaries(messages))
    }

    @Test
    fun agesReadsBeforeDroppingTheFirstUser() {
        val messages = ArrayList<StudioLlmMessage>()
        messages.add(StudioLlmMessage("system", "sys"))
        messages.add(StudioLlmMessage("user", "最早的用户"))
        for (i in 1..6) {
            messages.add(
                StudioLlmMessage(
                    "assistant",
                    null,
                    toolCalls =
                        listOf(
                            StudioToolCallJson("r$i", "read_file", """{"path":"f$i.js"}"""),
                        ),
                ),
            )
            messages.add(
                StudioLlmMessage(
                    "tool",
                    "// 文件 f$i.js · 共 10 行 · 12000 字符\n" + "z".repeat(12_000),
                    toolCallId = "r$i",
                ),
            )
        }
        val state = StudioAgentCompact.CompactState()
        val outcome =
            StudioAgentCompact.applyBudget(
                messages,
                20_000,
                "最早的用户",
                null,
                state,
            )
        assertEquals(StudioAgentCompact.CompactOutcome.Ok, outcome)
        assertTrue(messages.any { it.role == "tool" && (it.content ?: "").startsWith("[已读 ") })
        assertTrue(
            "earliest user must remain in a raw message or the summary, not be dropped first",
            messages.any { (it.content ?: "").contains("最早的用户") },
        )
    }

    @Test
    fun irreducibleOverflowAfterRebuildsEndsEffortCap() {
        val messages = ArrayList<StudioLlmMessage>()
        messages.add(StudioLlmMessage("system", "S".repeat(30_000)))
        messages.add(StudioLlmMessage("user", "hi"))
        val state =
            StudioAgentCompact.CompactState(
                rebuilds = 1,
                blocked = true,
                blockedConversationChars = 100,
            )
        val outcome =
            StudioAgentCompact.applyBudget(messages, 8_000, "hi", null, state)
        assertEquals(StudioAgentCompact.CompactOutcome.EffortCap, outcome)
        val result =
            StudioAgentLoop.run(
                input =
                    StudioLoopInput(
                        systemPrompt = "S".repeat(30_000),
                        userPrompt = "hi",
                        history = emptyList(),
                        files = mutableMapOf("index.html" to "<p></p>"),
                        entry = "index.html",
                        name = "t",
                        description = "",
                        tools = setOf("finish"),
                        limits = StudioLoopLimits(1, 8_000, false, 3),
                        workspaceTag = "app",
                        requirePreview = false,
                        requireTests = "never",
                    ),
                llm =
                    ScriptedLlm(
                        org.json.JSONArray(
                            """[{"content":"ok","tool_calls":[],"finish_reason":"stop"}]""",
                        ),
                    ),
                tools = StudioToolExecutor { _, _, _ -> StudioToolResult("") },
            )
        assertEquals("finished", result.endReason)
    }

    @Test
    fun blockedFoldIsNoOpUntilConversationGrows() {
        val messages = ArrayList<StudioLlmMessage>()
        messages.add(StudioLlmMessage("system", "sys"))
        messages.add(StudioLlmMessage("user", "only"))
        val state = StudioAgentCompact.CompactState()
        val once = StudioAgentCompact.applyBudget(messages, 1, "only", null, state)
        assertEquals(StudioAgentCompact.CompactOutcome.Ok, once)
        assertTrue(state.blocked)
        val rebuilds = state.rebuilds
        val twice = StudioAgentCompact.applyBudget(messages, 1, "only", null, state)
        assertEquals(StudioAgentCompact.CompactOutcome.Ok, twice)
        assertEquals(rebuilds, state.rebuilds)
        assertTrue(state.blocked)
    }

    @Test
    fun foldsAtNinetyPercentBeforeHardOverflow() {
        val hard = 10_000
        val chunk = "z".repeat((hard * 0.31).toInt())
        val messages = fatThread(chunk)
        assertTrue(StudioAgentCompact.estimateChars(messages) < hard)
        val layers = StudioAgentCompact.measureContextLayers(messages)
        assertTrue(StudioAgentCompact.shouldFoldConversation(layers, hard))
        val state = StudioAgentCompact.CompactState()
        val outcome =
            StudioAgentCompact.applyBudget(messages, hard, "改成待办", null, state)
        assertEquals(StudioAgentCompact.CompactOutcome.Ok, outcome)
        assertEquals("sys", messages[0].content)
        assertTrue(StudioAgentCompact.isCheckpoint(messages[1].content))
        assertEquals(1, StudioAgentCompact.countSummaries(messages))
        assertTrue(messages.size > 2)
        assertTrue(StudioAgentCompact.estimateChars(messages) < hard * 0.85)
    }

    @Test
    fun secondFoldDoesNotStackSummaries() {
        val hard = 10_000
        val chunk = "z".repeat((hard * 0.31).toInt())
        val messages = fatThread(chunk)
        val state = StudioAgentCompact.CompactState()
        StudioAgentCompact.applyBudget(messages, hard, "改成待办", null, state)
        assertEquals(1, StudioAgentCompact.countSummaries(messages))
        messages.add(StudioLlmMessage("user", "再加深颜色"))
        messages.add(
            StudioLlmMessage(
                "assistant",
                null,
                toolCalls = listOf(StudioToolCallJson("d", "read_file", """{"path":"d.js"}""")),
            ),
        )
        messages.add(StudioLlmMessage("tool", "w".repeat(3_200), toolCallId = "d"))
        messages.add(
            StudioLlmMessage(
                "assistant",
                null,
                toolCalls = listOf(StudioToolCallJson("e", "read_file", """{"path":"e.js"}""")),
            ),
        )
        messages.add(StudioLlmMessage("tool", "w".repeat(3_200), toolCallId = "e"))
        StudioAgentCompact.applyBudget(messages, hard, "再加深颜色", null, state)
        assertEquals(1, StudioAgentCompact.countSummaries(messages))
    }

    private fun fatThread(chunk: String): ArrayList<StudioLlmMessage> {
        val messages = ArrayList<StudioLlmMessage>()
        messages.add(StudioLlmMessage("system", "sys"))
        messages.add(StudioLlmMessage("user", "做记账"))
        messages.add(
            StudioLlmMessage(
                "assistant",
                null,
                toolCalls = listOf(StudioToolCallJson("a", "read_file", """{"path":"a.js"}""")),
            ),
        )
        messages.add(StudioLlmMessage("tool", chunk, toolCallId = "a"))
        messages.add(StudioLlmMessage("user", "改成待办"))
        messages.add(
            StudioLlmMessage(
                "assistant",
                null,
                toolCalls = listOf(StudioToolCallJson("b", "read_file", """{"path":"b.js"}""")),
            ),
        )
        messages.add(StudioLlmMessage("tool", chunk, toolCallId = "b"))
        messages.add(
            StudioLlmMessage(
                "assistant",
                null,
                toolCalls = listOf(StudioToolCallJson("c", "read_file", """{"path":"c.js"}""")),
            ),
        )
        messages.add(StudioLlmMessage("tool", chunk, toolCallId = "c"))
        return messages
    }

    @Test
    fun truncatedWriteOnExistingFileDoesNotOverwrite() {
        val cut = """{"path":"main.js","contents":"/* === 音律方块 — 界面与玩法主控"""
        val turns =
            org.json.JSONArray()
                .put(
                    JSONObject()
                        .put("content", "")
                        .put(
                            "tool_calls",
                            org.json.JSONArray().put(writeCall("cut", cut)),
                        )
                        .put("finish_reason", "tool_calls"),
                )
                .put(
                    JSONObject()
                        .put("content", "先停下")
                        .put("tool_calls", org.json.JSONArray())
                        .put("finish_reason", "stop"),
                )
        val llm = ScriptedLlm(turns)
        val result =
            StudioAgentLoop.run(
                input =
                    StudioLoopInput(
                        systemPrompt = "sys",
                        userPrompt = "go",
                        history = emptyList(),
                        files = mutableMapOf("index.html" to "<p>ok</p>", "main.js" to "const old = 1;\n"),
                        entry = "index.html",
                        name = "未命名应用",
                        description = "",
                        tools = setOf("write_file", "finish"),
                        limits =
                            StudioLoopLimits(
                                80,
                                StudioAgentLoop.NATIVE_CONTEXT_CHAR_BUDGET,
                                false,
                                3,
                            ),
                        workspaceTag = "app",
                        requirePreview = false,
                        requireTests = "never",
                        skipEndCheck = true,
                    ),
                llm = llm,
                tools =
                    StudioToolExecutor { name, arguments, workspace ->
                        StudioAgentTools.executeDataTool(name, arguments, workspace)
                    },
            )
        assertEquals("const old = 1;\n", result.files["main.js"])
        assertTrue(result.messages.any { it.role == "tool" && it.content?.contains("原文已保留") == true })
        assertTrue(result.messages.none { it.content?.contains("missing_contents") == true })
    }

    @Test
    fun emptyWriteStreakStopsIncomplete() {
        val empty = JSONObject().put("path", "a.js").put("contents", "").toString()
        val turns =
            org.json.JSONArray()
                .put(
                    JSONObject()
                        .put("content", "")
                        .put(
                            "tool_calls",
                            org.json.JSONArray()
                                .put(writeCall("w1", empty))
                                .put(
                                    writeCall(
                                        "w2",
                                        JSONObject().put("path", "a.js").put("chars", 12).toString(),
                                    ),
                                )
                                .put(
                                    writeCall(
                                        "w3",
                                        JSONObject()
                                            .put("path", "a.js")
                                            .put("_compressed", true)
                                            .put("_note", "正文已从对话历史压缩，不是文件原文。")
                                            .toString(),
                                    ),
                                )
                                .put(writeCall("w4", JSONObject().put("path", "a.js").toString()))
                                .put(
                                    writeCall(
                                        "w5",
                                        JSONObject().put("path", "b.js").put("contents", "").toString(),
                                    ),
                                ),
                        )
                        .put("finish_reason", "stop"),
                )
                .put(
                    JSONObject()
                        .put("content", "should not run")
                        .put("tool_calls", org.json.JSONArray())
                        .put("finish_reason", "stop"),
                )
        val llm = ScriptedLlm(turns)
        val result =
            StudioAgentLoop.run(
                input =
                    StudioLoopInput(
                        systemPrompt = "sys",
                        userPrompt = "go",
                        history = emptyList(),
                        files = mutableMapOf("index.html" to "<p>ok</p>"),
                        entry = "index.html",
                        name = "未命名应用",
                        description = "",
                        tools = setOf("write_file", "finish"),
                        limits =
                            StudioLoopLimits(
                                80,
                                StudioAgentLoop.NATIVE_CONTEXT_CHAR_BUDGET,
                                false,
                                3,
                            ),
                        workspaceTag = "app",
                        requirePreview = false,
                        requireTests = "never",
                        skipEndCheck = true,
                    ),
                llm = llm,
                tools =
                    StudioToolExecutor { name, arguments, workspace ->
                        StudioAgentTools.executeDataTool(name, arguments, workspace)
                    },
            )
        assertEquals("incomplete", result.endReason)
        assertEquals(1, llm.index)
        assertTrue(result.assistantSummary.contains("连续 5 次"))
        assertFalse(result.assistantSummary.contains("连续 3 次"))
    }

    @Test
    fun emptyWriteStreakRemindsAtFourAndContinues() {
        val empty = JSONObject().put("path", "a.js").put("contents", "").toString()
        val turns =
            org.json.JSONArray()
                .put(
                    JSONObject()
                        .put("content", "")
                        .put(
                            "tool_calls",
                            org.json.JSONArray()
                                .put(writeCall("w1", empty))
                                .put(
                                    writeCall(
                                        "w2",
                                        JSONObject().put("path", "a.js").put("chars", 12).toString(),
                                    ),
                                )
                                .put(
                                    writeCall(
                                        "w3",
                                        JSONObject()
                                            .put("path", "a.js")
                                            .put("_compressed", true)
                                            .put("_note", "正文已从对话历史压缩，不是文件原文。")
                                            .toString(),
                                    ),
                                )
                                .put(writeCall("w4", JSONObject().put("path", "a.js").toString())),
                        )
                        .put("finish_reason", "stop"),
                )
                .put(
                    JSONObject()
                        .put("content", "ok")
                        .put("tool_calls", org.json.JSONArray())
                        .put("finish_reason", "stop"),
                )
        val llm = ScriptedLlm(turns)
        val result =
            StudioAgentLoop.run(
                input =
                    StudioLoopInput(
                        systemPrompt = "sys",
                        userPrompt = "go",
                        history = emptyList(),
                        files = mutableMapOf("index.html" to "<p>ok</p>"),
                        entry = "index.html",
                        name = "未命名应用",
                        description = "",
                        tools = setOf("write_file", "finish"),
                        limits =
                            StudioLoopLimits(
                                80,
                                StudioAgentLoop.NATIVE_CONTEXT_CHAR_BUDGET,
                                false,
                                3,
                            ),
                        workspaceTag = "app",
                        requirePreview = false,
                        requireTests = "never",
                        skipEndCheck = true,
                    ),
                llm = llm,
                tools =
                    StudioToolExecutor { name, arguments, workspace ->
                        StudioAgentTools.executeDataTool(name, arguments, workspace)
                    },
            )
        assertEquals("finished", result.endReason)
        assertEquals(2, llm.index)
        assertTrue(
            llm.lastMessages.any { row ->
                row.role == "user" &&
                    (row.content ?: "").contains("不要再用同一套缺参")
            },
        )
    }

    @Test
    fun thinkingOnPassesReasoningContentToNextRequest() {
        val body = JSONObject().put("path", "a.js").put("contents", "const a = 1\n").toString()
        val turns =
            org.json.JSONArray()
                .put(
                    JSONObject()
                        .put("content", "")
                        .put("thinking", "先改入口")
                        .put(
                            "tool_calls",
                            org.json.JSONArray().put(writeCall("w1", body)),
                        )
                        .put("finish_reason", "tool_calls"),
                )
                .put(
                    JSONObject()
                        .put("content", "ok")
                        .put("tool_calls", org.json.JSONArray())
                        .put("finish_reason", "stop"),
                )
        val llm = ScriptedLlm(turns)
        val result =
            StudioAgentLoop.run(
                input =
                    StudioLoopInput(
                        systemPrompt = "sys",
                        userPrompt = "go",
                        history = emptyList(),
                        files = mutableMapOf("index.html" to "<p>ok</p>"),
                        entry = "index.html",
                        name = "未命名应用",
                        description = "",
                        tools = setOf("write_file", "finish"),
                        limits =
                            StudioLoopLimits(
                                80,
                                StudioAgentLoop.NATIVE_CONTEXT_CHAR_BUDGET,
                                true,
                                3,
                            ),
                        workspaceTag = "app",
                        requirePreview = false,
                        requireTests = "never",
                        skipEndCheck = true,
                    ),
                llm = llm,
                tools =
                    StudioToolExecutor { name, arguments, workspace ->
                        StudioAgentTools.executeDataTool(name, arguments, workspace)
                    },
            )
        assertEquals("finished", result.endReason)
        val assistant = llm.lastMessages.first { it.role == "assistant" && it.toolCalls != null }
        assertEquals("先改入口", assistant.reasoningContent)
    }

    private fun scriptedToolTurn(vararg calls: Pair<String, Pair<String, String>>): JSONObject {
        val arr = org.json.JSONArray()
        for ((id, nameArgs) in calls) {
            arr.put(
                JSONObject()
                    .put("id", id)
                    .put("function", JSONObject().put("name", nameArgs.first).put("arguments", nameArgs.second)),
            )
        }
        return JSONObject().put("content", "").put("tool_calls", arr).put("finish_reason", "stop")
    }

    private fun runSamePreviewError(turns: org.json.JSONArray): Pair<StudioLoopResult, ScriptedLlm> {
        var previewN = 0
        fun previewFail(line: Int): StudioToolResult {
            val content =
                """
                预览检查失败（1 个问题，waitMs=${400 + line}）：

                1. [error] foo is not defined
                   位置：预览内联文档 约 $line:2（about:srcdoc；非源文件行号）
                   堆栈：
                ReferenceError: foo is not defined
                    at run (about:srcdoc:$line:2)

                请用 edit_file / write_file 修复后再 check_preview；勿对同一错误空转。禁止每次小改都 check。定位：请按堆栈函数名用 grep_file 查找，勿把 about:srcdoc 行号当成源文件行号。
                本轮 check_preview 第 $line 次（无次数上限）
                """.trimIndent()
            return StudioToolResult(content, isError = true)
        }
        val llm = ScriptedLlm(turns)
        val result =
            StudioAgentLoop.run(
                input =
                    StudioLoopInput(
                        systemPrompt = "sys",
                        userPrompt = "go",
                        history = emptyList(),
                        files = mutableMapOf("index.html" to "<p>ok</p>"),
                        entry = "index.html",
                        name = "未命名应用",
                        description = "",
                        tools = setOf("check_preview", "write_file", "finish"),
                        limits =
                            StudioLoopLimits(
                                null,
                                StudioAgentLoop.NATIVE_CONTEXT_CHAR_BUDGET,
                                false,
                                null,
                            ),
                        workspaceTag = "app",
                        requirePreview = false,
                        requireTests = "never",
                        skipEndCheck = true,
                    ),
                llm = llm,
                tools =
                    StudioToolExecutor { name, arguments, workspace ->
                        if (name == "check_preview") {
                            previewN += 1
                            previewFail(10 * previewN)
                        } else {
                            StudioAgentTools.executeDataTool(name, arguments, workspace)
                        }
                    },
            )
        return result to llm
    }

    @Test
    fun samePreviewErrorSevenTimesInARowStopsIncomplete() {
        val turns = org.json.JSONArray()
        for (i in 1..7) turns.put(scriptedToolTurn("p$i" to ("check_preview" to "{}")))
        turns.put(JSONObject().put("content", "should not run").put("tool_calls", org.json.JSONArray()).put("finish_reason", "stop"))
        val (result, llm) = runSamePreviewError(turns)
        assertEquals("incomplete", result.endReason)
        assertEquals(7, llm.index)
        assertTrue(result.assistantSummary.contains("同一处连续失败了 7 次"))
    }

    @Test
    fun samePreviewErrorWithWritesBetweenDoesNotStop() {
        val writeArgs =
            JSONObject().put("path", "main.js").put("contents", "const a = 1\n").toString()
        val calls = (1..7).flatMap { i -> listOf("p$i" to ("check_preview" to "{}"), "w$i" to ("write_file" to writeArgs)) }
        val turns = org.json.JSONArray()
        turns.put(scriptedToolTurn(*calls.toTypedArray()))
        turns.put(JSONObject().put("content", "stop here").put("tool_calls", org.json.JSONArray()).put("finish_reason", "stop"))
        val (result, llm) = runSamePreviewError(turns)
        assertEquals(2, llm.index)
        assertFalse(result.assistantSummary.contains("同一处连续失败"))
    }

    @Test
    fun loginExpiryStopsWithoutMoreTools() {
        val llm =
            object : StudioLlmClient {
                override fun chat(
                    messages: List<StudioLlmMessage>,
                    tools: Set<String>,
                    enableThinking: Boolean,
                    toolChoice: String,
                ): StudioLlmResponse {
                    throw IllegalStateException("登录已过期，请在设置里重新登录。")
                }
            }
        val events = ArrayList<String>()
        val result =
            StudioAgentLoop.run(
                input =
                    StudioLoopInput(
                        systemPrompt = "sys",
                        userPrompt = "go",
                        history = emptyList(),
                        files = mutableMapOf("index.html" to "<p>ok</p>"),
                        entry = "index.html",
                        name = "t",
                        description = "",
                        tools = setOf("write_file", "finish"),
                        limits =
                            StudioLoopLimits(
                                80,
                                StudioAgentLoop.NATIVE_CONTEXT_CHAR_BUDGET,
                                false,
                                3,
                            ),
                        workspaceTag = "app",
                        requirePreview = false,
                        requireTests = "never",
                        skipEndCheck = true,
                    ),
                llm = llm,
                tools =
                    StudioToolExecutor { name, arguments, workspace ->
                        StudioAgentTools.executeDataTool(name, arguments, workspace)
                    },
                onEvent = { events.add("${it.type}:${it.text ?: ""}") },
            )
        assertEquals("incomplete", result.endReason)
        assertTrue(events.any { it.contains("登录已过期") })
        assertFalse(events.any { it.contains("tool_start") })
    }

    @Test
    fun planAskEmitsLiveAsk() {
        val turns =
            org.json.JSONArray()
                .put(
                    JSONObject()
                        .put("content", "")
                        .put(
                            "tool_calls",
                            org.json.JSONArray()
                                .put(
                                    JSONObject()
                                        .put("id", "ask1")
                                        .put(
                                            "function",
                                            JSONObject()
                                                .put("name", "ask_user")
                                                .put(
                                                    "arguments",
                                                    """{"purpose":"plan","question":"先做哪块？","options":["列表","设置"]}""",
                                                ),
                                        ),
                                ),
                        )
                        .put("finish_reason", "stop"),
                )
                .put(
                    JSONObject()
                        .put("content", "")
                        .put(
                            "tool_calls",
                            org.json.JSONArray()
                                .put(
                                    JSONObject()
                                        .put("id", "fin")
                                        .put(
                                            "function",
                                            JSONObject()
                                                .put("name", "finish")
                                                .put("arguments", """{"summary":"先按列表做"}"""),
                                        ),
                                ),
                        )
                        .put("finish_reason", "stop"),
                )
        val events = ArrayList<StudioAgentLoop.JSONObjectEvent>()
        val result =
            StudioAgentLoop.run(
                input =
                    StudioLoopInput(
                        systemPrompt = "sys",
                        userPrompt = "make",
                        history = emptyList(),
                        files = mutableMapOf("index.html" to "<!doctype html><title>ok</title>"),
                        entry = "index.html",
                        name = "t",
                        description = "",
                        tools = setOf("ask_user", "finish"),
                        limits = StudioLoopLimits(4, 4000, false, 3),
                        workspaceTag = "app",
                        requirePreview = false,
                        requireTests = "never",
                        skipEndCheck = true,
                    ),
                llm = ScriptedLlm(turns),
                tools =
                    StudioToolExecutor { name, arguments, workspace ->
                        StudioAgentTools.executeDataTool(name, arguments, workspace)
                    },
                onEvent = { events.add(it) },
            )
        assertEquals("finished", result.endReason)
        assertTrue(events.any { it.type == "live_ask" && it.question == "先做哪块？" })
        assertTrue(events.none { it.type == "needs_input" })
    }

    @Test
    fun questionOnlyAskEmitsNeedsInput() {
        val turns =
            org.json.JSONArray()
                .put(
                    JSONObject()
                        .put("content", "")
                        .put(
                            "tool_calls",
                            org.json.JSONArray()
                                .put(
                                    JSONObject()
                                        .put("id", "ask1")
                                        .put(
                                            "function",
                                            JSONObject()
                                                .put("name", "ask_user")
                                                .put(
                                                    "arguments",
                                                    """{"question":"要不要现在改到应用里？"}""",
                                                ),
                                        ),
                                ),
                        )
                        .put("finish_reason", "stop"),
                )
        val events = ArrayList<StudioAgentLoop.JSONObjectEvent>()
        val result =
            StudioAgentLoop.run(
                input =
                    StudioLoopInput(
                        systemPrompt = "sys",
                        userPrompt = "maybe change",
                        history = emptyList(),
                        files = mutableMapOf("index.html" to "<!doctype html><title>ok</title>"),
                        entry = "index.html",
                        name = "t",
                        description = "",
                        tools = setOf("ask_user", "finish"),
                        limits = StudioLoopLimits(4, 4000, false, 3),
                        workspaceTag = "app",
                        requirePreview = false,
                        requireTests = "never",
                        skipEndCheck = true,
                    ),
                llm = ScriptedLlm(turns),
                tools =
                    StudioToolExecutor { name, arguments, workspace ->
                        StudioAgentTools.executeDataTool(name, arguments, workspace)
                    },
                onEvent = { events.add(it) },
            )
        assertEquals("awaiting_user", result.endReason)
        assertEquals("要不要现在改到应用里？", result.awaitingQuestion)
        assertTrue(events.any { it.type == "needs_input" && it.question == "要不要现在改到应用里？" })
        assertTrue(events.none { it.type == "live_ask" })
    }

    private fun writeCall(id: String, arguments: String): JSONObject =
        JSONObject()
            .put("id", id)
            .put(
                "function",
                JSONObject().put("name", "write_file").put("arguments", arguments),
            )

    @Test
    fun updateCreatePlanToolEndEmitsCreatePlan() {
        val planArgs =
            """{"groups":[{"id":"g1","kind":"region","title":"主界面","items":[{"label":"记一笔"},{"label":"看合计"}]}],"name":"每日花销"}"""
        val turns =
            org.json.JSONArray()
                .put(
                    JSONObject()
                        .put("content", "")
                        .put(
                            "tool_calls",
                            org.json.JSONArray()
                                .put(
                                    JSONObject()
                                        .put("id", "plan1")
                                        .put(
                                            "function",
                                            JSONObject()
                                                .put("name", "update_create_plan")
                                                .put("arguments", planArgs),
                                        ),
                                ),
                        )
                        .put("finish_reason", "stop"),
                )
                .put(
                    JSONObject()
                        .put("content", "done")
                        .put("tool_calls", org.json.JSONArray())
                        .put("finish_reason", "stop"),
                )
        val events = ArrayList<StudioAgentLoop.JSONObjectEvent>()
        StudioAgentLoop.run(
            input =
                StudioLoopInput(
                    systemPrompt = "sys",
                    userPrompt = "记花销",
                    history = emptyList(),
                    files = mutableMapOf(),
                    entry = "index.html",
                    name = "",
                    description = "",
                    tools = setOf("update_create_plan", "finish"),
                    limits = StudioLoopLimits(4, 4000, false, 3),
                    workspaceTag = "app",
                    requirePreview = false,
                    requireTests = "never",
                    skipEndCheck = true,
                ),
            llm = ScriptedLlm(turns),
            tools =
                StudioToolExecutor { name, arguments, workspace ->
                    StudioAgentTools.executeDataTool(name, arguments, workspace)
                },
            onEvent = { events.add(it) },
        )
        val end =
            events.lastOrNull { it.type == "tool_end" && it.toolName == "update_create_plan" }
        assertNotNull(end)
        assertFalse(end!!.createPlan.isNullOrBlank())
        val plan = JSONObject(end.createPlan!!)
        assertEquals("每日花销", plan.getString("name"))
        assertTrue(plan.getInt("revision") >= 1)
        assertTrue(plan.has("updatedAt"))
        assertTrue(plan.optJSONArray("groups")?.length() ?: plan.optJSONArray("items")?.length() ?: 0 > 0)
    }

    @Test
    fun readFileOnUnconfirmedPlanContinuesToUpdate() {
        val starter =
            """<main id="app" ${StudioEmptyStarter.ATTR}="1"><h1>倒计时拼图</h1><p>hint</p></main>"""
        val existingPlan =
            JSONObject()
                .put("name", "倒计时拼图")
                .put(
                    "items",
                    org.json.JSONArray()
                        .put(
                            JSONObject()
                                .put("id", "i1")
                                .put("label", "显示倒计时")
                                .put("status", "todo"),
                        )
                        .put(
                            JSONObject()
                                .put("id", "i9")
                                .put("label", "全部走完显示完成页")
                                .put("status", "todo"),
                        ),
                )
        val planArgs =
            """{"name":"倒计时拼图","plan":["显示倒计时","全部走完显示完成页，并加一句鼓励"]}"""
        val turns =
            org.json.JSONArray()
                .put(
                    JSONObject()
                        .put("content", "")
                        .put(
                            "tool_calls",
                            org.json.JSONArray()
                                .put(
                                    JSONObject()
                                        .put("id", "r1")
                                        .put(
                                            "function",
                                            JSONObject()
                                                .put("name", "read_file")
                                                .put("arguments", """{"path":"plans/1.md"}"""),
                                        ),
                                ),
                        )
                        .put("finish_reason", "tool_calls"),
                )
                .put(
                    JSONObject()
                        .put("content", "")
                        .put(
                            "tool_calls",
                            org.json.JSONArray()
                                .put(
                                    JSONObject()
                                        .put("id", "p1")
                                        .put(
                                            "function",
                                            JSONObject()
                                                .put("name", "update_create_plan")
                                                .put("arguments", planArgs),
                                        ),
                                ),
                        )
                        .put("finish_reason", "stop"),
                )
                .put(
                    JSONObject()
                        .put("content", "should not run")
                        .put("tool_calls", org.json.JSONArray())
                        .put("finish_reason", "stop"),
                )
        val llm = ScriptedLlm(turns)
        val result =
            StudioAgentLoop.run(
                input =
                    StudioLoopInput(
                        systemPrompt = "sys",
                        userPrompt = "加一些鼓励的话",
                        history = emptyList(),
                        files =
                            mutableMapOf(
                                "index.html" to starter,
                                "plans/1.md" to "- [ ] 全部走完显示完成页 <!-- id:i9 -->\n",
                            ),
                        entry = "index.html",
                        name = "倒计时拼图",
                        description = "",
                        tools = setOf("read_file", "update_create_plan", "finish"),
                        limits = StudioLoopLimits(4, 4000, false, 3),
                        workspaceTag = "app",
                        requirePreview = false,
                        requireTests = "never",
                        skipEndCheck = true,
                        createPlanJson = existingPlan.toString(),
                    ),
                llm = llm,
                tools =
                    StudioToolExecutor { name, arguments, workspace ->
                        StudioAgentTools.executeDataTool(name, arguments, workspace)
                    },
            )
        assertEquals("finished", result.endReason)
        assertEquals(2, llm.index)
        assertTrue(result.files["plans/1.md"].orEmpty().contains("鼓励"))
    }

    @Test
    fun writeFileToolEndOmitsCreatePlan() {
        val writeArgs =
            JSONObject()
                .put("path", "index.html")
                .put("contents", "<p>hi</p>")
                .toString()
        val turns =
            org.json.JSONArray()
                .put(
                    JSONObject()
                        .put("content", "")
                        .put(
                            "tool_calls",
                            org.json.JSONArray().put(
                                JSONObject()
                                    .put("id", "w1")
                                    .put(
                                        "function",
                                        JSONObject()
                                            .put("name", "write_file")
                                            .put("arguments", writeArgs),
                                    ),
                            ),
                        )
                        .put("finish_reason", "stop"),
                )
                .put(
                    JSONObject()
                        .put("content", "done")
                        .put("tool_calls", org.json.JSONArray())
                        .put("finish_reason", "stop"),
                )
        val events = ArrayList<StudioAgentLoop.JSONObjectEvent>()
        StudioAgentLoop.run(
            input =
                StudioLoopInput(
                    systemPrompt = "sys",
                    userPrompt = "write",
                    history = emptyList(),
                    files = mutableMapOf(),
                    entry = "index.html",
                    name = "t",
                    description = "",
                    tools = setOf("write_file", "finish"),
                    limits = StudioLoopLimits(4, 4000, false, 3),
                    workspaceTag = "app",
                    requirePreview = false,
                    requireTests = "never",
                    skipEndCheck = true,
                ),
            llm = ScriptedLlm(turns),
            tools =
                StudioToolExecutor { name, arguments, workspace ->
                    StudioAgentTools.executeDataTool(name, arguments, workspace)
                },
            onEvent = { events.add(it) },
        )
        val end = events.lastOrNull { it.type == "tool_end" && it.toolName == "write_file" }
        assertNotNull(end)
        assertNull(end!!.createPlan)
    }

    @Test
    fun diskStarterFinishDoesNotDemandTestsWhenHotMapIsEmpty() {
        val starter =
            """<main id="app" data-pocket-empty-starter="1"><h1>新应用</h1><p>hint</p></main>"""
        val disk =
            MemoryFileBackend(
                mutableMapOf(
                    "index.html" to starter,
                    "main.js" to "console.log('Sepzok app ready', el);",
                ),
            )
        val plan =
            JSONObject()
                .put("goal", "记花销")
                .put("executeRequestedAt", 9)
                .put("revision", 2)
                .put("updatedAt", 2)
                .put(
                    "items",
                    org.json.JSONArray()
                        .put(JSONObject().put("id", "a").put("label", "记一笔").put("status", "todo"))
                        .put(JSONObject().put("id", "b").put("label", "看合计").put("status", "todo")),
                )
                .toString()
        val page = "<main id=\"app\"><h1>记花销</h1><p id=\"sum\">合计 0</p></main>"
        val turns =
            org.json.JSONArray()
                .put(
                    JSONObject()
                        .put("content", "")
                        .put(
                            "tool_calls",
                            org.json.JSONArray()
                                .put(
                                    JSONObject()
                                        .put("id", "w")
                                        .put(
                                            "function",
                                            JSONObject()
                                                .put("name", "write_file")
                                                .put(
                                                    "arguments",
                                                    JSONObject()
                                                        .put("path", "index.html")
                                                        .put("contents", page)
                                                        .toString(),
                                                ),
                                        ),
                                )
                                .put(
                                    JSONObject()
                                        .put("id", "f")
                                        .put(
                                            "function",
                                            JSONObject()
                                                .put("name", "finish")
                                                .put("arguments", "{}"),
                                        ),
                                ),
                        )
                        .put("finish_reason", "stop"),
                )
                .put(
                    JSONObject()
                        .put("content", "done")
                        .put("tool_calls", org.json.JSONArray())
                        .put("finish_reason", "stop"),
                )
        val result =
            StudioAgentLoop.run(
                input =
                    StudioLoopInput(
                        systemPrompt = "sys",
                        userPrompt = "按这份计划开始做。",
                        history = emptyList(),
                        files = mutableMapOf(),
                        entry = "index.html",
                        name = "记花销",
                        description = "",
                        tools = setOf("write_file", "finish"),
                        limits = StudioLoopLimits(4, 400_000, false, 3),
                        workspaceTag = "app",
                        requirePreview = false,
                        requireTests = "after_usable",
                        skipEndCheck = true,
                        createPlanJson = plan,
                        fileBackend = disk,
                        packId = "official.app",
                    ),
                llm = ScriptedLlm(turns),
                tools =
                    StudioToolExecutor { name, arguments, workspace ->
                        StudioAgentTools.dispatch(name, arguments, workspace)
                    },
            )
        val blob = result.messages.joinToString("\n") { it.content.orEmpty() }
        assertFalse(blob, blob.contains("已是可用应用"))
        assertEquals(blob, "finished", result.endReason)
        assertTrue(disk.read("index.html")!!.contains("记花销"))
    }

    private class ScriptedLlm(
        private val turns: org.json.JSONArray,
    ) : StudioLlmClient {
        var index = 0
        var lastMessages: List<StudioLlmMessage> = emptyList()

        override fun chat(
            messages: List<StudioLlmMessage>,
            tools: Set<String>,
            enableThinking: Boolean,
            toolChoice: String,
        ): StudioLlmResponse {
            lastMessages = messages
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

    @Test
    fun nativeLoopPutsUserAttachmentsOnFirstUserMessage() {
        val shot = "data:image/jpeg;base64,ANNOTATED_MARKS"
        val llm =
            ScriptedLlm(
                org.json.JSONArray(
                    """[{"content":"ok","tool_calls":[],"finish_reason":"stop"}]""",
                ),
            )
        StudioAgentLoop.run(
            input =
                StudioLoopInput(
                    systemPrompt = "sys",
                    userPrompt = "请按这张标注过的截图修改应用。\n\n图上写的字：\n- 把按钮加大",
                    history = emptyList(),
                    files = mutableMapOf("index.html" to "<p></p>"),
                    entry = "index.html",
                    name = "t",
                    description = "",
                    tools = setOf("finish"),
                    limits = StudioLoopLimits(4, 400_000, false, 3),
                    workspaceTag = "app",
                    requirePreview = false,
                    requireTests = "never",
                    skipEndCheck = true,
                    userImages = listOf(shot),
                ),
            llm = llm,
            tools = StudioToolExecutor { _, _, _ -> StudioToolResult("") },
        )
        val user = llm.lastMessages.first { it.role == "user" && it.images.isNotEmpty() }
        assertEquals(listOf(shot), user.images)
        assertTrue(user.content!!.contains("把按钮加大"))
        val encoded = StudioAgentLlm.encodeMessages(llm.lastMessages, false, true)
        var found = false
        for (i in 0 until encoded.length()) {
            val row = encoded.getJSONObject(i)
            if (row.getString("role") != "user") continue
            val parts = row.optJSONArray("content") ?: continue
            for (j in 0 until parts.length()) {
                val part = parts.getJSONObject(j)
                if (part.optString("type") != "image_url") continue
                assertEquals(shot, part.getJSONObject("image_url").getString("url"))
                found = true
            }
        }
        assertTrue(found)
        assertTrue(encoded.toString().contains("把按钮加大"))
    }

}
