import { READ_FILE_MAX_CHARS } from '../contextBudget.ts'

export const EMPTY_WORKSPACE_PATH_HINT =
  '空路径。请先 list_files，再传入已有相对路径（如 index.html）。'

export const WRITE_FILE_MISSING_BODY =
  '缺少文件正文。write_file 必须带 contents。不要传 chars（那是历史占位字数，不是正文）。请把全文放在 contents。'

export const WRITE_FILE_BODY_NOT_TEXT =
  'contents 必须是文件正文文本。不要传对象或数字；分行请用字符串数组。'

export const EDIT_FILE_MISSING_PAIR =
  '缺少要替换的原文。edit_file 必须带 old_string 与 new_string。不要传 old_chars / new_chars（那是历史占位字数，不是原文）。请先 read_file，再把文件里的原文原样放入 old_string。'

export const FILE_TOOL_COMPRESSED_NOTE =
  '正文已从对话历史压缩，不是文件原文。不要抄 _note / _compressed。请 read_file 后再用真实 old_string 或 contents。'

export const FILE_TOOL_OMITTED_STUB =
  '这是历史压缩标记，不是文件原文。请先 read_file，再把读到的原文放入 old_string / contents，不要抄 _note 或 [omitted … chars]。'

/** Old in-flight history stub. Keep detecting; do not emit in new slim. */
export function omittedFileToolStub(chars: number): string {
  return `[omitted ${Math.max(0, Math.floor(chars))} chars — re-read and pass verbatim]`
}

export function isFileToolOmittedStub(text: string): boolean {
  const t = text.trim()
  if (/^\[omitted \d+ chars/.test(t)) return true
  return t.includes('已从对话历史压缩')
}

/**
 * Path + marker only. Not for LLM request history — the next turn copies
 * that stub as file text. Heap sample and stub-shape tests only.
 * Android StudioAgentTools.slimFileToolArgumentsForLlm must stay in sync.
 */
export function slimFileToolArgumentsForLlm(
  name: string,
  argumentsJson: string,
): string {
  if (name !== 'write_file' && name !== 'edit_file') return argumentsJson
  const trimmed = argumentsJson.trim()
  if (!trimmed) return argumentsJson
  let parsed: Record<string, unknown> = {}
  try {
    parsed = parseFileToolArgs(trimmed)
  } catch {
    parsed = {}
  }
  const path = workspacePathFromArgs(parsed)
  const out: Record<string, unknown> = {}
  if (path) out.path = path
  const omitted =
    name === 'edit_file'
      ? Boolean(workspaceEditPairFromArgs(parsed))
      : workspaceFileBodyFromArgs(parsed) !== null
  if (omitted) {
    out._compressed = true
    out._note = FILE_TOOL_COMPRESSED_NOTE
  }
  return JSON.stringify(out)
}

/** Schema field first; then aliases models actually send. */
const WORKSPACE_PATH_KEYS = [
  'path',
  'file',
  'filename',
  'filepath',
  'file_path',
] as const

const GREP_QUERY_KEYS = ['query', 'pattern'] as const

/** Schema field first; then aliases models actually send. */
const FILE_BODY_KEYS = ['contents', 'content', 'text', 'body'] as const
const EDIT_OLD_KEYS = ['old_string', 'old_text'] as const
const EDIT_NEW_KEYS = ['new_string', 'new_text'] as const

function trimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function recordFromUnknown(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

/**
 * One resolver for workspace file tools. Does not invent a path from the
 * workspace when the model omitted it.
 * Android StudioAgentTools.workspacePathFromArgs must stay in sync.
 */
export function workspacePathFromArgs(args: unknown): string {
  if (typeof args === 'string') {
    const trimmed = args.trim()
    if (!trimmed) return ''
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        return workspacePathFromArgs(JSON.parse(trimmed))
      } catch {
        return ''
      }
    }
    return trimmed
  }
  const rec = recordFromUnknown(args)
  if (!rec) return ''
  for (const key of WORKSPACE_PATH_KEYS) {
    const value = trimmedString(rec[key])
    if (value) return value
  }
  const nested = rec.arguments ?? rec.parameters
  if (nested != null && nested !== args) {
    return workspacePathFromArgs(nested)
  }
  return ''
}

