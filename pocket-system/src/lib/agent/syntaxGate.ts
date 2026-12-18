import * as acorn from 'acorn'

export type SyntaxGateError = {
  path: string
  message: string
}

/** Shared marker so write/edit can rethrow instead of landing ESM on append. */
export const CLASSIC_RUNTIME_MARKER = '预览是 about:srcdoc'

export const CLASSIC_RUNTIME_MSG =
  `${CLASSIC_RUNTIME_MARKER}，不能跑 ESM / importmap / CDN Three.js。` +
  '请用经典脚本：<script src="./lib/three.min.js"></script> 再引入 main.js；不要 import … from \'three\'。'

export const VOXEL_CLASSIC_RUNTIME_MSG =
  `${CLASSIC_RUNTIME_MARKER}，方块世界不要用 Three.js / ESM / importmap。` +
  '请 read_platform_example voxel-runtime，用 sepzok.voxel.current() 的 placeStamp 改地形再 lookAt；overlay 只写 HUD。'

/** Shared marker so write/edit can rethrow with a stable prefix. */
export const HOST_CAPTURE_MARKER = '轻应用不能在 iframe 里 getUserMedia'

export const HOST_CAPTURE_MSG =
  `${HOST_CAPTURE_MARKER} / MediaRecorder。` +
  '录音与电平用 sepzok.speech.record / listen；开镜用 sepzok.camera；选图/扫码用 sepzok.media。' +
  '请 read_platform_example speech-asr、speech-mic-level 或 camera-preview。'

