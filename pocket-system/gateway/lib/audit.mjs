const SENSITIVE = /token|password|authorization|secret|api[_-]?key/i

export function redactValue(key, value) {
  if (typeof key === 'string' && SENSITIVE.test(key)) {
    return '[REDACTED]'
  }
  if (typeof value === 'string' && value.length > 80 && /^[A-Za-z0-9._-]+$/.test(value)) {
    return '[REDACTED]'
  }
  return value
}

export function redactObject(obj, depth = 0) {
  if (depth > 6) return '[TRUNCATED]'
  if (obj == null || typeof obj !== 'object') return obj
  if (Array.isArray(obj)) {
    return obj.slice(0, 20).map((v) => redactObject(v, depth + 1))
  }
  const out = {}
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === 'string' && SENSITIVE.test(k)) {
      out[k] = '[REDACTED]'
    } else if (typeof v === 'object' && v !== null) {
      out[k] = redactObject(v, depth + 1)
    } else {
      out[k] = redactValue(k, v)
    }
  }
  return out
}

export async function appendAudit(entry) {
  const { appendFile } = await import('node:fs/promises')
  const { AUDIT_PATH } = await import('./config.mjs')
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    ...redactObject(entry),
  })
  await appendFile(AUDIT_PATH, `${line}\n`, 'utf8')
}

export async function readAuditTail(limit = 200) {
  const { readFile } = await import('node:fs/promises')
  const { AUDIT_PATH } = await import('./config.mjs')
  try {
    const raw = await readFile(AUDIT_PATH, 'utf8')
    const lines = raw.trim().split('\n').filter(Boolean)
    return lines.slice(-limit).map((line) => JSON.parse(line))
  } catch {
    return []
  }
}

export async function exportAudit() {
  const { readFile } = await import('node:fs/promises')
  const { AUDIT_PATH } = await import('./config.mjs')
  try {
    return await readFile(AUDIT_PATH, 'utf8')
  } catch {
    return ''
  }
}
