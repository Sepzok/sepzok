import { callImageRpc, canUseOnDeviceImage } from '../image/ondevice/infer.ts'
import { canUseOnDeviceLlm, callLlmRpc } from '../llm/ondevice/infer.ts'
import { hasNativeHostRpc } from '../nativeHostBridge.ts'
import { callSpeechInferRpc } from '../speech/speechBridge.generated.ts'
import { ModelSlotInvokeError, textMessagesForSlot } from './invoke.ts'
import { noteResidentSlot, residentSlotId } from './store.ts'
import { engineForSlotType, type ModelSlotRecord } from './types.ts'

export async function runModelSlot(
  slot: ModelSlotRecord,
  input: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const engine = engineForSlotType(slot.type)
  if (engine === 'llm') {
    if (!canUseOnDeviceLlm()) {
      throw new ModelSlotInvokeError('请在安装版里运行这个槽位', 'not_android')
    }
    await ensureLlmSlot(slot)
    const text = String(input.text || '')
    const messages = textMessagesForSlot(slot, text)
    if (slot.type === 'image-text-to-text') {
      const image = String(input.imageBase64 || '')
      messages[messages.length - 1] = {
        role: 'user',
        content: text,
      }
      const env = callLlmRpc('chat', {
        modelId: slot.id,
        messages: [
          ...messages.slice(0, -1),
          {
            role: 'user',
            content: [
              { type: 'text', text },
              { type: 'image_url', image_url: { url: image } },
            ],
          },
        ],
      })
      return { text: chatText(env) }
    }
    const env = callLlmRpc('chat', { modelId: slot.id, messages })
    return { text: chatText(env) }
  }
  if (engine === 'image') {
    if (!canUseOnDeviceImage()) {
      throw new ModelSlotInvokeError('请在安装版里运行这个槽位', 'not_android')
    }
    const envLoad = callImageRpc('load', { packId: slot.id })
    if (!envLoad.ok) throw rpcError(envLoad.body, '出图引擎还不能用这个槽位')
    noteResidentSlot(engine, slot.id)
    const env = callImageRpc('generate', {
      packId: slot.id,
      prompt: joinPrompt(slot.prompt, String(input.text || '')),
      size: 512,
    })
    if (!env.ok) throw rpcError(env.body, '出图没有返回图片')
    const png = String(env.body.pngBase64 || env.body.b64_json || '')
    if (!png) throw new ModelSlotInvokeError('出图没有返回图片', 'empty_output')
    return { imageBase64: png }
  }
  if (!hasNativeHostRpc('speechInferRpc')) {
    throw new ModelSlotInvokeError('请在安装版里运行这个槽位', 'not_android')
  }
  const kind = engine === 'asr' ? 'recognize' : 'speak'
  const envLoad = callSpeechInferRpc('load', { packId: slot.id })
  if (!envLoad.ok) throw rpcError(envLoad.body, '语音引擎还不能用这个槽位')
  noteResidentSlot(engine, slot.id)
  if (kind === 'recognize') {
    const env = callSpeechInferRpc('recognize', {
      packId: slot.id,
      audioBase64: String(input.audioBase64 || ''),
      format: 'wav',
    })
    if (!env.ok) throw rpcError(env.body, '没有认出文字')
    return { text: String(env.body.text || '') }
  }
  const env = callSpeechInferRpc('speak', {
    packId: slot.id,
    text: joinPrompt(slot.prompt, String(input.text || '')),
  })
  if (!env.ok) throw rpcError(env.body, '没有生成音频')
  const audio = String(env.body.audioBase64 || '')
  if (!audio) throw new ModelSlotInvokeError('没有生成音频', 'empty_output')
  return { audioBase64: audio }
}

async function ensureLlmSlot(slot: ModelSlotRecord): Promise<void> {
  const engine = 'llm'
  if (residentSlotId(engine) === slot.id) return
  if (residentSlotId(engine)) {
    callLlmRpc('unload', { modelId: residentSlotId(engine) })
    noteResidentSlot(engine, '')
  }
  const env = callLlmRpc('load', { modelId: slot.id })
  if (!env.ok) throw rpcError(env.body, '对话引擎还不能用这个槽位')
  noteResidentSlot(engine, slot.id)
}

function chatText(env: { ok: boolean; body: Record<string, unknown> }): string {
  if (!env.ok) throw rpcError(env.body, '没有返回文字')
  const choices = env.body.choices
  if (Array.isArray(choices) && choices[0] && typeof choices[0] === 'object') {
    const message = (choices[0] as { message?: { content?: unknown } }).message
    if (message && typeof message.content === 'string') return message.content
  }
  if (typeof env.body.text === 'string') return env.body.text
  throw new ModelSlotInvokeError('没有返回文字', 'empty_output')
}

function rpcError(body: Record<string, unknown>, fallback: string): ModelSlotInvokeError {
  const message = typeof body.error === 'string' && body.error.trim() ? body.error : fallback
  const code = typeof body.code === 'string' && body.code.trim() ? body.code : 'engine_failed'
  return new ModelSlotInvokeError(message, code)
}

function joinPrompt(prompt: string, text: string): string {
  const fixed = prompt.trim()
  if (!fixed) return text.trim()
  return `${fixed}\n${text.trim()}`
}
