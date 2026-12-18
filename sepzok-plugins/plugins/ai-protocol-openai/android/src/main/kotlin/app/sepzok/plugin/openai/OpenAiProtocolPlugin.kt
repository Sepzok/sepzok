package app.sepzok.plugin.openai

import app.sepzok.plugin.HostContext
import app.sepzok.plugin.OpenAiProtocol

object OpenAiProtocolPlugin {
    fun install() {
        OpenAiProtocol.path = { OpenAiWire.CHAT_COMPLETIONS }
        OpenAiProtocol.url = { base -> OpenAiWire.chatCompletionsUrl(base) }
        OpenAiProtocol.headers = { key -> OpenAiWire.chatHeaders(key) }
    }

    fun register(@Suppress("UNUSED_PARAMETER") host: HostContext) {
        install()
    }
}
