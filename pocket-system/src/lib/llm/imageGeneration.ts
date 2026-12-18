import type { AiModelRef, ApiSettings, MediaModelTier } from '../../types.ts'
import { findDefaultConfigSetId } from './configSets.ts'

const IMAGE_TIERS: MediaModelTier[] = ['standard', 'economy', 'premium']

function imageGenerationSlot(
  settings: ApiSettings,
): Partial<Record<MediaModelTier, AiModelRef | null>> | undefined {
  const sets = settings.configSets
  if (!sets) return undefined
  let setId: string
  try {
    setId = findDefaultConfigSetId(sets)
  } catch {
    return undefined
  }
  return sets[setId]?.bindings?.image_generation
}

function firstImageRef(
  slot: Partial<Record<MediaModelTier, AiModelRef | null>> | undefined,
): AiModelRef | null {
  if (!slot) return null
  for (const tier of IMAGE_TIERS) {
    const ref = slot[tier]
    if (ref?.providerId && ref.modelId) return ref
  }
  return null
}

function imageConnection(settings: ApiSettings) {
  const ref = firstImageRef(imageGenerationSlot(settings))
  if (!ref) return null
  const provider = settings.providers.find((p) => p.id === ref.providerId)
  const model = provider?.models.find((m) => m.id === ref.modelId)
  if (!provider || !model) return null
  const baseUrl = (model.baseUrl?.trim() || provider.baseUrl?.trim())?.replace(/\/$/, '')
  const apiKey = provider.apiKey?.trim()
  return baseUrl && apiKey ? { ref, baseUrl, apiKey } : null
}

export function isImageGenerationReady(settings: ApiSettings): boolean {
  return Boolean(imageConnection(settings))
}

export async function generateHostImage(
  settings: ApiSettings,
  prompt: string,
  size: number,
): Promise<{ width: number; height: number; pngBase64?: string; rgba?: Uint8ClampedArray }> {
  const connection = imageConnection(settings)
  if (!connection) throw new Error('设置里还没有指定图像生成模型，或服务配置不完整。')
  const { ref, baseUrl, apiKey } = connection
  const dim = Math.min(256, Math.max(64, size))
  const res = await fetch(`${baseUrl}/images/generations`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: ref.modelId,
      prompt,
      size: `${dim}x${dim}`,
      response_format: 'b64_json',
    }),
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`出图失败 ${res.status}：${text.slice(0, 200)}`)
  const json = JSON.parse(text) as { data?: Array<{ b64_json?: string }> }
  const b64 = json.data?.[0]?.b64_json
  if (!b64) throw new Error('出图结果是空的。')
  const rgba = await decodePngToRgba(b64, dim)
  if (!rgba) throw new Error('出图结果无法读成像素。')
  return { width: dim, height: dim, pngBase64: b64, rgba }
}

async function decodePngToRgba(
  pngBase64: string,
  fallbackSize: number,
): Promise<Uint8ClampedArray | undefined> {
  if (typeof createImageBitmap !== 'function') return undefined
  const bytes = Uint8Array.from(atob(pngBase64), (c) => c.charCodeAt(0))
  const blob = new Blob([bytes], { type: 'image/png' })
  const bitmap = await createImageBitmap(blob)
  if (typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(fallbackSize, fallbackSize)
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.drawImage(bitmap, 0, 0, fallbackSize, fallbackSize)
      return ctx.getImageData(0, 0, fallbackSize, fallbackSize).data
    }
  }
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas')
    canvas.width = fallbackSize
    canvas.height = fallbackSize
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.drawImage(bitmap, 0, 0, fallbackSize, fallbackSize)
      return ctx.getImageData(0, 0, fallbackSize, fallbackSize).data
    }
  }
  return undefined
}
