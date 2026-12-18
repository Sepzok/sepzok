import { anthropicProtocol } from '../../../gateway/lib/chat-protocols.mjs'
import { anthropicResponseToOpenAiChat, openaiChatBodyToAnthropic } from './wire.mjs'

export function install() {
  anthropicProtocol.toAnthropic = (body) => openaiChatBodyToAnthropic(body)
  anthropicProtocol.toOpenAi = (raw) => anthropicResponseToOpenAiChat(raw)
}
