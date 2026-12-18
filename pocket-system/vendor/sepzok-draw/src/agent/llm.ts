export type DrawChatContent =
  | string
  | Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }>

export type DrawChatMessage = {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: DrawChatContent
  name?: string
  tool_call_id?: string
  tool_calls?: Array<{
    id: string
    type: 'function'
    function: { name: string; arguments: string }
  }>
}

export type DrawChatFn = (
  messages: DrawChatMessage[],
  tools: unknown[],
) => Promise<DrawChatMessage>

export type LlmSettings = { baseUrl: string; model: string; apiKey: string }

export function loadLlm(): LlmSettings {
  const keys = ['sepzok-draw.llm']
  let raw: string | null = null
  if (typeof localStorage !== 'undefined') {
    for (const key of keys) {
      raw = localStorage.getItem(key)
      if (raw) break
    }
  }
  if (!raw) throw new Error('请先在设置里填模型地址、模型名和密钥。')
  const rec = JSON.parse(raw) as Partial<LlmSettings>
  if (!rec.baseUrl?.trim() || !rec.model?.trim() || !rec.apiKey?.trim()) {
    throw new Error('模型地址、模型名和密钥都要填，缺一不可。')
  }
  return { baseUrl: rec.baseUrl.trim(), model: rec.model.trim(), apiKey: rec.apiKey.trim() }
}

export function saveLlm(settings: LlmSettings): void {
  localStorage.setItem('sepzok-draw.llm', JSON.stringify(settings))
}

export async function chatCompletions(
  settings: LlmSettings,
  messages: DrawChatMessage[],
  tools: unknown[],
): Promise<DrawChatMessage> {
  const res = await fetch(`${settings.baseUrl.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.apiKey}`,
    },
    body: JSON.stringify({
      model: settings.model,
      messages,
      tools,
    }),
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`模型接口 ${res.status}：${text.slice(0, 240)}`)
  const json = JSON.parse(text) as { choices?: Array<{ message?: DrawChatMessage }> }
  const message = json.choices?.[0]?.message
  if (!message) throw new Error('模型没有返回消息')
  return message
}
