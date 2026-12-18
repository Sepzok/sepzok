declare module 'sepzok-draw/shell' {
  import type { ComponentType } from 'react'

  export type DrawHostChatMessage = {
    role: 'system' | 'user' | 'assistant' | 'tool'
    content:
      | string
      | Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }>
    name?: string
    tool_call_id?: string
    tool_calls?: Array<{
      id: string
      type: 'function'
      function: { name: string; arguments: string }
    }>
  }

  export type DrawHost = {
    kind: 'standalone' | 'pocket'
    onBack?: () => void
    chatCompletions?: (
      messages: DrawHostChatMessage[],
      tools: unknown[],
    ) => Promise<DrawHostChatMessage>
    llmReady?: boolean
    generateImage?: (
      prompt: string,
      size: number,
    ) => Promise<{ width: number; height: number; pngBase64?: string; rgba?: Uint8ClampedArray | number[] }>
    imageGenReady?: boolean
    visionReady?: boolean
    initialDoc?: unknown
    onDeliver?: (
      png: ArrayBuffer,
      doc: unknown,
      extras?: { sheet?: { png: ArrayBuffer; frames: unknown }; parts?: Array<{ name: string; png: ArrayBuffer }> },
    ) => Promise<void>
  }

  export const DrawShell: ComponentType<{ host: DrawHost }>
}

declare module 'sepzok-draw/core' {
  export type DrawDoc = {
    format: 'sepzok-draw'
    version: number
    name: string
    width: number
    height: number
    kind?: 'icon' | 'tile' | 'sprite' | 'sheet' | 'actor-parts'
    level?: 'shape' | 'paint'
    layers: unknown[]
  }

  export type SpriteResult = {
    doc: DrawDoc
    pngBase64: string
    kind: DrawDoc['kind']
    level: DrawDoc['level']
    logs: string[]
    parts?: Array<{ name: string; pngBase64: string }>
    sheet?: { pngBase64: string; frames: unknown[] }
  }

  export function sprite_build(input: {
    prompt: string
    kind?: DrawDoc['kind']
    size?: number
    level?: DrawDoc['level']
    doc?: DrawDoc
    mode?: 'local' | 'llm'
    chat?: (messages: unknown[], tools: unknown[]) => Promise<unknown>
    attachPreview?: boolean
    generateImage?: (
      prompt: string,
      size: number,
    ) => Promise<{ width: number; height: number; pngBase64?: string; rgba?: Uint8ClampedArray | number[] }>
  }): Promise<SpriteResult>

  export function sprite_edit(input: {
    prompt: string
    doc: DrawDoc
    kind?: DrawDoc['kind']
    size?: number
    level?: DrawDoc['level']
    mode?: 'local' | 'llm'
    chat?: (messages: unknown[], tools: unknown[]) => Promise<unknown>
    attachPreview?: boolean
    generateImage?: (
      prompt: string,
      size: number,
    ) => Promise<{ width: number; height: number; pngBase64?: string; rgba?: Uint8ClampedArray | number[] }>
  }): Promise<SpriteResult>

  export function sprite_export(doc: DrawDoc): SpriteResult
  export function emptyDoc(input?: {
    name?: string
    width?: number
    height?: number
    kind?: DrawDoc['kind']
    level?: DrawDoc['level']
  }): DrawDoc
  export function parseDrawDoc(raw: unknown): DrawDoc
  export function serializeDoc(doc: DrawDoc): string
  export function exportPngBase64(doc: DrawDoc): string
  export function exportSheet(doc: DrawDoc): { pngBase64: string; frames: unknown[] }
  export function exportActorParts(doc: DrawDoc): Array<{ name: string; pngBase64: string }>
}

declare module 'sepzok-draw/styles' {}
