package app.sepzok.runtime.studio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class StudioHeapSampleTest {
    private val fixtureBody =
        "<!doctype html><!-- HEAPCOPY_A_TEXT_" + "α".repeat(80) + " -->"
    private val fixtureDataUrl = "data:image/png;base64," + "HEAPCOPY_A_BIN_".repeat(20)
    private val writeArgs =
        """{"path":"index.html","contents":"$fixtureBody"}"""
    private val editArgs =
        """{"path":"index.html","old_string":"$fixtureBody","new_string":"ok"}"""

    @Test
    fun writeFileSampleCountsSlimAndOmitsBodies() {
        val call = StudioToolCallJson("c1", "write_file", writeArgs)
        val raw = StudioHeapSample.fileArgChars(listOf(call))
        val slim = StudioHeapSample.slimArgChars(listOf(call))
        assertEquals(writeArgs.length, raw)
        assertTrue(raw >= fixtureBody.length)
        assertTrue(slim < raw)
        assertTrue(slim < 200)
        val sample =
            StudioHeapSample.toJson(
                StudioHeapSample.Fields(
                    gate = "after_tool",
                    histFileArgChars = raw,
                    histSlimArgChars = slim,
                    hotFileChars = fixtureBody.length,
                    javaUsedMB = 40,
                    javaMaxMB = 256,
                    encodeUtf8Bytes = 1200,
                    previewLive = 0,
                    runId = "run-1",
                    appId = "app-1",
                ),
            ).toString()
        assertTrue(sample.contains("\"histFileArgChars\":$raw"))
        assertTrue(sample.contains("\"histSlimArgChars\":$slim"))
        assertFalse(StudioHeapSample.containsForbiddenBody(sample, listOf(fixtureBody, fixtureDataUrl)))
        assertFalse(sample.contains("old_string"))
        assertFalse(sample.contains("contents"))
        assertFalse(sample.contains("data:image"))
    }

    @Test
    fun editFileSampleOmitsOldString() {
        val call = StudioToolCallJson("c2", "edit_file", editArgs)
        val sample =
            StudioHeapSample.toJson(
                StudioHeapSample.Fields(
                    gate = "after_tool",
                    histFileArgChars = StudioHeapSample.fileArgChars(listOf(call)),
                    histSlimArgChars = StudioHeapSample.slimArgChars(listOf(call)),
                ),
            ).toString()
        assertFalse(sample.contains(fixtureBody))
        assertFalse(sample.contains("old_string"))
    }

    @Test
    fun jsonlOnlyWhenVerboseDebugGates() {
        StudioHeapSample.setVerbose(false)
        assertFalse(StudioHeapSample.shouldWriteJsonl("before_llm"))
        assertFalse(StudioHeapSample.shouldWriteJsonl("after_encode"))
        assertFalse(StudioHeapSample.shouldWriteJsonl("after_tool"))
        assertFalse(StudioHeapSample.shouldWriteJsonl("compact"))
        assertTrue(StudioHeapSample.isTechnicianGate("compact"))
        assertTrue(StudioHeapSample.isTechnicianGate("trim"))
        StudioHeapSample.setVerbose(true)
        try {
            assertTrue(StudioHeapSample.shouldWriteJsonl("before_llm"))
            assertTrue(StudioHeapSample.shouldWriteJsonl("after_encode"))
            assertTrue(StudioHeapSample.shouldWriteJsonl("after_tool"))
            assertFalse(StudioHeapSample.shouldWriteJsonl("compact"))
        } finally {
            StudioHeapSample.setVerbose(false)
        }
    }

    @Test
    fun appendJsonlCapsAndKeepsCounts() {
        val file = File.createTempFile("studio-heap-samples", ".jsonl")
        file.deleteOnExit()
        file.writeText("")
        val line =
            StudioHeapSample.toJson(
                StudioHeapSample.Fields(gate = "before_llm", histChars = 12),
            ).toString()
        StudioHeapSample.appendJsonl(file, line, maxLines = 2)
        StudioHeapSample.appendJsonl(file, line, maxLines = 2)
        StudioHeapSample.appendJsonl(file, line, maxLines = 2)
        val rows = file.readLines().filter { it.isNotBlank() }
        assertEquals(2, rows.size)
        assertFalse(StudioHeapSample.containsForbiddenBody(file.readText(), listOf(fixtureBody)))
    }

    @Test
    fun loopAfterToolUsesRawWriteArgs() {
        val samples = ArrayList<Triple<String, Int, String>>()
        val body = fixtureBody
        val args = """{"path":"index.html","contents":"$body"}"""
        StudioAgentLoop.run(
            input =
                StudioLoopInput(
                    systemPrompt = "sys",
                    userPrompt = "write",
                    history = emptyList(),
                    files = mutableMapOf("index.html" to "<p></p>"),
                    entry = "index.html",
                    name = "t",
                    description = "",
                    tools = setOf("write_file", "finish"),
                    limits = StudioLoopLimits(4, 400_000, false, 3),
                    workspaceTag = "app",
                    requirePreview = false,
                    requireTests = "never",
                ),
            llm =
                object : StudioLlmClient {
                    var turn = 0

                    override fun chat(
                        messages: List<StudioLlmMessage>,
                        tools: Set<String>,
                        enableThinking: Boolean,
                        toolChoice: String,
                    ): StudioLlmResponse {
                        turn += 1
                        if (turn == 1) {
                            return StudioLlmResponse(
                                "",
                                listOf(StudioToolCallJson("w1", "write_file", args)),
                                "tool_calls",
                            )
                        }
                        return StudioLlmResponse("done", emptyList(), "stop")
                    }
                },
            tools =
                StudioToolExecutor { name, arguments, workspace ->
                    StudioAgentTools.executeDataTool(name, arguments, workspace)
                },
            onHeapSample = { gate, messages, rawFileCalls ->
                val raw =
                    if (rawFileCalls != null) {
                        StudioHeapSample.fileArgChars(rawFileCalls)
                    } else {
                        StudioHeapSample.histFileArgChars(messages)
                    }
                val slim =
                    if (rawFileCalls != null) {
                        StudioHeapSample.slimArgChars(rawFileCalls)
                    } else {
                        StudioHeapSample.histSlimArgChars(messages)
                    }
                val json =
                    StudioHeapSample.toJson(
                        StudioHeapSample.Fields(
                            gate = gate,
                            histFileArgChars = raw,
                            histSlimArgChars = slim,
                            histChars = StudioHeapSample.histChars(messages),
                        ),
                    ).toString()
                samples.add(Triple(gate, raw, json))
            },
        )
        val afterTool = samples.filter { it.first == "after_tool" }
        assertTrue(afterTool.isNotEmpty())
        val writeSample = afterTool.first()
        assertEquals(args.length, writeSample.second)
        assertTrue(writeSample.second >= body.length)
        val slim =
            StudioHeapSample.slimArgChars(
                listOf(StudioToolCallJson("w1", "write_file", args)),
            )
        assertTrue(slim < 200)
        assertFalse(
            StudioHeapSample.containsForbiddenBody(
                writeSample.third,
                listOf(body, fixtureDataUrl),
            ),
        )
        assertTrue(samples.any { it.first == "before_llm" })
        assertTrue(samples.any { it.first == "run_start" })
    }
}