const IMPORTMAP_RE = /<script\b[^>]*\btype\s*=\s*(?:["']importmap["']|importmap)(?=[\s>])/i
const MODULE_SCRIPT_RE = /<script\b[^>]*\btype\s*=\s*(?:["']module["']|module)(?=[\s>])/i
const ESM_IMPORT_RE =
  /(?:^|[\n;])\s*import\s+(?:type\s+)?(?:[\w*{][\s\S]*?\sfrom\s+)?['"`][^'"`]+['"`]/
const ESM_EXPORT_RE = /(?:^|[\n;])\s*export\s+(?:default\s+|async\s+function\s+|function\s+|const\s+|let\s+|var\s+|\{)/
const THREE_CDN_RE =
  /https?:\/\/(?:unpkg\.com\/three(?:[@/]|)|cdn\.jsdelivr\.net\/(?:npm\/)?three(?:[@/]|)|cdnjs\.cloudflare\.com\/ajax\/libs\/three\/|threejs\.org\/build\/)/i
/** Call form only — comments saying「勿 getUserMedia」must still pass. */
const GET_USER_MEDIA_CALL_RE = /\bgetUserMedia\s*\(/
const MEDIA_RECORDER_NEW_RE = /\bnew\s+MediaRecorder\b/

function isOfficialThreeLib(path: string): boolean {
  const lower = path.toLowerCase().replace(/^\.\//, '')
  return lower === 'lib/three.min.js' || lower === 'lib/three.js'
}

function isScriptishPath(path: string): boolean {
  const lower = path.toLowerCase()
  return (
    lower.endsWith('.js') ||
    lower.endsWith('.html') ||
    lower.endsWith('.htm')
  )
}

/** Null when the file may use classic UMD / inline scripts. */
export function findClassicRuntimeViolation(
  path: string,
  content: string,
  voxel = false,
): string | null {
  if (!isScriptishPath(path) || isOfficialThreeLib(path)) return null
  const text = String(content || '')
  if (
    IMPORTMAP_RE.test(text) ||
    MODULE_SCRIPT_RE.test(text) ||
    THREE_CDN_RE.test(text) ||
    ESM_IMPORT_RE.test(text) ||
    ESM_EXPORT_RE.test(text)
  ) {
    return voxel ? VOXEL_CLASSIC_RUNTIME_MSG : CLASSIC_RUNTIME_MSG
  }
  return null
}

/** Null when light-app sources may keep iframe device-capture APIs. */
export function findHostCaptureViolation(
  path: string,
  content: string,
): string | null {
  if (!isScriptishPath(path) || isOfficialThreeLib(path)) return null
  const text = String(content || '')
  if (GET_USER_MEDIA_CALL_RE.test(text) || MEDIA_RECORDER_NEW_RE.test(text)) {
    return HOST_CAPTURE_MSG
  }
  return null
}

export function assertClassicRuntime(
  path: string,
  content: string,
  voxel = false,
): void {
  const classic = findClassicRuntimeViolation(path, content, voxel)
  if (classic) throw new Error(classic)
  const capture = findHostCaptureViolation(path, content)
  if (capture) throw new Error(capture)
}

export function collectClassicRuntimeErrors(
  files: Record<string, string>,
  voxel = false,
): string[] {
  const errors: string[] = []
  const seen = new Set<string>()
  for (const [path, body] of Object.entries(files)) {
    const classic = findClassicRuntimeViolation(path, body, voxel)
    if (classic && !seen.has(classic)) {
      seen.add(classic)
      errors.push(`${path}：${classic}`)
    }
    const capture = findHostCaptureViolation(path, body)
    if (capture && !seen.has(capture)) {
      seen.add(capture)
      errors.push(`${path}：${capture}`)
    }
  }
  return errors
}

const SCRIPT_TAG_RE =
  /<script\b([^>]*)>([\s\S]*?)<\/script>/gi

function isClassicScriptType(attrs: string): boolean {
  const typeMatch = /\btype\s*=\s*["']([^"']+)["']/i.exec(attrs)
  if (!typeMatch) return true
  const t = typeMatch[1].trim().toLowerCase()
  if (!t || t === 'text/javascript' || t === 'application/javascript') {
    return true
  }
  // module / importmap / JSON / templates — skip static classic parse
  return false
}

const DOLLAR_HELPER_MSG =
  '禁止声明全局 function $(…)。请用 byId，且全应用只定义一次（多文件内联共享全局，重复声明会报 Identifier \'$\' has already been declared）。'

/** Top-level `function $` only (AST) — comments / strings / methods are fine. */
function assertNoGlobalDollarHelper(ast: acorn.Program, label: string): void {
  for (const node of ast.body) {
    if (
      node.type === 'FunctionDeclaration' &&
      node.id?.name === '$'
    ) {
      throw new Error(`语法错误（${label}）：${DOLLAR_HELPER_MSG}`)
    }
  }
}

function parseScript(source: string, label: string): void {
  try {
    const ast = acorn.parse(source, {
      ecmaVersion: 'latest',
      sourceType: 'script',
      allowReturnOutsideFunction: false,
    })
    assertNoGlobalDollarHelper(ast, label)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    if (msg.includes('禁止声明全局 function $')) throw err
    throw new Error(`语法错误（${label}）：${msg}`)
  }
}

/**
 * Static syntax gate for Agent write/edit.
 * Validates .js files and classic inline <script> bodies in .html.
 * Throws Error with path + parse message on failure.
 */
export function assertScriptSyntax(
  path: string,
  content: string,
  voxel = false,
): void {
  assertClassicRuntime(path, content, voxel)
  const lower = path.toLowerCase()
  if (lower.endsWith('.js')) {
    parseScript(content, path)
    return
  }
  if (!lower.endsWith('.html') && !lower.endsWith('.htm')) return

  SCRIPT_TAG_RE.lastIndex = 0
  let m: RegExpExecArray | null
  let index = 0
  while ((m = SCRIPT_TAG_RE.exec(content))) {
    index += 1
    const attrs = m[1] || ''
    const body = m[2] || ''
    if (!isClassicScriptType(attrs)) continue
    if (!body.trim()) continue
    parseScript(body, `${path} <script>#${index}`)
  }
}
