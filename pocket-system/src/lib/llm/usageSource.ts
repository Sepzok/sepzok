export type UsageSource = { kind: 'assistant' | 'studio' } | {
  kind: 'foreground' | 'background'
  appId: string
  templateId?: string
}

export function runtimeSource(appId: string, preview: boolean, active: boolean, templateId?: string): UsageSource {
  if (preview) return { kind: 'studio' }
  return { kind: active ? 'foreground' : 'background', appId, templateId }
}

// Only the official transport serializes this hint. Raw app ids stay on device.
export async function usageHeader(source: UsageSource): Promise<string> {
  if (!('appId' in source) || !source.appId || !globalThis.crypto?.subtle) return source.kind
  const examples = new Map([['sepzok-ledger', 'ledger'], ['journal-sticker', 'journal'], ['english-practice', 'english']])
  const example = examples.get(source.templateId ?? '')
  try {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('usage-v1/' + source.appId))
    const key = Array.from(new Uint8Array(bytes, 0, 16), b => b.toString(16).padStart(2, '0')).join('')
    return source.kind + '.' + key + (example ? '.' + example : '')
  } catch {
    return source.kind
  }
}
