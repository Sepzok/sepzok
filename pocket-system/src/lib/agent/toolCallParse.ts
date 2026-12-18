import { t } from '../i18n/runtime.ts'

export type RecoveredWriteFile = {
  path: string
  content: string
}

export type LengthTruncateResolution = {
  toolCalls: Array<{
    id: string
    type: 'function'
    function: { name: string; arguments: string }
  }>
  intactCount: number
  recoveredCount: number
  recoveredPaths: string[]
  recoveredIds: string[]
}

/** True when tool call has a name and JSON-parseable arguments (safe to execute). */
export function isSalvageableToolCall(tc: {
  id?: string
  function?: { name?: string; arguments?: string }
}): boolean {
  const name = tc.function?.name?.trim()
  if (!name) return false
  const raw = tc.function?.arguments
  if (raw === undefined || raw === null) return true
  if (typeof raw !== 'string') return false
  try {
    JSON.parse(raw || '{}')
    return true
  } catch {
    return false
  }
}

function unescapeJsonFragment(escaped: string): string {
  let out = ''
  for (let i = 0; i < escaped.length; i++) {
    const ch = escaped[i]
    if (ch !== '\\') {
      out += ch
      continue
    }
    if (i + 1 >= escaped.length) break
    const n = escaped[i + 1]
    if (n === 'u') {
      const hex = escaped.slice(i + 2, i + 6)
      if (hex.length === 4 && /^[0-9a-fA-F]{4}$/.test(hex)) {
        out += String.fromCharCode(parseInt(hex, 16))
        i += 5
        continue
      }
      break
    }
    const map: Record<string, string> = {
      n: '\n',
      r: '\r',
      t: '\t',
      b: '\b',
      f: '\f',
      '"': '"',
      '\\': '\\',
      '/': '/',
    }
    out += map[n] ?? n
    i += 1
  }
  return out
}

function readJsonStringBody(
  src: string,
  start: number,
): { text: string; closed: boolean } {
  let out = ''
  let i = start
  while (i < src.length) {
    const ch = src[i]
    if (ch === '\\') {
      if (i + 1 >= src.length) return { text: out, closed: false }
      const n = src[i + 1]
      if (n === 'u') {
        const hex = src.slice(i + 2, i + 6)
        if (hex.length === 4 && /^[0-9a-fA-F]{4}$/.test(hex)) {
          out += String.fromCharCode(parseInt(hex, 16))
          i += 6
          continue
        }
        return { text: out, closed: false }
      }
      const map: Record<string, string> = {
        n: '\n',
        r: '\r',
        t: '\t',
        b: '\b',
        f: '\f',
        '"': '"',
        '\\': '\\',
        '/': '/',
      }
      out += map[n] ?? n
      i += 2
      continue
    }
    if (ch === '"') return { text: out, closed: true }
    out += ch
    i += 1
  }
  return { text: out, closed: false }
}

/**
 * Best-effort recover of a truncated write_file arguments blob.
 * Typical shape: `{"path":"main.js","content":"function foo() {\\n`
 */
export function recoverTruncatedWriteFile(raw: string): RecoveredWriteFile | null {
  if (!raw || typeof raw !== 'string') return null
  const pathMatch =
    /"(?:path|file|filename|filepath|file_path)"\s*:\s*"((?:\\.|[^"\\])*)"/.exec(
      raw,
    )
  if (!pathMatch) return null
  const path = unescapeJsonFragment(pathMatch[1]).trim()
  if (!path) return null

  const keyMatch = /"(?:contents|content|text|body)"\s*:\s*"/.exec(raw)
  if (!keyMatch) return null
  const start = keyMatch.index + keyMatch[0].length
  const { text } = readJsonStringBody(raw, start)
  if (!text) return null
  return { path, content: text }
}

function asToolCall(
  id: string,
  name: string,
  args: string,
): LengthTruncateResolution['toolCalls'][number] {
  return {
    id,
    type: 'function',
    function: { name, arguments: args },
  }
}

/**
 * Rewrite truncated write_file calls in place. Never drops other tools.
 * Use when finish_reason is tool_calls (or anything else) but arguments were cut.
 */
export function recoverWriteFileToolCalls<
  T extends {
    id?: string
    function?: { name?: string; arguments?: string }
  },
>(raw: T[]): {
  toolCalls: T[]
  recoveredIds: string[]
  recoveredPaths: string[]
} {
  const recoveredIds: string[] = []
  const recoveredPaths: string[] = []
  const toolCalls = raw.map((tc, i) => {
    const name = tc.function?.name?.trim() || ''
    const args = tc.function?.arguments
    if (name !== 'write_file' || typeof args !== 'string') return tc
    if (isSalvageableToolCall(tc)) return tc
    const recovered = recoverTruncatedWriteFile(args)
    if (!recovered) return tc
    const id = (tc.id || '').trim() || `recovered-${i + 1}`
    recoveredIds.push(id)
    recoveredPaths.push(recovered.path)
    return {
      ...tc,
      id,
      function: {
        ...tc.function,
        name,
        arguments: JSON.stringify({
          path: recovered.path,
          contents: recovered.content,
        }),
      },
    }
  })
  return { toolCalls, recoveredIds, recoveredPaths }
}

/** Keep intact tool calls; rewrite truncated write_file into a partial write. */
export function resolveLengthTruncateToolCalls(
  raw: Array<{
    id?: string
    type?: string
    function?: { name?: string; arguments?: string }
  }>,
): LengthTruncateResolution {
  const toolCalls: LengthTruncateResolution['toolCalls'] = []
  const recoveredPaths: string[] = []
  const recoveredIds: string[] = []
  let intactCount = 0
  let recoveredCount = 0

  for (let i = 0; i < raw.length; i++) {
    const tc = raw[i]
    const name = tc.function?.name?.trim() || ''
    const args = tc.function?.arguments
    const id = (tc.id || '').trim() || `recovered-${i + 1}`

    if (isSalvageableToolCall(tc) && name) {
      intactCount += 1
      toolCalls.push(
        asToolCall(id, name, typeof args === 'string' ? args : '{}'),
      )
      continue
    }

    if (name !== 'write_file' || typeof args !== 'string') continue
    const recovered = recoverTruncatedWriteFile(args)
    if (!recovered) continue
    recoveredCount += 1
    recoveredPaths.push(recovered.path)
    recoveredIds.push(id)
    toolCalls.push(
      asToolCall(
        id,
        'write_file',
        JSON.stringify({
          path: recovered.path,
          contents: recovered.content,
        }),
      ),
    )
  }

  return { toolCalls, intactCount, recoveredCount, recoveredPaths, recoveredIds }
}

export function lengthTruncateUserHint(recoveredPaths?: string[]): string {
  const paths = (recoveredPaths || []).filter(Boolean)
  if (paths.length) {
    return t('studio.loop.lengthTruncateHintRecovered', {
      paths: paths.join(', '),
    })
  }
  return t('studio.loop.lengthTruncateHint')
}

export function lengthTruncateError(): string {
  return t('studio.loop.lengthTruncateError')
}
