import type { MessageContent } from '../llm/messageContent.ts'

export type IdeaComplete = (opts: {
  messages: { role: 'system' | 'user'; content: MessageContent }[]
  signal?: AbortSignal
  temperature?: number
  /** Studio create-session app id for product remix cassette routing. */
  appId?: string
}) => Promise<string>