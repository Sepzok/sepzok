package app.sepzok.plugin

import org.json.JSONObject

/**
 * The OpenAI-compatible protocol plugin installs these.
 * A missing hook means this build has no OpenAI wire.
 */
object OpenAiProtocol {
    var path: (() -> String)? = null
    var url: ((String) -> String)? = null
    var headers: ((String) -> Map<String, String>)? = null

    fun requirePath(): String = path?.invoke() ?: missing()

    fun requireUrl(base: String): String = url?.invoke(base) ?: missing()

    fun requireHeaders(key: String): Map<String, String> = headers?.invoke(key) ?: missing()

    fun resetForTests() {
        path = null
        url = null
        headers = null
    }

    private fun missing(): Nothing = throw IllegalStateException("OpenAI 线协议未接入")
}

/**
 * The Anthropic protocol plugin installs these.
 * A missing hook means this build has no Anthropic wire.
 */
object AnthropicProtocol {
    var messagesUrl: ((String) -> String)? = null
    var requestHeaders: ((String) -> Map<String, String>)? = null
    var toAnthropic: ((JSONObject) -> JSONObject)? = null
    var toOpenAi: ((JSONObject) -> JSONObject)? = null

    fun requireMessagesUrl(base: String): String = messagesUrl?.invoke(base) ?: missing()

    fun requireHeaders(key: String): Map<String, String> =
        requestHeaders?.invoke(key) ?: missing()

    fun requireToAnthropic(body: JSONObject): JSONObject = toAnthropic?.invoke(body) ?: missing()

    fun requireToOpenAi(raw: JSONObject): JSONObject = toOpenAi?.invoke(raw) ?: missing()

    fun resetForTests() {
        messagesUrl = null
        requestHeaders = null
        toAnthropic = null
        toOpenAi = null
    }

    private fun missing(): Nothing = throw IllegalStateException("Anthropic 线协议未接入")
}

/**
 * The official-model plugin installs the cloud chat address.
 * Open builds omit that plugin.
 */
object OfficialChat {
    var completionsUrl: ((String) -> String)? = null

    fun url(apiBase: String): String =
        completionsUrl?.invoke(apiBase) ?: throw IllegalStateException("官方模型未接入")

    fun resetForTests() {
        completionsUrl = null
    }
}

/** The default preset plugin fills the builtin gateway connection. */
object GatewayPreset {
    var baseUrl: (() -> String)? = null
    var defaultModel: (() -> String)? = null

    fun resetForTests() {
        baseUrl = null
        defaultModel = null
    }
}

/**
 * A preset answers whether its models can read images.
 * Null means this model is not one of that preset's.
 */
object VisionPreset {
    var decide: ((String) -> Boolean?)? = null

    fun resetForTests() {
        decide = null
    }
}

/** The chat engine plugin says which on-device model ids can read images. */
object OnDeviceVision {
    var decide: ((String) -> Boolean)? = null

    fun canRead(model: String): Boolean = decide?.invoke(model) == true

    fun resetForTests() {
        decide = null
    }
}
