const SENSITIVE = /token|password|authorization|secret|api[_-]?key/i
const MAX_LLM_CHARS = 64_000

export function sanitizeForLlm(value: unknown, depth = 0): unknown {
  if (depth > 8) return '[TRUNCATED]'
  if (value == null) return value
  if (typeof value === 'string') {
    if (value.length > MAX_LLM_CHARS) {
      return `${value.slice(0, MAX_LLM_CHARS)}…[truncated]`
    }
    return value
  }
  if (Array.isArray(value)) {
    return value.slice(0, 50).map((v) => sanitizeForLlm(v, depth + 1))
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE.test(k)) out[k] = '[REDACTED]'
      else out[k] = sanitizeForLlm(v, depth + 1)
    }
    return out
  }
  return value
}

export function formatCapabilityResultForAgent(result: unknown): string {
  const safe = sanitizeForLlm(result)
  const text = typeof safe === 'string' ? safe : JSON.stringify(safe, null, 2)
  if (text.length > MAX_LLM_CHARS) {
    return `${text.slice(0, MAX_LLM_CHARS)}\n…[truncated for LLM context]`
  }
  return text
}
