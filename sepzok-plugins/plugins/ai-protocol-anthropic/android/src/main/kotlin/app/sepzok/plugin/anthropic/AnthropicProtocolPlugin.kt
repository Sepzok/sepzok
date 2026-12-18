package app.sepzok.plugin.anthropic

import app.sepzok.plugin.AnthropicProtocol
import app.sepzok.plugin.HostContext

object AnthropicProtocolPlugin {
    fun install() {
        AnthropicProtocol.messagesUrl = { base -> AnthropicWire.messagesUrl(base) }
        AnthropicProtocol.requestHeaders = { key -> AnthropicWire.requestHeaders(key) }
        AnthropicProtocol.toAnthropic = { body -> AnthropicWire.openaiChatBodyToAnthropic(body) }
        AnthropicProtocol.toOpenAi = { raw -> AnthropicWire.anthropicResponseToOpenAiChat(raw) }
    }

    fun register(@Suppress("UNUSED_PARAMETER") host: HostContext) {
        install()
    }
}
