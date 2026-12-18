package app.sepzok.runtime.studio

import okio.Buffer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioSseParserTest {
    @Test
    fun streamAssemblesContentDeltas() {
        val source =
            Buffer().writeUtf8(
                """
                data: {"choices":[{"delta":{"content":"纪"}}]}
                data: {"choices":[{"delta":{"content":"念"}}]}
                data: {"choices":[{"delta":{"content":"日"},"finish_reason":"stop"}]}
                data: [DONE]

                """.trimIndent(),
            )
        val response = StudioSseParser.parse(source)
        assertEquals("纪念日", response.content)
        assertEquals("stop", response.finishReason)
        assertTrue(response.toolCalls.isEmpty())
    }

    @Test
    fun streamAssemblesChunkedWriteFileArguments() {
        val source =
            Buffer().writeUtf8(
                """
                data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"c1","function":{"name":"write_file","arguments":"{\"path\":"}}]}}]}
                data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"\"index.html\",\"content\":\"<p>hi</p>\"}"}}]}}]}
                data: {"choices":[{"finish_reason":"tool_calls"}]}
                data: [DONE]

                """.trimIndent(),
            )
        val response = StudioSseParser.parse(source)
        assertEquals(1, response.toolCalls.size)
        assertEquals("write_file", response.toolCalls[0].name)
        assertEquals(
            """{"path":"index.html","content":"<p>hi</p>"}""",
            response.toolCalls[0].arguments,
        )
    }

    @Test
    fun parseDoesNotNeedConcatenatedBodyString() {
        val first = Buffer().writeUtf8("""data: {"choices":[{"delta":{"content":"A"}}]}""" + "\n")
        val second = Buffer().writeUtf8("""data: {"choices":[{"delta":{"content":"B"}}]}""" + "\n")
        val parser = StudioSseParser()
        assertTrue(parser.ingestLine(first.readUtf8Line()!!))
        assertTrue(parser.ingestLine(second.readUtf8Line()!!))
        assertEquals("AB", parser.finish().content)
    }

    @Test
    fun cappedLineAllowsUtf8UpToCharBudget() {
        val source = Buffer().writeUtf8("纪念日日\n")
        assertEquals("纪念日日", StudioSseParser.readCappedLine(source, 4))
    }

    @Test
    fun cappedLineRejectsUtf8OverCharBudget() {
        val source = Buffer().writeUtf8("纪念日日日\n")
        try {
            StudioSseParser.readCappedLine(source, 4)
            throw AssertionError("expected oversize UTF-8 line to throw")
        } catch (e: IllegalStateException) {
            assertTrue(e.message!!.contains("单行太大"))
        }
    }

    @Test
    fun oversizeLineThrowsBeforeJsonObject() {
        val source = Buffer().writeUtf8("0123456789ABCDEF\n")
        try {
            StudioSseParser.readCappedLine(source, 8)
            throw AssertionError("expected oversize line to throw")
        } catch (e: IllegalStateException) {
            assertTrue(e.message!!.contains("单行太大"))
        }
    }

    @Test
    fun oversizeDataPayloadThrowsWithoutKeepingLine() {
        val parser = StudioSseParser(maxDataLineChars = 24)
        try {
            parser.ingestLine("""data: {"choices":[{"delta":{"content":"0123456789"}}]}""")
            throw AssertionError("expected oversize data payload to throw")
        } catch (e: IllegalStateException) {
            assertTrue(e.message!!.contains("单行太大"))
        }
    }

    @Test
    fun toolArgumentCapStopsAccumulation() {
        val parser = StudioSseParser(maxToolArgsChars = 16)
        parser.ingestLine(
            """data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"c","function":{"name":"write_file","arguments":"{\"p\":\"ab\"}"}}]}}]}""",
        )
        try {
            parser.ingestLine(
                """data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"xxxxxxxxxxxxxxxx"}}]}}]}""",
            )
            throw AssertionError("expected tool arg cap to throw")
        } catch (e: IllegalStateException) {
            assertTrue(e.message!!.contains("工具参数太大"))
        }
    }

    @Test
    fun liveUpdatesAreThrottledThenForcedOnFinish() {
        var now = 0L
        val lives = ArrayList<String>()
        val parser =
            StudioSseParser(
                onLive = { kind, text -> if (kind == "text") lives.add(text) },
                nowMs = { now },
                liveMinIntervalMs = 80,
            )
        parser.ingestLine("""data: {"choices":[{"delta":{"content":"一"}}]}""")
        parser.ingestLine("""data: {"choices":[{"delta":{"content":"二"}}]}""")
        parser.ingestLine("""data: {"choices":[{"delta":{"content":"三"}}]}""")
        assertEquals(listOf("一"), lives)
        now = 80
        val done = parser.finish()
        assertEquals("一二三", done.content)
        assertEquals(listOf("一", "一二三"), lives)
    }

    @Test
    fun jsonNullContentDuringThinkingIsNotTheWordNull() {
        val source =
            Buffer().writeUtf8(
                """
                data: {"choices":[{"delta":{"content":null,"reasoning_content":"先"}}]}
                data: {"choices":[{"delta":{"content":null,"reasoning_content":"想"}}]}
                data: {"choices":[{"delta":{"content":"好","reasoning_content":null},"finish_reason":"stop"}]}
                data: [DONE]

                """.trimIndent(),
            )
        val lives = ArrayList<Pair<String, String>>()
        val response =
            StudioSseParser.parse(source, onLive = { kind, text ->
                lives.add(kind to text)
            })
        assertEquals("好", response.content)
        assertEquals("先想", response.thinking)
        assertFalse(response.content.contains("null"))
        assertTrue(lives.any { it.first == "thinking" && it.second == "先想" })
        assertTrue(lives.any { it.first == "text" && it.second == "好" })
        assertFalse(lives.any { it.second.contains("null") })
    }

    @Test
    fun jsonBodyNullContentIsEmptyNotTheWordNull() {
        val response =
            StudioSseParser.parseChatResponse(
                org.json.JSONObject(
                    """{"choices":[{"message":{"content":null,"reasoning_content":"想过了"},"finish_reason":"stop"}]}""",
                ),
            )
        assertEquals("", response.content)
        assertEquals("想过了", response.thinking)
    }

    @Test
    fun streamAssemblesReasoningContent() {
        val source =
            Buffer().writeUtf8(
                """
                data: {"choices":[{"delta":{"reasoning_content":"先"}}]}
                data: {"choices":[{"delta":{"reasoning_content":"想"},"finish_reason":"stop"}]}
                data: [DONE]

                """.trimIndent(),
            )
        val lives = ArrayList<String>()
        val response =
            StudioSseParser.parse(source, onLive = { kind, text ->
                if (kind == "thinking") lives.add(text)
            })
        assertEquals("先想", response.thinking)
        assertTrue(lives.contains("先想"))
    }

    @Test
    fun streamAssemblesReasoningAndThinkingKeys() {
        val reasoning =
            Buffer().writeUtf8(
                """
                data: {"choices":[{"delta":{"reasoning":"reasoning-key"}}]}
                data: [DONE]

                """.trimIndent(),
            )
        assertEquals("reasoning-key", StudioSseParser.parse(reasoning).thinking)
        val thinking =
            Buffer().writeUtf8(
                """
                data: {"choices":[{"delta":{"thinking":"thinking-key"}}]}
                data: [DONE]

                """.trimIndent(),
            )
        assertEquals("thinking-key", StudioSseParser.parse(thinking).thinking)
    }

    @Test
    fun thinkingBeforeToolCallsIsKept() {
        val source =
            Buffer().writeUtf8(
                """
                data: {"choices":[{"delta":{"reasoning_content":"要想","tool_calls":[{"index":0,"id":"c1","function":{"name":"write_file","arguments":"{}"}}]}}]}
                data: [DONE]

                """.trimIndent(),
            )
        val response = StudioSseParser.parse(source)
        assertEquals("要想", response.thinking)
        assertEquals("write_file", response.toolCalls[0].name)
    }

    @Test
    fun jsonBodyReadsThinkingAliases() {
        val response =
            StudioSseParser.parseChatResponse(
                org.json.JSONObject(
                    """{"choices":[{"message":{"content":"好","reasoning":"想过了"},"finish_reason":"stop"}]}""",
                ),
            )
        assertEquals("好", response.content)
        assertEquals("想过了", response.thinking)
    }

    @Test
    fun jsonBodyKeepsObjectToolArguments() {
        val response =
            StudioSseParser.parseChatResponse(
                org.json.JSONObject(
                    """{"choices":[{"message":{"tool_calls":[{"id":"c1","function":{"name":"write_file","arguments":{"path":"index.html","contents":"<p>hi</p>"}}}]},"finish_reason":"tool_calls"}]}""",
                ),
            )
        assertEquals("write_file", response.toolCalls[0].name)
        val args = org.json.JSONObject(response.toolCalls[0].arguments)
        assertEquals("index.html", args.getString("path"))
        assertEquals("<p>hi</p>", args.getString("contents"))
        assertEquals(1, response.toolCalls[0].httpArgPieces.size)
        assertEquals("object", response.toolCalls[0].httpArgPieces[0].kind)
        assertTrue(response.toolCalls[0].httpArgPieces[0].text.contains("contents"))
    }

    @Test
    fun streamKeepsDroppedObjectArgumentPiece() {
        val source =
            Buffer().writeUtf8(
                """
                data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"c1","function":{"name":"write_file","arguments":"{\"path\":\"app.html\"}"}}]}}]}
                data: {"choices":[{"message":{"tool_calls":[{"index":0,"function":{"name":"write_file","arguments":{"path":"index.html","contents":"<p>dup</p>"}}}]},"finish_reason":"tool_calls"}]}
                data: [DONE]

                """.trimIndent(),
            )
        val response = StudioSseParser.parse(source)
        assertEquals("""{"path":"app.html"}""", response.toolCalls[0].arguments)
        assertEquals(2, response.toolCalls[0].httpArgPieces.size)
        assertEquals("string", response.toolCalls[0].httpArgPieces[0].kind)
        assertEquals("object", response.toolCalls[0].httpArgPieces[1].kind)
        assertTrue(response.toolCalls[0].httpArgPieces[1].text.contains("contents"))
    }

    @Test
    fun jsonBodyFallbackDoesNotUseSseSplit() {
        val source =
            Buffer().writeUtf8(
                """{"choices":[{"message":{"content":"好的"},"finish_reason":"stop"}]}""",
            )
        val response = StudioSseParser.parse(source)
        assertEquals("好的", response.content)
        assertFalse(response.toolCalls.isNotEmpty())
    }

    @Test
    fun streamConcatenatesDeltaAfterParsableJsonPrefix() {
        val source =
            Buffer().writeUtf8(
                """
                data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"c1","function":{"name":"write_file","arguments":"{\"path\":\"a.js\"}"}}]}}]}
                data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":",\"contents\":\"x\"}"}}]},"finish_reason":"tool_calls"}]}
                data: [DONE]

                """.trimIndent(),
            )
        val response = StudioSseParser.parse(source)
        assertEquals(
            """{"path":"a.js"},"contents":"x"}""",
            response.toolCalls[0].arguments,
        )
    }

    @Test
    fun streamTakesSamePathWriteFileSuperset() {
        val source =
            Buffer().writeUtf8(
                """
                data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"c1","function":{"name":"write_file","arguments":"{\"path\":\"app.html\"}"}}]}}]}
                data: {"choices":[{"message":{"tool_calls":[{"index":0,"function":{"name":"write_file","arguments":{"path":"app.html","contents":"<p>ok</p>"}}}]},"finish_reason":"tool_calls"}]}
                data: [DONE]

                """.trimIndent(),
            )
        val response = StudioSseParser.parse(source)
        val args = org.json.JSONObject(response.toolCalls[0].arguments)
        assertEquals("app.html", args.getString("path"))
        assertEquals("<p>ok</p>", args.getString("contents"))
        assertFalse(response.toolCalls[0].arguments.contains("}{"))
    }

    @Test
    fun streamTakesSamePathEditFileSuperset() {
        val source =
            Buffer().writeUtf8(
                """
                data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"c1","function":{"name":"edit_file","arguments":"{\"path\":\"app.html\"}"}}]}}]}
                data: {"choices":[{"message":{"tool_calls":[{"index":0,"function":{"name":"edit_file","arguments":{"path":"app.html","old_string":"a","new_string":"b"}}}]},"finish_reason":"tool_calls"}]}
                data: [DONE]

                """.trimIndent(),
            )
        val response = StudioSseParser.parse(source)
        val args = org.json.JSONObject(response.toolCalls[0].arguments)
        assertEquals("app.html", args.getString("path"))
        assertEquals("a", args.getString("old_string"))
        assertEquals("b", args.getString("new_string"))
    }

    @Test
    fun streamTreatsMessageJsonStringAsSnapshot() {
        val source =
            Buffer().writeUtf8(
                """
                data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"c1","function":{"name":"write_file","arguments":"{\"path\":\"app.html\"}"}}]}}]}
                data: {"choices":[{"message":{"tool_calls":[{"index":0,"function":{"name":"write_file","arguments":"{\"path\":\"app.html\",\"contents\":\"<p>ok</p>\"}"}}]},"finish_reason":"tool_calls"}]}
                data: [DONE]

                """.trimIndent(),
            )
        val response = StudioSseParser.parse(source)
        assertFalse(response.toolCalls[0].arguments.contains("}{"))
        val args = org.json.JSONObject(response.toolCalls[0].arguments)
        assertEquals("app.html", args.getString("path"))
        assertEquals("<p>ok</p>", args.getString("contents"))
    }

    @Test
    fun mergeToolArgumentsDoesNotConcatSnapshotStrings() {
        assertEquals(
            """{"path":"a.js"}""",
            StudioSseParser.mergeToolArguments(
                """{"path":""",
                """"a.js"}""",
                StudioSseParser.ToolArgSource.DELTA,
            ),
        )
        val upgraded =
            StudioSseParser.mergeToolArguments(
                """{"path":"a.js"}""",
                """{"path":"a.js","contents":"x"}""",
                StudioSseParser.ToolArgSource.SNAPSHOT,
            )
        val parsed = org.json.JSONObject(upgraded)
        assertEquals("a.js", parsed.getString("path"))
        assertEquals("x", parsed.getString("contents"))
        assertEquals(
            """{"path":"app.html"}""",
            StudioSseParser.mergeToolArguments(
                """{"path":"app.html"}""",
                """{"path":"app.html"}{"extra":1}""",
                StudioSseParser.ToolArgSource.SNAPSHOT,
            ),
        )
    }
}
