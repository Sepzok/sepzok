import type { DrawChatFn } from '../agent/llm.ts'
import type { DrawDoc, GeneratedImage } from '../doc/types.ts'

export interface DrawHost {
  kind: 'standalone' | 'pocket'
  onBack?: () => void
  chatCompletions?: DrawChatFn
  llmReady?: boolean
  generateImage?: (prompt: string, size: number) => Promise<GeneratedImage>
  imageGenReady?: boolean
  visionReady?: boolean
  initialDoc?: DrawDoc
  onDeliver?: (
    png: ArrayBuffer,
    doc: DrawDoc,
    extras?: { sheet?: { png: ArrayBuffer; frames: unknown }; parts?: Array<{ name: string; png: ArrayBuffer }> },
  ) => Promise<void>
}

export type { DrawChatFn, DrawChatMessage } from '../agent/llm.ts'
