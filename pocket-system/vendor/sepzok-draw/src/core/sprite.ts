import { resumeUserText, runAgent } from '../agent/loop.ts'
import type { DrawChatFn } from '../agent/llm.ts'
import { applyLocalSteps, planLocal, seedFromKind } from '../agent/planner.ts'
import { executeOp } from '../agent/tools.ts'
import { exportActorParts, exportPngBase64, exportSheet } from '../doc/export.ts'
import { emptyDoc, parseDrawDoc, setKind, setLevel, setName } from '../doc/ops.ts'
import { bytesToBase64 } from '../doc/png.ts'
import { rgbaToB64 } from '../doc/raster.ts'
import {
  DEFAULT_SIZE,
  MAX_SIZE,
  type DrawDoc,
  type DrawKind,
  type DrawLevel,
  type GeneratedImage,
  type SpriteResult,
} from '../doc/types.ts'

export type SpriteBuildInput = {
  prompt: string
  kind?: DrawKind
  size?: number
  level?: DrawLevel
  doc?: DrawDoc
  mode?: 'local' | 'llm'
  chat?: DrawChatFn
  attachPreview?: boolean
  generateImage?: (prompt: string, size: number) => Promise<GeneratedImage>
}

function assertKindReady(kind: DrawKind, level: DrawLevel) {
  if (level === 'paint') return
  if (kind === 'sheet' || kind === 'actor-parts') return
}

async function runUntilDone(
  prompt: string,
  doc: DrawDoc,
  chat: DrawChatFn,
  attachPreview: boolean,
  logs: string[],
): Promise<DrawDoc> {
  const runOnce = async (text: string, current: DrawDoc, resume: boolean) => {
    let exhausted = false
    const next = await runAgent({
      text,
      doc: current,
      chat,
      mode: 'llm',
      resume,
      attachPreview,
      onEvent: (e) => {
        if (e.kind === 'tool' || e.kind === 'assistant') logs.push(e.text)
        if (e.kind === 'error') throw new Error(e.text)
        if (e.kind === 'continue') exhausted = true
      },
    })
    return { next, exhausted }
  }
  const first = await runOnce(prompt, doc, false)
  if (!first.exhausted) return first.next
  const second = await runOnce(resumeUserText(prompt), first.next, true)
  if (second.exhausted) throw new Error('还没做完，请再说一次接着做')
  return second.next
}

function resultFrom(doc: DrawDoc, logs: string[]): SpriteResult {
  const pngBase64 = exportPngBase64(doc)
  const out: SpriteResult = { doc, pngBase64, kind: doc.kind, level: doc.level, logs }
  if (doc.kind === 'sheet') out.sheet = exportSheet(doc)
  if (doc.kind === 'actor-parts') out.parts = exportActorParts(doc)
  return out
}

export async function sprite_build(input: SpriteBuildInput): Promise<SpriteResult> {
  const prompt = input.prompt?.trim()
  if (!prompt) throw new Error('sprite_build: prompt 必填')
  const kind = input.kind || 'icon'
  const level = input.level || 'shape'
  const size = input.size ?? DEFAULT_SIZE
  if (size > MAX_SIZE) throw new Error(`边长不能超过 ${MAX_SIZE}`)
  assertKindReady(kind, level)

  let doc = input.doc ? parseDrawDoc(input.doc) : seedFromKind(kind, size)
  doc = setKind(setLevel(doc, level), kind)

  if (level === 'paint') {
    if (!input.generateImage) throw new Error('paint 需要图像生成，当前没有可用的出图模型。')
    const image = await input.generateImage(prompt, size)
    const rgbaB64 = image.rgba
      ? rgbaToB64(image.rgba)
      : image.pngBase64
        ? null
        : null
    if (!rgbaB64) {
      throw new Error('出图结果没有像素。请换模型或改用 shape。')
    }
    const placed = executeOp(doc, 'image_place', { rgbaB64, name: '生成' })
    let outDoc = setName(placed.doc, doc.name === '未命名' ? prompt.slice(0, 16) : doc.name)
    const logs = ['已写入生成图层']
    if (input.chat) {
      try {
        outDoc = await runUntilDone(prompt, outDoc, input.chat, Boolean(input.attachPreview), logs)
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        if (!/没有调用工具/.test(msg)) throw err
        logs.push('视觉回看未改图层')
      }
    }
    return resultFrom(outDoc, logs)
  }

  const mode = input.mode || (input.chat ? 'llm' : 'local')
  if (mode === 'llm') {
    if (!input.chat) throw new Error('问 AI 需要系统 AI。')
    const logs: string[] = []
    const next = await runUntilDone(prompt, doc, input.chat, false, logs)
    return resultFrom(next, logs)
  }

  const steps = planLocal(prompt, doc)
  if (!steps.length) {
    throw new Error(
      `本地口令没听懂（「${prompt.slice(0, 40)}」）。试试「圆形红图标」「16 格草砖」，或先连接系统 AI。`,
    )
  }
  const out = applyLocalSteps(doc, steps)
  return resultFrom(out.doc, out.logs)
}

export async function sprite_edit(
  input: SpriteBuildInput & { doc: DrawDoc },
): Promise<SpriteResult> {
  return sprite_build(input)
}

export function sprite_export(doc: DrawDoc): SpriteResult {
  return resultFrom(parseDrawDoc(doc), [])
}

export function emptySpriteDoc(kind?: DrawKind, size?: number): DrawDoc {
  return emptyDoc({ kind, width: size, height: size })
}

export function pngBytesToBase64(bytes: Uint8Array): string {
  return bytesToBase64(bytes)
}
