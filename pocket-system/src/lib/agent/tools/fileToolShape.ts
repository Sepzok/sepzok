import { getLocale } from '../../i18n/runtime.ts'
import type { Locale } from '../../i18n/types.ts'
import { isEnglishAgentLocale } from '../agentLocale.ts'
import {
  FILE_TOOL_COMPRESSED_NOTE,
  formatFileRead,
  isFileToolOmittedStub,
  parseFileToolArgs,
  workspaceEditPairFromArgs,
  workspaceFileBodyFromArgs,
  workspacePathFromArgs,
} from './paths.ts'
import { receiptWrote } from './toolReceipt.ts'

export const EMPTY_WRITE_STREAK_LIMIT = 5
export const EMPTY_WRITE_STREAK_REMIND_AT = [2, 4] as const

export const EMPTY_WRITE_REJECT_KINDS = [
  'missing_contents',
  'missing_pair',
  'empty_contents',
  'chars_only',
  'compressed_stub',
] as const

export type EmptyWriteRejectKind = (typeof EMPTY_WRITE_REJECT_KINDS)[number]

export type WriteFileRejectKind = EmptyWriteRejectKind | 'stripped' | 'invalid_json'

const FILE_BODY_KEYS = ['contents', 'content', 'text', 'body'] as const

export type FileToolArgShape = {
  keys: string[]
  path: string
  hasBodyKey: boolean
  bodyEmpty: boolean
  bodyText: string | null
  charsOnly: boolean
  compressedStub: boolean
  looksStripped: boolean
  rejectKind: WriteFileRejectKind | null
}

function en(locale?: Locale): boolean {
  return isEnglishAgentLocale(locale ?? getLocale())
}

