import { openAiProtocol } from '../../../gateway/lib/chat-protocols.mjs'

export const OPENAI_CHAT_COMPLETIONS_PATH = '/chat/completions'

export function install() {
  openAiProtocol.path = () => OPENAI_CHAT_COMPLETIONS_PATH
}