export function workspaceQueryFromArgs(args: unknown): string {
  const rec = recordFromUnknown(args)
  if (!rec) return trimmedString(args)
  for (const key of GREP_QUERY_KEYS) {
    const value = trimmedString(rec[key])
    if (value) return value
  }
  return ''
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

function coerceTextField(
  value: unknown,
  options?: { allowEmpty?: boolean },
): string | null {
  const allowEmpty = options?.allowEmpty === true
  if (typeof value === 'string') {
    return value.length > 0 || allowEmpty ? value : null
  }
  if (isStringArray(value)) {
    const joined = value.join('\n')
    return joined.length > 0 || allowEmpty ? joined : null
  }
  return null
}

function firstStringField(
  rec: Record<string, unknown>,
  keys: readonly string[],
  options?: { allowEmpty?: boolean },
): string | null {
  for (const key of keys) {
    if (!(key in rec) || rec[key] == null) continue
    const text = coerceTextField(rec[key], options)
    if (text !== null) return text
  }
  return null
}

/** contents 在但不是文本时，不要说成「缺少参数」。 */
export function fileBodyWrongTypeReason(args: unknown): string | null {
  const rec =
    typeof args === 'string' && args.trim().startsWith('{')
      ? recordFromUnknown(
          (() => {
            try {
              return JSON.parse(args)
            } catch {
              return null
            }
          })(),
        )
      : recordFromUnknown(args)
  if (!rec) return null
  for (const key of FILE_BODY_KEYS) {
    if (!(key in rec) || rec[key] == null) continue
    if (coerceTextField(rec[key], { allowEmpty: true }) !== null) return null
    return WRITE_FILE_BODY_NOT_TEXT
  }
  return null
}

/**
 * File body for write_file. Does not treat numeric `chars` as text.
 * Android StudioAgentTools.workspaceFileBodyFromArgs must stay in sync.
 */
export function workspaceFileBodyFromArgs(args: unknown): string | null {
  if (typeof args === 'string') {
    const trimmed = args.trim()
    if (!trimmed) return null
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        return workspaceFileBodyFromArgs(JSON.parse(trimmed))
      } catch {
        return null
      }
    }
    return null
  }
  const rec = recordFromUnknown(args)
  if (!rec) return null
  const direct = firstStringField(rec, FILE_BODY_KEYS)
  if (direct !== null) return direct
  const nested = rec.arguments ?? rec.parameters
  if (nested != null && nested !== args) {
    return workspaceFileBodyFromArgs(nested)
  }
  return null
}

/**
 * Replacement pair for edit_file. Android execEdit must stay in sync.
 */
export function workspaceEditPairFromArgs(
  args: unknown,
): { oldText: string; newText: string } | null {
  const rec =
    typeof args === 'string' && args.trim().startsWith('{')
      ? recordFromUnknown(
          (() => {
            try {
              return JSON.parse(args)
            } catch {
              return null
            }
          })(),
        )
      : recordFromUnknown(args)
  if (!rec) return null
  const oldText = firstStringField(rec, EDIT_OLD_KEYS)
  const newText = firstStringField(rec, EDIT_NEW_KEYS, { allowEmpty: true })
  if (oldText === null || newText === null) return null
  return { oldText, newText }
}

/** File tools: object args, a JSON string path, or a bare relative path. */
export function parseFileToolArgs(raw: string): Record<string, unknown> {
  const trimmed = (raw || '').trim()
  if (!trimmed) return {}
  try {
    const value = JSON.parse(trimmed) as unknown
    if (typeof value === 'string') {
      const inner = value.trim()
      if (inner.startsWith('{') || inner.startsWith('[')) {
        try {
          const nested = JSON.parse(inner) as unknown
          const rec = recordFromUnknown(nested)
          if (rec) return rec
        } catch {
          /* bare path that happens to look like JSON */
        }
      }
      return inner ? { path: inner } : {}
    }
    const rec = recordFromUnknown(value)
    return rec ?? {}
  } catch {
    if (workspacePathFromArgs(trimmed)) return { path: trimmed }
    throw new Error(`工具参数不是合法 JSON：${trimmed.slice(0, 120)}`)
  }
}

