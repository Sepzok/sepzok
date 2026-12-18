package app.sepzok.runtime.studio

import app.sepzok.plugin.AnthropicProtocol
import app.sepzok.plugin.LlmHost
import app.sepzok.plugin.LlmRuntime
import app.sepzok.plugin.OfficialChat
import app.sepzok.plugin.OpenAiProtocol
import app.sepzok.runtime.llm.LlmContextBudget
import okhttp3.Call
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference

class StudioAgentLlm(
    private val settings: JSONObject,
    private val cloudApiBase: String,
    cloudAccessToken: String,
    private val onDevice: LlmRuntime?,
    private val aborted: () -> Boolean = { false },
    private val onLive: ((kind: String, text: String) -> Unit)? = null,
    cloudRefreshToken: String = "",
    private val scaleToZero: Boolean = false,
    private val onSessionRefreshed: ((accessToken: String, refreshToken: String) -> Unit)? = null,
    private val toolSchemas: JSONArray = JSONArray(),
    private val onAfterEncode: ((messages: List<StudioLlmMessage>, utf8Bytes: Int) -> Unit)? = null,
    private val liveOutput: Boolean = true,
    private val appId: String? = null,
) : StudioLlmClient {
    private val currentCall = AtomicReference<Call?>(null)
    private var accessToken = cloudAccessToken
    private var refreshToken = cloudRefreshToken

    fun cancel() {
        currentCall.getAndSet(null)?.cancel()
    }

    private val officialHttp =
        OkHttpClient.Builder()
            .connectTimeout(30, TimeUnit.SECONDS)
            .readTimeout(StudioOfficialCloud.FIRST_BYTE_MS, TimeUnit.MILLISECONDS)
            .writeTimeout(60, TimeUnit.SECONDS)
            .build()

    private val byokHttp =
        officialHttp.newBuilder()
            .readTimeout(StudioOfficialCloud.BYOK_READ_MS, TimeUnit.MILLISECONDS)
            .build()

    private val officialBufferedHttp =
        officialHttp.newBuilder()
            .readTimeout(StudioOfficialCloud.BUFFERED_READ_MS, TimeUnit.MILLISECONDS)
            .build()

    private val probeHttp =
        officialHttp.newBuilder()
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(StudioOfficialCloud.HOLD_READY_READ_MS, TimeUnit.MILLISECONDS)
            .writeTimeout(15, TimeUnit.SECONDS)
            .build()

    override fun chat(
        messages: List<StudioLlmMessage>,
        tools: Set<String>,
        enableThinking: Boolean,
        toolChoice: String,
    ): StudioLlmResponse {
        StudioCreateReplayLab.takeChat(appId, messages, tools)?.let { return it }
        val transport = settings.optString("aiTransport", "byok").trim()
        if (transport == "ondevice") {
            return chatOnDevice(messages, tools, enableThinking)
        }
        return chatHttp(
            messages,
            tools,
            enableThinking,
            transport == "pocket_proxy",
            toolChoice = toolChoice,
        )
    }

    fun completeOneshot(system: String, user: String, temperature: Double): String {
        StudioCreateReplayLab.takeOneshot(appId, system, user)?.let { return it }
        val messages =
            listOf(
                StudioLlmMessage("system", system),
                StudioLlmMessage("user", user),
            )
        val transport = settings.optString("aiTransport", "byok").trim()
        val response =
            if (transport == "ondevice") {
                chatOnDevice(messages, emptySet(), enableThinking = false)
            } else {
                chatHttp(
                    messages,
                    emptySet(),
                    enableThinking = false,
                    official = transport == "pocket_proxy",
                    temperature = temperature,
                    maxTokens = 256,
                )
            }
        return response.content.trim()
    }

    private fun chatOnDevice(
        messages: List<StudioLlmMessage>,
        tools: Set<String>,
        enableThinking: Boolean,
    ): StudioLlmResponse {
        val core = onDevice ?: throw IllegalStateException("本机模型不可用")
        val modelId = settings.optString("model").ifBlank { settings.optString("modelId") }
        val minicpm = core.shortContextFamily(modelId)
        val encoded = messagesToJson(messages, enableThinking)
        noteEncode(messages, encoded)
        val body =
            JSONObject()
                .put("messages", encoded)
                .put("model", modelId)
                .put("modelId", modelId)
                .put("enableThinking", enableThinking)
        if (minicpm) {
            body.put("maxTokens", LlmContextBudget.outputCap(core.contextTokens(modelId)))
        } else {
            body.put("maxTokens", 256)
        }
        if (tools.isNotEmpty()) {
            body.put("tools", toolsToJson(tools))
        }
        val raw = core.rpc("chat", body.toString())
        val env = JSONObject(raw)
        if (!env.optBoolean("ok", false)) {
            throw IllegalStateException(env.optJSONObject("body")?.optString("error") ?: "on-device chat failed")
        }
        val payload = env.optJSONObject("body") ?: JSONObject()
        val parsed = StudioSseParser.parseChatResponse(payload)
        val text = parsed.content.ifBlank { payload.optString("text") }
        if (tools.isEmpty()) {
            return parsed.copy(content = text)
        }
        val lifted = LlmHost.lift(text)
        if (lifted.length() == 0) {
            return parsed.copy(content = text)
        }
        val calls = ArrayList<StudioToolCallJson>()
        for (i in 0 until lifted.length()) {
            val tc = lifted.optJSONObject(i) ?: continue
            val fn = tc.optJSONObject("function") ?: JSONObject()
            calls.add(
                StudioToolCallJson(
                    id = tc.optString("id").ifEmpty { "od_tool_${i + 1}" },
                    name = fn.optString("name"),
                    arguments = StudioAgentTools.jsonFunctionArguments(fn).ifEmpty { "{}" },
                ),
            )
        }
        return StudioLlmResponse("", calls, "tool_calls", parsed.thinking)
    }

    private fun chatHttp(
        messages: List<StudioLlmMessage>,
        tools: Set<String>,
        enableThinking: Boolean,
        official: Boolean,
        temperature: Double? = null,
        maxTokens: Int? = null,
        toolChoice: String = "auto",
    ): StudioLlmResponse {
        val encoded = messagesToJson(messages, enableThinking)
        noteEncode(messages, encoded)
        val body =
            JSONObject()
                .put("messages", encoded)
                .put("model", settings.optString("model"))
        applyStudioCapability(body)
        applyStreamFlag(body, official, liveOutput)
        if (tools.isNotEmpty()) {
            body.put("tools", toolsToJson(tools))
        }
        applyThinkingAndToolChoice(body, enableThinking, tools.isNotEmpty(), toolChoice)
        if (temperature != null) body.put("temperature", temperature)
        if (maxTokens != null) body.put("max_tokens", maxTokens)
        if (!official) {
            return executeAndParse(byokRequest(body), byokHttp)
        }
        if (cloudApiBase.isBlank() || accessToken.isBlank()) {
            throw IllegalStateException("未登录线上服务")
        }
        val jsonHttp = officialJsonHttp()
        val officialClient = if (liveOutput) officialHttp else officialBufferedHttp
        if (scaleToZero) {
            StudioOfficialCloud.ensureHoldReady(jsonHttp, cloudApiBase, aborted)
        }
        var resp = executeCall(officialRequest(body, accessToken), officialClient, keepUntilClosed = true)
        if (resp.code == 401) {
            closeGate(resp)
            val recovered = StudioOfficialCloud.refreshAccess(jsonHttp, cloudApiBase, refreshToken)
            if (recovered.action == "retry" && !recovered.token.isNullOrBlank()) {
                accessToken = recovered.token!!
                recovered.refreshToken?.let { refreshToken = it }
                onSessionRefreshed?.invoke(accessToken, refreshToken)
                resp = executeCall(officialRequest(body, accessToken), officialClient, keepUntilClosed = true)
                if (resp.code == 401) {
                    closeGate(resp)
                    throw IllegalStateException("登录已过期，请在设置里重新登录。")
                }
            } else if (recovered.action == "network") {
                throw IllegalStateException("无法连接线上服务。本机功能仍可用。")
            } else {
                throw IllegalStateException("登录已过期，请在设置里重新登录。")
            }
        }
        if (StudioOfficialCloud.isCloudRunColdStatus(resp.code)) {
            val peek =
                try {
                    resp.peekBody(2048).string()
                } catch (_: Exception) {
                    ""
                }
            if (StudioOfficialCloud.isOfficialLlmHoldCold(resp.code, peek)) {
                closeGate(resp)
                StudioOfficialCloud.ensureHoldReady(jsonHttp, cloudApiBase, aborted, force = true)
                resp = executeCall(officialRequest(body, accessToken), officialClient, keepUntilClosed = true)
            }
        }
        return parseOrThrow(resp)
    }

    private fun officialJsonHttp(): StudioOfficialCloud.OfficialHttp {
        return StudioOfficialCloud.OfficialHttp { method, url, headers, payload ->
            val builder = Request.Builder().url(url)
            for ((key, value) in headers) builder.addHeader(key, value)
            val request =
                if (method == "GET") {
                    builder.get().build()
                } else {
                    builder
                        .method(
                            method,
                            (payload ?: ByteArray(0)).toRequestBody("application/json".toMediaType()),
                        )
                        .build()
                }
            executeCall(request, probeHttp).use { resp ->
                val text = resp.body?.string().orEmpty()
                StudioOfficialCloud.OfficialHttpResponse(resp.code, text)
            }
        }
    }

    private fun officialRequest(body: JSONObject, token: String): Request {
        val bytes = body.toString().toByteArray(Charsets.UTF_8)
        return Request.Builder()
            .url(OfficialChat.url(cloudApiBase))
            .addHeader("Authorization", "Bearer $token")
            .addHeader("Content-Type", "application/octet-stream")
            .post(bytes.toRequestBody("application/octet-stream".toMediaType()))
            .build()
    }

    private fun byokRequest(body: JSONObject): Request {
        return buildByokChatRequest(settings, body)
    }

    private fun executeAndParse(request: Request, client: OkHttpClient): StudioLlmResponse {
        return parseOrThrow(executeCall(request, client, keepUntilClosed = true))
    }

    private fun closeGate(resp: Response) {
        resp.close()
        currentCall.set(null)
    }

    private fun executeCall(
        request: Request,
        client: OkHttpClient,
        keepUntilClosed: Boolean = false,
    ): Response {
        var alreadyRetried = false
        while (true) {
            val call = client.newCall(request)
            currentCall.set(call)
            try {
                val resp = call.execute()
                if (aborted()) {
                    resp.close()
                    currentCall.compareAndSet(call, null)
                    throw StudioAgentAbortException()
                }
                return resp
            } catch (e: IOException) {
                currentCall.compareAndSet(call, null)
                if (aborted() || call.isCanceled()) throw StudioAgentAbortException()
                if (StudioLlmTransient.shouldRetryExecuteCall(e, aborted(), call.isCanceled(), alreadyRetried)) {
                    alreadyRetried = true
                    continue
                }
                throw e
            } finally {
                if (!keepUntilClosed) currentCall.compareAndSet(call, null)
            }
        }
    }

    private fun parseOrThrow(resp: Response): StudioLlmResponse {
        try {
            resp.use {
                if (aborted()) throw StudioAgentAbortException()
                if (!it.isSuccessful) {
                    val err =
                        it.body?.source()?.let { src ->
                            src.request(240)
                            val n = minOf(240L, src.buffer.size)
                            if (n <= 0L) "" else src.readUtf8(n)
                        }.orEmpty()
                    throw IllegalStateException("LLM HTTP ${it.code}: ${err.take(240)}")
                }
                if (resolveByokHttpWire(settings) == "anthropic") {
                    val text = it.body?.string().orEmpty()
                    if (aborted()) throw StudioAgentAbortException()
                    val raw =
                        try {
                            JSONObject(text)
                        } catch (_: Exception) {
                            throw IllegalStateException("Anthropic 响应不是 JSON")
                        }
                    val normalized = AnthropicProtocol.requireToOpenAi(raw)
                    return StudioSseParser.parseChatResponse(normalized)
                }
                val source = it.body?.source() ?: return StudioLlmResponse("", emptyList(), "stop")
                if (aborted()) throw StudioAgentAbortException()
                return StudioSseParser.parse(source, onLive)
            }
        } finally {
            currentCall.set(null)
        }
    }

    private fun noteEncode(messages: List<StudioLlmMessage>, encoded: JSONArray) {
        val utf8 = encoded.toString().toByteArray(Charsets.UTF_8).size
        onAfterEncode?.invoke(messages, utf8)
    }

    private fun messagesToJson(
        messages: List<StudioLlmMessage>,
        enableThinking: Boolean,
    ): JSONArray {
        return encodeMessages(
            messages,
            enableThinking,
            settings.optBoolean("canReadImages", true),
        )
    }

    private fun toolsToJson(tools: Set<String>): JSONArray {
        return StudioAgentTools.openaiToolsJson(tools, toolSchemas)
    }

    companion object {
        fun resolveByokHttpWire(settings: JSONObject): String {
            val binding =
                settings.optJSONObject("effortBindings")?.optJSONObject("standard")
            val providerId = binding?.optString("providerId")?.trim().orEmpty()
            val providers = settings.optJSONArray("providers")
            if (providers != null && providerId.isNotEmpty()) {
                for (i in 0 until providers.length()) {
                    val p = providers.optJSONObject(i) ?: continue
                    if (p.optString("id") == providerId) {
                        return if (p.optString("kind") == "messages") "anthropic" else "openai"
                    }
                }
            }
            if (providers != null) {
                val base = settings.optString("baseUrl").trim().trimEnd('/')
                for (i in 0 until providers.length()) {
                    val p = providers.optJSONObject(i) ?: continue
                    val kind = p.optString("kind")
                    if (kind != "chat_completions" && kind != "messages") continue
                    val pBase = p.optString("baseUrl").trim().trimEnd('/')
                    if (base.isNotEmpty() && pBase == base) {
                        return if (kind == "messages") "anthropic" else "openai"
                    }
                }
                for (i in 0 until providers.length()) {
                    val p = providers.optJSONObject(i) ?: continue
                    if (p.optString("kind") == "messages") return "anthropic"
                }
            }
            return "openai"
        }

        fun buildByokChatRequest(settings: JSONObject, body: JSONObject): Request {
            val base = settings.optString("baseUrl").trim().trimEnd('/')
            val key = settings.optString("apiKey").trim()
            if (base.isEmpty() || key.isEmpty()) {
                throw IllegalStateException("缺少接口地址或密钥")
            }
            if (resolveByokHttpWire(settings) == "anthropic") {
                val anthBody = AnthropicProtocol.requireToAnthropic(body)
                anthBody.remove("stream")
                val builder =
                    Request.Builder()
                        .url(AnthropicProtocol.requireMessagesUrl(base))
                        .post(anthBody.toString().toRequestBody("application/json".toMediaType()))
                for ((hk, hv) in AnthropicProtocol.requireHeaders(key)) {
                    builder.addHeader(hk, hv)
                }
                return builder.build()
            }
            val builder =
                Request.Builder()
                    .url(OpenAiProtocol.requireUrl(base))
                    .post(body.toString().toRequestBody("application/json".toMediaType()))
            for ((header, value) in OpenAiProtocol.requireHeaders(key)) {
                builder.addHeader(header, value)
            }
            return builder.build()
        }

        /** Match web officialRequestUsesStream: official proxy + live output only. */
        fun officialRequestUsesStream(official: Boolean, liveOutput: Boolean): Boolean {
            return official && liveOutput
        }

        fun applyStreamFlag(body: JSONObject, official: Boolean, liveOutput: Boolean) {
            if (officialRequestUsesStream(official, liveOutput)) {
                body.put("stream", true)
            }
        }

        fun applyStudioCapability(body: JSONObject) {
            body.put("capability", "text")
        }

        fun applyThinkingAndToolChoice(
            body: JSONObject,
            enableThinking: Boolean,
            hasTools: Boolean,
            toolChoice: String = "auto",
        ) {
            body.put(
                "thinking",
                JSONObject().put("type", if (enableThinking) "enabled" else "disabled"),
            )
            if (hasTools && !enableThinking) {
                body.put("tool_choice", toolChoice)
            }
        }

        fun encodeMessages(
            messages: List<StudioLlmMessage>,
            enableThinking: Boolean,
            canReadImages: Boolean = true,
        ): JSONArray {
            val arr = JSONArray()
            for (m in messages) {
                val row = JSONObject().put("role", m.role)
                if (m.role == "tool") {
                    row.put("tool_call_id", m.toolCallId ?: "")
                    putMessageContent(row, m, canReadImages, emptyAsNull = false)
                } else {
                    putMessageContent(row, m, canReadImages, emptyAsNull = true)
                    if (m.toolCalls != null) {
                        val tcs = JSONArray()
                        for (tc in m.toolCalls) {
                            tcs.put(
                                JSONObject()
                                    .put("id", tc.id)
                                    .put("type", "function")
                                    .put(
                                        "function",
                                        JSONObject()
                                            .put("name", tc.name)
                                            .put("arguments", tc.arguments),
                                    ),
                            )
                        }
                        row.put("tool_calls", tcs)
                    }
                    if (m.role == "assistant" && enableThinking) {
                        row.put("reasoning_content", m.reasoningContent ?: "")
                    }
                }
                arr.put(row)
            }
            return arr
        }

        fun putMessageContent(
            row: JSONObject,
            message: StudioLlmMessage,
            canReadImages: Boolean,
            emptyAsNull: Boolean,
        ) {
            val images =
                if (canReadImages) {
                    message.images.filter { it.startsWith("data:image/") }.take(4)
                } else {
                    emptyList()
                }
            if (images.isEmpty()) {
                if (emptyAsNull) {
                    row.put("content", message.content ?: JSONObject.NULL)
                } else {
                    row.put("content", message.content ?: "")
                }
                return
            }
            val parts = JSONArray()
            parts.put(
                JSONObject()
                    .put("type", "text")
                    .put("text", message.content ?: ""),
            )
            for (url in images) {
                parts.put(
                    JSONObject()
                        .put("type", "image_url")
                        .put("image_url", JSONObject().put("url", url)),
                )
            }
            row.put("content", parts)
        }
    }
}
