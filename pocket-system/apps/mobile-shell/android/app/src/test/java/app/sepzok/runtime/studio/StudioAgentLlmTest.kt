package app.sepzok.runtime.studio

import app.sepzok.plugin.AnthropicProtocol
import app.sepzok.plugin.OpenAiProtocol
import app.sepzok.plugin.anthropic.AnthropicProtocolPlugin
import app.sepzok.plugin.openai.OpenAiProtocolPlugin
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class StudioAgentLlmTest {
    @Before
    fun installProtocols() {
        OpenAiProtocolPlugin.install()
        AnthropicProtocolPlugin.install()
    }

    @After
    fun resetProtocols() {
        OpenAiProtocol.resetForTests()
        AnthropicProtocol.resetForTests()
    }

    @Test
    fun turboSendsDisabledThinkingAndToolChoice() {
        val body = JSONObject()
        StudioAgentLlm.applyThinkingAndToolChoice(
            body,
            enableThinking = false,
            hasTools = true,
        )
        assertEquals("disabled", body.getJSONObject("thinking").getString("type"))
        assertEquals("auto", body.getString("tool_choice"))
    }

    @Test
    fun studioHttpMarksCreationCapability() {
        val body = JSONObject()
        StudioAgentLlm.applyStudioCapability(body)
        assertEquals("text", body.getString("capability"))
    }

    @Test
    fun thinkingOnOmitsToolChoice() {
        val body = JSONObject()
        StudioAgentLlm.applyThinkingAndToolChoice(
            body,
            enableThinking = true,
            hasTools = true,
        )
        assertEquals("enabled", body.getJSONObject("thinking").getString("type"))
        assertFalse(body.has("tool_choice"))
    }

    @Test
    fun thinkingOnPutsEmptyReasoningContentOnAssistant() {
        val encoded =
            StudioAgentLlm.encodeMessages(
                listOf(
                    StudioLlmMessage("system", "sys"),
                    StudioLlmMessage(
                        role = "assistant",
                        content = null,
                        toolCalls =
                            listOf(StudioToolCallJson("c1", "write_file", """{"path":"a.js"}""")),
                    ),
                ),
                enableThinking = true,
            )
        val assistant = encoded.getJSONObject(1)
        assertEquals("", assistant.getString("reasoning_content"))
        assertTrue(assistant.has("tool_calls"))
    }

    @Test
    fun messageCharsCountsReasoningContent() {
        val message =
            StudioLlmMessage(
                role = "assistant",
                content = "ok",
                reasoningContent = "先前想过",
            )
        assertEquals("ok".length + "先前想过".length, StudioAgentLoop.messageChars(message))
    }

    @Test
    fun thinkingOffStripsReasoningContent() {
        val encoded =
            StudioAgentLlm.encodeMessages(
                listOf(
                    StudioLlmMessage(
                        role = "assistant",
                        content = "ok",
                        reasoningContent = "先前想过",
                    ),
                ),
                enableThinking = false,
            )
        val assistant = encoded.getJSONObject(0)
        assertFalse(assistant.has("reasoning_content"))
    }

    @Test
    fun byokDoesNotStreamWhenLiveOutputOn() {
        val body = JSONObject()
        StudioAgentLlm.applyStreamFlag(body, official = false, liveOutput = true)
        assertFalse(body.has("stream"))
    }

    @Test
    fun officialStreamsOnlyWhenLiveOutputOn() {
        val on = JSONObject()
        StudioAgentLlm.applyStreamFlag(on, official = true, liveOutput = true)
        assertEquals(true, on.optBoolean("stream"))
        val off = JSONObject()
        StudioAgentLlm.applyStreamFlag(off, official = true, liveOutput = false)
        assertFalse(off.has("stream"))
    }

    @Test
    fun encodeKeepsEveryWriteFileBody() {
        val encoded =
            StudioAgentLlm.encodeMessages(
                listOf(
                    StudioLlmMessage(
                        role = "assistant",
                        content = null,
                        toolCalls =
                            listOf(
                                StudioToolCallJson(
                                    "c1",
                                    "write_file",
                                    """{"path":"a.js","contents":"SECRET_OLD"}""",
                                ),
                            ),
                    ),
                    StudioLlmMessage(role = "tool", content = "ok", toolCallId = "c1"),
                    StudioLlmMessage(
                        role = "assistant",
                        content = null,
                        toolCalls =
                            listOf(
                                StudioToolCallJson(
                                    "c2",
                                    "write_file",
                                    """{"path":"b.js","contents":"SECRET_NEW"}""",
                                ),
                            ),
                    ),
                    StudioLlmMessage(role = "tool", content = "ok", toolCallId = "c2"),
                ),
                enableThinking = false,
            )
        val first =
            encoded
                .getJSONObject(0)
                .getJSONArray("tool_calls")
                .getJSONObject(0)
                .getJSONObject("function")
                .getString("arguments")
        val latest =
            encoded
                .getJSONObject(2)
                .getJSONArray("tool_calls")
                .getJSONObject(0)
                .getJSONObject("function")
                .getString("arguments")
        assertFalse(first.contains("_compressed"))
        assertTrue(first.contains("SECRET_OLD"))
        assertTrue(latest.contains("SECRET_NEW"))
        assertFalse(latest.contains("_compressed"))
    }

    @Test
    fun byokRequestUsesProviderUrlAndKeyWithoutCloudToken() {
        val req =
            StudioAgentLlm.buildByokChatRequest(
                JSONObject()
                    .put("baseUrl", "https://api.deepseek.com/v1")
                    .put("apiKey", "sk-own")
                    .put("aiTransport", "byok"),
                JSONObject().put("model", "deepseek-chat"),
            )
        assertEquals(
            "https://api.deepseek.com/v1/chat/completions",
            req.url.toString(),
        )
        assertEquals("Bearer sk-own", req.header("Authorization"))
        assertFalse(req.url.toString().contains("/v1/llm"))
    }

    @Test
    fun byokAnthropicUsesMessagesPathAndApiKeyHeader() {
        val settings =
            JSONObject()
                .put("baseUrl", "https://api.anthropic.com")
                .put("apiKey", "sk-ant-own")
                .put("aiTransport", "byok")
                .put(
                    "effortBindings",
                    JSONObject().put(
                        "standard",
                        JSONObject().put("providerId", "byok_anthropic").put("modelId", "claude-sonnet-5-5"),
                    ),
                )
                .put(
                    "providers",
                    org.json.JSONArray().put(
                        JSONObject()
                            .put("id", "byok_anthropic")
                            .put("kind", "messages")
                            .put("baseUrl", "https://api.anthropic.com")
                            .put("apiKey", "sk-ant-own"),
                    ),
                )
        val req =
            StudioAgentLlm.buildByokChatRequest(
                settings,
                JSONObject()
                    .put("model", "claude-sonnet-5-5")
                    .put(
                        "messages",
                        org.json.JSONArray().put(
                            JSONObject().put("role", "user").put("content", "hi"),
                        ),
                    ),
            )
        assertEquals("https://api.anthropic.com/v1/messages", req.url.toString())
        assertEquals("sk-ant-own", req.header("x-api-key"))
        assertEquals("2023-06-01", req.header("anthropic-version"))
        assertNull(req.header("Authorization"))
        assertFalse(req.url.toString().contains("/chat/completions"))
    }

    @Test
    fun encodePutsUserAttachmentAsImageUrl() {
        val shot = "data:image/jpeg;base64,ANNOTATED_MARKS"
        val encoded =
            StudioAgentLlm.encodeMessages(
                listOf(
                    StudioLlmMessage(
                        "user",
                        "请按这张标注过的截图修改应用。\n\n图上写的字：\n- 把按钮加大",
                        images = listOf(shot),
                    ),
                ),
                enableThinking = false,
                canReadImages = true,
            )
        val parts = encoded.getJSONObject(0).getJSONArray("content")
        assertEquals("text", parts.getJSONObject(0).getString("type"))
        assertTrue(parts.getJSONObject(0).getString("text").contains("把按钮加大"))
        assertEquals("image_url", parts.getJSONObject(1).getString("type"))
        assertEquals(shot, parts.getJSONObject(1).getJSONObject("image_url").getString("url"))
    }

    @Test
    fun encodeOmitsUserImageUrlWhenModelCannotSeeButKeepsOverlayText() {
        val shot = "data:image/jpeg;base64,ANNOTATED_MARKS"
        val encoded =
            StudioAgentLlm.encodeMessages(
                listOf(
                    StudioLlmMessage("user", "把按钮加大", images = listOf(shot)),
                ),
                enableThinking = false,
                canReadImages = false,
            )
        val content = encoded.getJSONObject(0).get("content")
        assertTrue(content is String)
        assertEquals("把按钮加大", content)
        assertFalse(encoded.toString().contains("image_url"))
    }

    @Test
    fun encodeLeavesPlainUserAsString() {
        val encoded =
            StudioAgentLlm.encodeMessages(
                listOf(StudioLlmMessage("user", "hello")),
                enableThinking = false,
                canReadImages = true,
            )
        assertEquals("hello", encoded.getJSONObject(0).getString("content"))
    }
}