function recordFromUnknown(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function parseArgsRecord(args: unknown): Record<string, unknown> {
  if (typeof args === 'string') {
    try {
      return parseFileToolArgs(args)
    } catch {
      return {}
    }
  }
  return recordFromUnknown(args) ?? {}
}

function receivedKeys(rec: Record<string, unknown>): string[] {
  return Object.keys(rec).filter((key) => rec[key] != null)
}

function hasOwn(rec: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(rec, key) && rec[key] != null
}

function firstBodyRaw(rec: Record<string, unknown>): unknown {
  for (const key of FILE_BODY_KEYS) {
    if (hasOwn(rec, key)) return rec[key]
  }
  return undefined
}

function isBlankBody(value: unknown): boolean {
  if (typeof value === 'string') return !value.trim()
  if (Array.isArray(value) && value.every((item) => typeof item === 'string')) {
    return !value.join('\n').trim()
  }
  return false
}

function looksLikeCompressedStub(rec: Record<string, unknown>, body: unknown): boolean {
  if (rec._compressed === true) return true
  if (typeof rec._note === 'string' && rec._note.trim()) return true
  if (typeof rec._note === 'string' && rec._note.includes('已从对话历史压缩')) {
    return true
  }
  if (typeof rec._note === 'string' && rec._note.includes(FILE_TOOL_COMPRESSED_NOTE)) {
    return true
  }
  if (typeof body === 'string' && isFileToolOmittedStub(body)) return true
  return false
}

function looksLikeSlimFailLog(rec: Record<string, unknown>): boolean {
  if (!Array.isArray(rec.keys)) return false
  if (!Object.prototype.hasOwnProperty.call(rec, 'rejectKind')) return false
  return !FILE_BODY_KEYS.some((key) => rec[key] != null)
}

function slimFailLogFromRaw(raw: string): Record<string, unknown> | null {
  try {
    const rec = JSON.parse(raw) as unknown
    if (!rec || typeof rec !== 'object' || Array.isArray(rec)) return null
    const row = rec as Record<string, unknown>
    if (!looksLikeSlimFailLog(row)) return null
    const out: Record<string, unknown> = {
      keys: row.keys,
      rejectKind: row.rejectKind,
    }
    if (typeof row.path === 'string' && row.path.trim()) out.path = row.path
    return out
  } catch {
    return null
  }
}

function isInvalidWriteFileJson(args: unknown): boolean {
  if (typeof args !== 'string') return false
  const trimmed = args.trim()
  if (!trimmed) return false
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return false
  try {
    parseFileToolArgs(trimmed)
    return false
  } catch {
    return true
  }
}

export function inspectWriteFileArgs(args: unknown): FileToolArgShape {
  if (isInvalidWriteFileJson(args)) {
    return {
      keys: [],
      path: '',
      hasBodyKey: false,
      bodyEmpty: false,
      bodyText: null,
      charsOnly: false,
      compressedStub: false,
      looksStripped: false,
      rejectKind: 'invalid_json',
    }
  }
  const rec = parseArgsRecord(args)
  const keys = receivedKeys(rec)
  const path = workspacePathFromArgs(rec)
  const hasBodyKey = FILE_BODY_KEYS.some((key) => hasOwn(rec, key))
  const rawBody = firstBodyRaw(rec)
  const bodyEmpty = hasBodyKey && isBlankBody(rawBody)
  const bodyText = workspaceFileBodyFromArgs(rec)
  const hasChars = hasOwn(rec, 'chars')
  const compressedStub = looksLikeCompressedStub(rec, rawBody ?? bodyText)
  const looksStripped =
    compressedStub ||
    (keys.length > 0 &&
      keys.every((key) =>
        ['path', 'file', 'filename', 'filepath', 'file_path', '_compressed', '_note', 'chars'].includes(
          key,
        ),
      ) &&
      !hasBodyKey)
  let rejectKind: WriteFileRejectKind | null = null
  if (bodyText && isFileToolOmittedStub(bodyText)) {
    rejectKind = 'compressed_stub'
  } else if (hasBodyKey && bodyEmpty) {
    rejectKind = 'empty_contents'
  } else if (!hasBodyKey && compressedStub) {
    rejectKind = 'compressed_stub'
  } else if (!hasBodyKey && hasChars) {
    rejectKind = 'chars_only'
  } else if (!hasBodyKey) {
    rejectKind = 'missing_contents'
  }
  return {
    keys,
    path,
    hasBodyKey,
    bodyEmpty,
    bodyText,
    charsOnly: !hasBodyKey && hasChars,
    compressedStub,
    looksStripped,
    rejectKind,
  }
}

export function isEmptyWriteRejectKind(
  kind: string | null | undefined,
): kind is EmptyWriteRejectKind {
  return (
    kind === 'missing_contents' ||
    kind === 'missing_pair' ||
    kind === 'empty_contents' ||
    kind === 'chars_only' ||
    kind === 'compressed_stub'
  )
}

export type EditFileRejectKind = 'missing_pair' | 'chars_only' | 'compressed_stub'

export type EditFileArgShape = {
  keys: string[]
  path: string
  hasPair: boolean
  charsOnly: boolean
  compressedStub: boolean
  rejectKind: EditFileRejectKind | null
}

const EDIT_CHAR_KEYS = ['old_chars', 'new_chars'] as const

export function inspectEditFileArgs(args: unknown): EditFileArgShape {
  const rec = parseArgsRecord(args)
  const keys = receivedKeys(rec)
  const path = workspacePathFromArgs(rec)
  const pair = workspaceEditPairFromArgs(rec)
  const hasPair = Boolean(pair)
  const charsOnly =
    !hasPair && EDIT_CHAR_KEYS.some((key) => hasOwn(rec, key))
  const compressedStub =
    looksLikeCompressedStub(rec, pair?.oldText ?? pair?.newText) ||
    Boolean(
      pair &&
        (isFileToolOmittedStub(pair.oldText) || isFileToolOmittedStub(pair.newText)),
    )
  let rejectKind: EditFileRejectKind | null = null
  if (compressedStub) rejectKind = 'compressed_stub'
  else if (charsOnly) rejectKind = 'chars_only'
  else if (!hasPair) rejectKind = 'missing_pair'
  return { keys, path, hasPair, charsOnly, compressedStub, rejectKind }
}

/** write_file empty-body kinds; edit_file only stub / missing pair — not "old_text not found". */
export function emptyWriteStreakKind(
  name: string,
  args: unknown,
): EmptyWriteRejectKind | null {
  if (name === 'write_file') {
    const kind = inspectWriteFileArgs(args).rejectKind
    return isEmptyWriteRejectKind(kind) ? kind : null
  }
  if (name !== 'edit_file') return null
  const kind = inspectEditFileArgs(args).rejectKind
  return isEmptyWriteRejectKind(kind) ? kind : null
}

export function writeFileRejectKindFromResult(
  content: string,
): EmptyWriteRejectKind | null {
  const match = /rejectKind=([a-z_]+)/.exec(content)
  const kind = match?.[1]
  return isEmptyWriteRejectKind(kind) ? kind : null
}

function formatKeys(keys: string[], locale?: Locale): string {
  if (!keys.length) return en(locale) ? '(none)' : '（无）'
  return keys.join(', ')
}

const WRITE_EXPECTED_KEYS = 'path, contents'
const EDIT_EXPECTED_KEYS = 'path, old_string, new_string'

function expectedReceivedLine(
  expected: string,
  received: string,
  locale?: Locale,
): string {
  return en(locale)
    ? `expected: ${expected}. received: ${received}.`
    : `期望键：${expected}。本轮收到键：${received}。`
}

function executeNotStrippedLine(locale?: Locale): string {
  return en(locale)
    ? 'This execute used the arguments you just sent; contents were not stripped again before write.'
    : '执行未再剥 contents（本轮仍用你刚传来的参数，没有在写入前再剥正文）。'
}

function deleteFileHint(locale?: Locale): string {
  return en(locale)
    ? 'To remove a file, use the existing delete_file tool. Do not write an empty string.'
    : '要去掉文件用已有 delete_file，不要 write 空串。'
}

export function writeFileRejectMessage(
  shape: FileToolArgShape,
  locale?: Locale,
): string {
  const kind = shape.rejectKind || 'missing_contents'
  const keys = formatKeys(shape.keys, locale)
  const pair = expectedReceivedLine(WRITE_EXPECTED_KEYS, keys, locale)
  const stripped = executeNotStrippedLine(locale)
  const del = deleteFileHint(locale)
  if (en(locale)) {
    if (kind === 'empty_contents') {
      return `Refused empty write. rejectKind=empty_contents. ${pair} This is not a missing argument. ${del} ${stripped}`
    }
    if (kind === 'chars_only') {
      return `This is not an empty file and nothing was written. rejectKind=chars_only. ${pair} chars is a history placeholder count, not file text. Put the full text in contents. Do not pass chars on the next write_file. ${stripped}`
    }
    if (kind === 'compressed_stub' || kind === 'stripped') {
      return `This is not an empty file and nothing was written. rejectKind=${kind}. ${pair} Those marks are history compression, not file text. read_file, then send real contents. ${stripped}`
    }
    if (kind === 'invalid_json') {
      return `Tool arguments are not valid JSON (output was truncated). rejectKind=invalid_json. Split the file into smaller modules, or land a complete prefix then write_file append=true. Do not rewrite the whole file.`
    }
    return `Missing file body. rejectKind=missing_contents. ${pair} write_file needs contents. Do not pass chars. ${del} ${stripped}`
  }
  if (kind === 'empty_contents') {
    return `拒绝写入空文件。rejectKind=empty_contents。${pair}这不是缺少参数。${del} ${stripped}`
  }
  if (kind === 'chars_only') {
    return `这不是空文件，也没有写入。rejectKind=chars_only。${pair}chars 是历史占位字数，不是正文。请把全文放在 contents。不要传 chars。${stripped}`
  }
  if (kind === 'compressed_stub' || kind === 'stripped') {
    return `这不是空文件，也没有写入。rejectKind=${kind}。${pair}那是历史压缩标记，不是正文。请 read_file 后再写真实 contents。${stripped}`
  }
  if (kind === 'invalid_json') {
    return `工具参数不是合法 JSON（输出被截断）。rejectKind=invalid_json。请把文件拆成更小的模块，或先写能一次落地的前缀再 write_file append=true。不要整文件再写一遍。`
  }
  return `缺少文件正文。rejectKind=missing_contents。${pair}write_file 必须带 contents。不要传 chars。${del} ${stripped}`
}

export function editFileRejectMessage(
  shape: EditFileArgShape,
  locale?: Locale,
): string {
  const kind = shape.rejectKind || 'missing_pair'
  const keys = formatKeys(shape.keys, locale)
  const pair = expectedReceivedLine(EDIT_EXPECTED_KEYS, keys, locale)
  if (en(locale)) {
    if (kind === 'chars_only') {
      return `This is not an empty file and nothing was edited. rejectKind=chars_only. ${pair} old_chars / new_chars are history placeholder counts, not the original text. Put the exact file text in old_string and the replacement in new_string.`
    }
    if (kind === 'compressed_stub') {
      return `This is not an empty file and nothing was edited. rejectKind=compressed_stub. ${pair} Those marks are history compression, not the original text. read_file, then send real old_string and new_string.`
    }
    return `Missing the text to replace. rejectKind=missing_pair. ${pair} edit_file needs old_string and new_string. Do not pass old_chars / new_chars.`
  }
  if (kind === 'chars_only') {
    return `这不是空文件，也没有改写。rejectKind=chars_only。${pair}old_chars / new_chars 是历史占位字数，不是原文。请把原文放入 old_string，改后的文本放入 new_string。`
  }
  if (kind === 'compressed_stub') {
    return `这不是空文件，也没有改写。rejectKind=compressed_stub。${pair}那是历史压缩标记，不是原文。请 read_file 后再传真实 old_string 与 new_string。`
  }
  return `缺少要替换的原文。rejectKind=missing_pair。${pair}edit_file 必须带 old_string 与 new_string。不要传 old_chars / new_chars。请先 read_file，再把文件里的原文原样放入 old_string。`
}

/** write_file 回执回全文。不要套 read_file 的 12k；超长交给后续 contextBudget 老化压缩。 */
export const WRITE_FILE_RECEIPT_MAX_CHARS = Number.POSITIVE_INFINITY

export function writeFileSuccessReceipt(
  path: string,
  landedBody: string,
  opts?: { append?: boolean; existed?: boolean; locale?: Locale },
): string {
  const head = receiptWrote(path, opts)
  return `${head}\n${formatFileRead(path, landedBody, {
    maxChars: WRITE_FILE_RECEIPT_MAX_CHARS,
  })}`
}

export const FILE_WRITE_TOOLS = new Set(['write_file', 'edit_file'])
export const FILE_TOOL_WIRE_ARGS_MAX = 4000
export const FILE_TOOL_HTTP_PIECES_MAX = 16
export const FILE_TOOL_HTTP_PIECE_TEXT_MAX = 4000

export type FileToolHttpArgPiece = {
  kind: 'string' | 'object'
  text: string
}

export function isFileWriteTool(name: string): boolean {
  return name === 'write_file' || name === 'edit_file'
}

export function clipFileToolWireText(
  text: string,
  max = FILE_TOOL_WIRE_ARGS_MAX,
): string {
  if (text.length <= max) return text
  return `${text.slice(0, max)}… [${text.length} chars]`
}

export function piecesFromRawToolArguments(
  raw: unknown,
): FileToolHttpArgPiece[] {
  if (typeof raw === 'string') {
    return [{ kind: 'string', text: clipFileToolWireText(raw, FILE_TOOL_HTTP_PIECE_TEXT_MAX) }]
  }
  if (raw && typeof raw === 'object') {
    let text = ''
    try {
      text = JSON.stringify(raw)
    } catch {
      text = String(raw)
    }
    return [{ kind: 'object', text: clipFileToolWireText(text, FILE_TOOL_HTTP_PIECE_TEXT_MAX) }]
  }
  return []
}

export function recordHttpArgPiece(
  pieces: FileToolHttpArgPiece[],
  raw: unknown,
): void {
  if (pieces.length >= FILE_TOOL_HTTP_PIECES_MAX) return
  const next = piecesFromRawToolArguments(raw)[0]
  if (next) pieces.push(next)
}

export function collectHttpArgPiecesByCallId(
  raw: unknown,
): Record<string, FileToolHttpArgPiece[]> {
  const out: Record<string, FileToolHttpArgPiece[]> = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  const row = raw as Record<string, unknown>
  const choice = Array.isArray(row.choices) ? row.choices[0] : null
  const message =
    choice && typeof choice === 'object' && !Array.isArray(choice)
      ? (choice as Record<string, unknown>).message
      : undefined
  const rec = message && typeof message === 'object' && !Array.isArray(message)
    ? (message as Record<string, unknown>)
    : null
  const calls = rec && Array.isArray(rec.tool_calls) ? rec.tool_calls : null
  if (calls?.length) {
    calls.forEach((item, index) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return
      const tc = item as Record<string, unknown>
      const fn =
        tc.function && typeof tc.function === 'object' && !Array.isArray(tc.function)
          ? (tc.function as Record<string, unknown>)
          : {}
      const id = typeof tc.id === 'string' && tc.id.trim() ? tc.id : `call_${index + 1}`
      if (Array.isArray(tc.httpArgPieces) && tc.httpArgPieces.length) {
        out[id] = tc.httpArgPieces.flatMap((piece) => {
          if (!piece || typeof piece !== 'object' || Array.isArray(piece)) return []
          const row = piece as Record<string, unknown>
          const kind = row.kind === 'object' ? 'object' : 'string'
          const text = typeof row.text === 'string' ? row.text : ''
          return text
            ? [{ kind, text: clipFileToolWireText(text, FILE_TOOL_HTTP_PIECE_TEXT_MAX) }]
            : []
        })
        return
      }
      const derived = piecesFromRawToolArguments(fn.arguments)
      if (derived.length) out[id] = derived
    })
    return out
  }
  const legacy =
    rec?.function_call && typeof rec.function_call === 'object'
      ? (rec.function_call as Record<string, unknown>)
      : null
  if (legacy) {
    const derived = piecesFromRawToolArguments(legacy.arguments)
    if (derived.length) out.call_legacy_function = derived
  }
  return out
}

