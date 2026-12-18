/**
 * LLM chat wired backends by transport — kernel contract from host units
 * (llm.online / llm.local spaces). Regenerated with plugin bootstrap.
 */
import { HOST_SPACES } from './hostSpaces.generated.ts'

export const LLM_CHAT_TRANSPORT_BACKENDS = {
  pocket_proxy: HOST_SPACES.llmOnline,
  byok: HOST_SPACES.llmLocal,
} as const

/** Space → wired plugin id (filled at host unit registration). */
const WIRED_BY_SPACE = new Map<string, string>()

export function registerLlmChatWiredBackend(space: string, pluginId: string): void {
  const prev = WIRED_BY_SPACE.get(space)
  if (prev && prev !== pluginId) {
    throw new Error(`llm chat wired backend conflict for ${space}`)
  }
  WIRED_BY_SPACE.set(space, pluginId)
}

export function resetLlmChatWiredBackendsForTests(): void {
  WIRED_BY_SPACE.clear()
}

export function seededLlmChatWiredBackends(): void {
  if (WIRED_BY_SPACE.has(HOST_SPACES.llmOnline)) return
  registerLlmChatWiredBackend(HOST_SPACES.llmOnline, 'llm-online')
  registerLlmChatWiredBackend(HOST_SPACES.llmLocal, 'llm-local')
}

export function wiredLlmChatPluginId(
  transport: keyof typeof LLM_CHAT_TRANSPORT_BACKENDS,
): string {
  seededLlmChatWiredBackends()
  const space = LLM_CHAT_TRANSPORT_BACKENDS[transport]
  const id = WIRED_BY_SPACE.get(space)
  if (!id) throw new Error(`no wired llm.chat backend registered for ${transport}`)
  return id
}