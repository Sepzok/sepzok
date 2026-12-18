/** Chat hooks. A gateway plugin installs them. Absent hooks leave the call empty or refused. */

export const gatewayPreset = {
  /** @type {(() => string) | null} */
  baseUrl: null,
  /** @type {(() => string) | null} */
  defaultModel: null,
}

export const openAiProtocol = {
  /** @type {(() => string) | null} */
  path: null,
}

export const anthropicProtocol = {
  /** @type {((body: Record<string, unknown>) => Record<string, unknown>) | null} */
  toAnthropic: null,
  /** @type {((raw: Record<string, unknown>) => Record<string, unknown>) | null} */
  toOpenAi: null,
}

export function presetBaseUrl() {
  return gatewayPreset.baseUrl?.() ?? ''
}

export function presetDefaultModel() {
  return gatewayPreset.defaultModel?.() ?? ''
}

export function openAiChatPath() {
  return openAiProtocol.path?.() ?? ''
}

export function requireAnthropicToAnthropic(body) {
  if (!anthropicProtocol.toAnthropic) throw new Error('Anthropic 线协议未接入')
  return anthropicProtocol.toAnthropic(body)
}

export function requireAnthropicToOpenAi(raw) {
  if (!anthropicProtocol.toOpenAi) throw new Error('Anthropic 线协议未接入')
  return anthropicProtocol.toOpenAi(raw)
}