export function wireFileToolHttpPieces(
  name: string,
  pieces: FileToolHttpArgPiece[] | undefined,
  _isError?: boolean,
): FileToolHttpArgPiece[] | undefined {
  if (!isFileWriteTool(name) || !pieces?.length) return undefined
  return pieces.slice(0, FILE_TOOL_HTTP_PIECES_MAX).map((piece) => ({
    kind: piece.kind === 'object' ? 'object' : 'string',
    text: clipFileToolWireText(piece.text, FILE_TOOL_HTTP_PIECE_TEXT_MAX),
  }))
}

export function formatFileToolWireFold(opts: {
  wireArguments?: string
  httpArgPieces?: FileToolHttpArgPiece[]
}): string {
  const pieces = opts.httpArgPieces || []
  const assembled = opts.wireArguments || ''
  if (!pieces.length) return assembled
  const lines = pieces.map((piece, index) => `${index + 1}. ${piece.kind} ${piece.text}`)
  return assembled ? `${lines.join('\n')}\n\n${assembled}` : lines.join('\n')
}

/** Assembled arguments after SSE merge; write/edit success and error (capped). */
export function wireFileToolArguments(
  name: string,
  raw: string,
  _isError?: boolean,
): string | undefined {
  if (!isFileWriteTool(name)) return undefined
  return clipFileToolWireText(raw ?? '')
}

