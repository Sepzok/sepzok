import { t } from '../i18n/runtime.ts'

/** In-flight official / OpenAI stream text for Studio bubble. Not persisted. */

/** Shown from a silent stall until the next streamed token. */
export const STUDIO_AGENT_WAIT_LIVE_KEY = 'studio.hud.plain.thinking'

export function studioAgentWaitLiveText(
  tr: (key: string) => string = t,
): string {
  return tr(STUDIO_AGENT_WAIT_LIVE_KEY)
}

export type AgentLlmLiveKind = 'thinking' | 'text' | ''

let preview = ''
let previewKind: AgentLlmLiveKind = ''
const listeners = new Set<() => void>()
let notifyFrame = 0

function notify(): void {
  for (const listener of listeners) listener()
}

function notifySoon(): void {
  if (typeof requestAnimationFrame !== 'function') {
    notify()
    return
  }
  if (notifyFrame) return
  notifyFrame = requestAnimationFrame(() => {
    notifyFrame = 0
    notify()
  })
}

export function getAgentLlmLivePreview(): string {
  return preview
}

export function getAgentLlmLiveKind(): AgentLlmLiveKind {
  return previewKind
}

export function setAgentLlmLivePreview(
  text: string,
  kind: AgentLlmLiveKind = '',
): void {
  const next = text.trim()
  const nextKind = next ? kind : ''
  if (preview === next && previewKind === nextKind) return
  preview = next
  previewKind = nextKind
  notifySoon()
}

export function subscribeAgentLlmLivePreview(onChange: () => void): () => void {
  listeners.add(onChange)
  return () => {
    listeners.delete(onChange)
  }
}