export function invalidWorkspacePathReason(path: unknown): string | null {
  if (typeof path !== 'string' || !path.trim()) {
    return `path 不能为空。${EMPTY_WORKSPACE_PATH_HINT}`
  }
  return null
}

export function cleanPath(path: string): string {
  const empty = invalidWorkspacePathReason(path)
  if (empty) {
    throw new Error(`非法路径：${EMPTY_WORKSPACE_PATH_HINT}`)
  }
  const p = path.trim().replace(/^\.\//, '').replace(/^\/+/, '')
  if (!p || p.includes('..') || p.includes('\\')) {
    throw new Error(`非法路径：${path}`)
  }
  return p
}

/** 分页读文件并加行号；供工具与单测共用。未指定 limit 时尽量读满 maxChars（默认 12k）。 */
export function formatFileRead(
  path: string,
  content: string,
  options?: { offset?: number; limit?: number; maxChars?: number },
): string {
  const maxChars = options?.maxChars ?? READ_FILE_MAX_CHARS
  if (content.startsWith('/* sepzap-asset-kit:')) {
    return [
      `// 文件 ${path} · 官方素材包桩 · ${content.length} 字符`,
      '// [asset-kit stub · 预览走托管脚本。勿通读、勿 write_file 该路径]',
    ].join('\n')
  }
  if (content.startsWith('/* sepzap-external-bin:')) {
    return [
      `// 文件 ${path} · 官方或外置资源 · ${content.length} 字符`,
      '// [stub · 勿通读]',
    ].join('\n')
  }
  if (content.startsWith('data:')) {
    const comma = content.indexOf(',')
    const meta = comma > 0 ? content.slice(0, Math.min(comma, 64)) : 'data:'
    return [
      `// 文件 ${path} · 共 1 行 · ${content.length} 字符`,
      `// [inline data URL · ${meta} · 请勿通读。用 list_files 看体积；不要再 read_file offset 续读整段]`,
    ].join('\n')
  }
  const allLines = content.split('\n')
  const totalLines = allLines.length
  const explicitLimit = options?.limit

  const start = Math.max(1, options?.offset ?? 1)
  if (start > totalLines) {
    return `// 文件 ${path} · 共 ${totalLines} 行 · ${content.length} 字符\n// [offset=${start} 超出文件末尾]`
  }
  const maxLines = explicitLimit ?? totalLines - start + 1
  const endExclusive = Math.min(totalLines, start - 1 + Math.max(1, maxLines))

  const numbered: string[] = []
  let chars = 0
  let lastLine = start - 1
  let midLineTruncated = false
  for (let i = start - 1; i < endExclusive; i++) {
    const raw = allLines[i]
    const prefix = `${i + 1}|`
    const sep = numbered.length ? 1 : 0
    const fullLen = sep + prefix.length + raw.length
    if (chars + fullLen > maxChars) {
      const room = maxChars - chars - sep - prefix.length
      if (numbered.length === 0 && room > 0) {
        numbered.push(prefix + raw.slice(0, room))
        lastLine = i + 1
        midLineTruncated = true
      }
      break
    }
    numbered.push(prefix + raw)
    chars += fullLen
    lastLine = i + 1
  }

  const header = `// 文件 ${path} · 共 ${totalLines} 行 · ${content.length} 字符 · 本次 ${start}–${lastLine} 行`
  const parts = [header, ...numbered]
  if (midLineTruncated) {
    parts.push(
      '// [truncated: 单行过长，已截到字符上限。不要为通读再 offset；请用 grep_file]',
    )
  } else if (lastLine < endExclusive || lastLine < totalLines) {
    const nextOffset = lastLine + 1
    const continueHint =
      explicitLimit != null
        ? `read_file path="${path}" offset=${nextOffset} limit=${explicitLimit}`
        : `read_file path="${path}" offset=${nextOffset}`
    parts.push(`// [truncated: 还有内容未返回，${continueHint}]`)
  }
  return parts.join('\n')
}