export function slimFileToolLogArgs(
  name: string,
  raw: string,
  opts?: { isError?: boolean },
): Record<string, unknown> {
  if (name !== 'write_file' && name !== 'edit_file' && name !== 'delete_file') {
    try {
      const rec = JSON.parse(raw) as Record<string, unknown>
      return rec && typeof rec === 'object' && !Array.isArray(rec) ? rec : {}
    } catch {
      return {}
    }
  }
  if (opts?.isError) {
    const already = slimFailLogFromRaw(raw)
    if (already) return already
  }
  if (name === 'edit_file') {
    const shape = inspectEditFileArgs(raw)
    if (opts?.isError) {
      const out: Record<string, unknown> = {
        keys: shape.keys,
        rejectKind: shape.rejectKind,
      }
      if (shape.path) out.path = shape.path
      return out
    }
    return shape.path ? { path: shape.path } : {}
  }
  const shape = inspectWriteFileArgs(raw)
  if (opts?.isError && name === 'write_file') {
    const out: Record<string, unknown> = {
      keys: shape.keys,
      rejectKind: shape.rejectKind,
    }
    if (shape.path) out.path = shape.path
    return out
  }
  return shape.path ? { path: shape.path } : {}
}

export function shouldRemindEmptyWrite(count: number): boolean {
  return (EMPTY_WRITE_STREAK_REMIND_AT as readonly number[]).includes(count)
}

export function emptyWriteStreakReminder(locale?: Locale): string {
  return en(locale)
    ? 'Do not repeat the same write/edit with missing file text. Resend with the expected keys: write_file needs path and contents; edit_file needs path, old_string, and new_string.'
    : '不要再用同一套缺参写文件。请对照期望键重发：write_file 需要 path 与 contents；edit_file 需要 path、old_string 与 new_string。'
}

export function emptyWriteStreakMessage(locale?: Locale): string {
  return en(locale)
    ? 'Stopped after 5 writes with no file body. This turn is incomplete.'
    : '连续 5 次写文件没有正文，这一轮先停下。'
}
