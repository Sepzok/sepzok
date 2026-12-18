import type { DrawDoc, SpriteResult } from 'sepzok-draw/core'
import type { ApiSettings } from '../../types'
import { loadSettings } from '../settings.ts'
import { assertDrawGranted } from './grant.ts'
import { isDrawHostLlmReady, runDrawHostChat } from './hostLlm.ts'
import { generateHostImage } from '../llm/imageGeneration.ts'
import { providerSupportsVision } from '../llm/visionCapability.ts'

export type DrawSpriteMode = 'local' | 'llm'

export function resolveDrawSpriteMode(
  settings: ApiSettings = loadSettings(),
): DrawSpriteMode {
  return isDrawHostLlmReady(settings) ? 'llm' : 'local'
}

export function pngDataUrl(pngBase64: string): string {
  return `data:image/png;base64,${pngBase64}`
}

export function summarizeDrawDoc(doc: DrawDoc | undefined): {
  name: string
  width: number
  height: number
  layerCount: number
  kind?: string
} {
  return {
    name: typeof doc?.name === 'string' ? doc.name : '',
    width: typeof doc?.width === 'number' ? doc.width : 0,
    height: typeof doc?.height === 'number' ? doc.height : 0,
    layerCount: Array.isArray(doc?.layers) ? doc.layers.length : 0,
    kind: doc?.kind,
  }
}

async function runDrawSprite(
  kind: 'build' | 'edit',
  input: {
    prompt: string
    doc?: DrawDoc
    kind?: DrawDoc['kind']
    size?: number
    level?: DrawDoc['level']
    mode?: DrawSpriteMode
  },
): Promise<SpriteResult> {
  assertDrawGranted()
  const settings = loadSettings()
  const mode = input.mode || resolveDrawSpriteMode(settings)
  const { sprite_build, sprite_edit } = await import('sepzok-draw/core')
  const fn = kind === 'edit' ? sprite_edit : sprite_build
  if (kind === 'edit' && !input.doc) {
    throw new Error('sprite_edit 需要上一轮画稿。请先 sprite_build。')
  }
  const chat = isDrawHostLlmReady(settings)
    ? (messages: unknown[], tools: unknown[]) =>
        runDrawHostChat(settings, messages as never, tools)
    : undefined
  const generateImage = input.level === 'paint'
    ? (prompt: string, size: number) => generateHostImage(settings, prompt, size)
    : undefined
  const result = await fn({
    prompt: input.prompt,
    doc: input.doc,
    kind: input.kind,
    size: input.size,
    level: input.level,
    mode: input.level === 'paint' ? 'local' : mode,
    chat,
    attachPreview: Boolean(chat) && providerSupportsVision(settings),
    generateImage,
  })
  if (!result.pngBase64) {
    throw new Error(`画素材生成失败，未得到可用图（「${input.prompt.trim().slice(0, 40)}」）。`)
  }
  return result
}

export function runSpriteBuild(input: {
  prompt: string
  kind?: DrawDoc['kind']
  size?: number
  level?: DrawDoc['level']
  doc?: DrawDoc
}): Promise<SpriteResult> {
  return runDrawSprite('build', input)
}

export function runSpriteEdit(input: {
  prompt: string
  doc: DrawDoc
  kind?: DrawDoc['kind']
  size?: number
  level?: DrawDoc['level']
}): Promise<SpriteResult> {
  return runDrawSprite('edit', input)
}
