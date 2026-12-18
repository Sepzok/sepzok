/** Relative paths under the durable tree root. Reject traversal and empty segments. */

export function assertSafeRelPath(rel: string): string {
  const n = String(rel || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\/+$/, '')
  if (!n) throw new Error('invalid durable path')
  const parts = n.split('/')
  for (const part of parts) {
    if (!part || part === '.' || part === '..' || part.includes('\0')) {
      throw new Error('invalid durable path')
    }
  }
  return n
}

export function joinRel(...parts: string[]): string {
  return assertSafeRelPath(parts.filter(Boolean).join('/'))
}

export function parentRel(rel: string): string | null {
  const n = assertSafeRelPath(rel)
  const i = n.lastIndexOf('/')
  if (i <= 0) return null
  return n.slice(0, i)
}
