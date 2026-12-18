import type { AppUpdateCheckResult } from './types.ts'

export type AppUpdatePromptKind = 'available' | 'upToDate'

export interface AppUpdatePromptPayload {
  kind: AppUpdatePromptKind
  result: AppUpdateCheckResult
}

type Listener = (payload: AppUpdatePromptPayload | null) => void

let current: AppUpdatePromptPayload | null = null
const listeners = new Set<Listener>()

function emit(): void {
  for (const listener of listeners) {
    try {
      listener(current)
    } catch (err) {
      console.error('[appUpdate] prompt listener failed', err)
    }
  }
}

export function showAppUpdatePrompt(payload: AppUpdatePromptPayload): void {
  current = payload
  emit()
}

export function dismissAppUpdatePrompt(): void {
  if (!current) return
  current = null
  emit()
}

export function getAppUpdatePrompt(): AppUpdatePromptPayload | null {
  return current
}

export function subscribeAppUpdatePrompt(listener: Listener): () => void {
  listeners.add(listener)
  listener(current)
  return () => {
    listeners.delete(listener)
  }
}
