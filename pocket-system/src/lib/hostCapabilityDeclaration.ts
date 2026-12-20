import { isAppTestAssetPath } from './runtime/assembleWorkspace.mjs'
import type { AppFileMap, CapabilityRequest, PocketApp } from '../types'
import { rewriteOfficialConnectionId } from './capability/officialConnectionIds.ts'

export const DETECTED_HOST_LLM: CapabilityRequest = {
  connectionId: 'sepzok-llm',
  capabilities: ['chat_completions'],
  description: '宿主对话接口 chat',
}

export const DETECTED_HOST_SLM: CapabilityRequest = {
  connectionId: 'sepzok-reply',
  capabilities: ['chat_completions'],
  description: '本地 AI',
}

export const DETECTED_HOST_IMAGE: CapabilityRequest = {
  connectionId: 'sepzok-image',
  capabilities: ['image_generation'],
  description: '本机出图',
}

export const DETECTED_HOST_OCR: CapabilityRequest = {
  connectionId: 'sepzok-ocr',
  capabilities: ['recognize'],
  description: '本机识字',
}

export const DETECTED_HOST_VIDEO: CapabilityRequest = {
  connectionId: 'sepzok-video',
  capabilities: ['edit'],
  description: '本机视频剪辑',
}

export const DETECTED_HOST_SPEECH_RECOGNIZE: CapabilityRequest = {
  connectionId: 'sepzok-speech',
  capabilities: ['speech_recognize'],
  description: '语音识别',
}

export const DETECTED_HOST_SPEECH_SYNTH: CapabilityRequest = {
  connectionId: 'sepzok-speech',
  capabilities: ['speech_synthesis'],
  description: '语音播放',
}

export const DETECTED_HOST_WEB: CapabilityRequest = {
  connectionId: 'sepzok-web',
  capabilities: ['web_search'],
  description: '联网搜索与时效新闻',
}

const CODE_FILE = /\.(js|mjs|cjs|html|htm)$/i

function codeBlob(files: AppFileMap | undefined, skipTests = false): string {
  if (!files) return ''
  return Object.entries(files)
    .filter(([name]) => CODE_FILE.test(name) && !(skipTests && isAppTestAssetPath(name)))
    .map(([, body]) => body)
    .join('\n')
}

/**
 * Host connections the app JS actually calls. Create-time detection only:
 * the Agent finish gate and the one-time data upgrade read it. Runtime reads
 * the declared `requestedCapabilities` and never this.
 */
function storageCode(blob: string): string {
  return blob.replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\/|\/\/[^\n]*|`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, (token: string, offset: number) => {
    if (/^['"]attachments['"]$/.test(token) && /^\s*:/.test(blob.slice(offset + token.length))) return ' attachments '
    if (!token.startsWith('`')) return ' '
    // Only interpolation expressions run. Skip escaped dollar signs and literal examples.
    return Array.from(token.replace(/\\./g, ' ').matchAll(/\$\{([^}]*)\}/g), m =>
      m[1]!.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, ' ')
    ).join(' ')
  })
}

export function starterRecordMethods(files: AppFileMap | undefined): Set<string> {
  const script = files?.['shared/records.js']
  if (!script || !/^;\(function installAppRecordsV[12]\(\) \{/.test(script)) return new Set()
  const modern = script.startsWith(';(function installAppRecordsV2() {')
  const source = Object.fromEntries(Object.entries(files!).filter(([name]) => name !== 'shared/records.js'))
  const code = storageCode(codeBlob(source, true))
  const aliases = new Map([['appRecords', 'rows']])
  if (modern) aliases.set('records', 'rows')
  for (const match of code.matchAll(/\b(?:const|let|var)\s+([\w$]+)\s*=\s*(?:window\.)?(appRecords|records)\b(?:\.(table|settings|drafts|state|files|cache)\b)?/g)) {
    if (aliases.has(match[2]!)) aliases.set(match[1]!, match[3] || 'rows')
  }
  const methods = new Set<string>()
  for (const match of code.matchAll(/(?:^|[^\w$.])(?:window\.)?([\w$]+)(?:\.(?:table\([^)]*\)|(settings|drafts|state|files)))?\.(\w+)\s*\(/g)) {
    const root = aliases.get(match[1]!)
    if (!root) continue
    const group = match[2] || root
    const op = match[3]!
    if (group === 'cache') continue
    if (group === 'files') {
      if (op !== 'release' && op !== 'pick') methods.add('blob')
      if (op === 'export') methods.add('export')
    } else if (['list', 'page', 'get', 'count', 'sum'].includes(op)) methods.add('list')
    else if (['add', 'prepareAdd', 'update', 'remove', 'set'].includes(op)) methods.add('write')
  }
  if (modern && methods.has('write') && /\battachments\b/.test(code)) methods.add('blob')
  return methods
}

export function detectHostCapabilityUse(
  files: AppFileMap | undefined,
): CapabilityRequest[] {
  const blob = codeBlob(files)
  if (!blob) return []
  const out: CapabilityRequest[] = []
  if (
    /\b(?:sepzok|pocket|zaoget|sepzap)\.ai\.(?:chat|chatStream|getProviders|selectProvider|onProvidersChange)\b/.test(
      blob,
    ) ||
    /invoke(?:Stream)?\(\s*['"](?:sepzok|pocket|zaoget|sepzap)-llm['"]/.test(blob)
  ) {
    out.push({ ...DETECTED_HOST_LLM, capabilities: [...DETECTED_HOST_LLM.capabilities] })
  }
  if (
    /\b(?:sepzok|pocket|zaoget|sepzap)\.(?:slm|reply)\.(?:chat|chatStream|getProviders|selectProvider|onProvidersChange)\b/.test(
      blob,
    ) ||
    /invoke(?:Stream)?\(\s*['"](?:sepzok|pocket|zaoget|sepzap)-(?:slm|reply)['"]/.test(blob)
  ) {
    out.push({ ...DETECTED_HOST_SLM, capabilities: [...DETECTED_HOST_SLM.capabilities] })
  }
  if (
    /\b(?:sepzok|pocket|zaoget|sepzap)\.image\.generate\b/.test(blob) ||
    /invoke(?:Stream)?\(\s*['"](?:sepzok|pocket|zaoget|sepzap)-image['"]/.test(blob)
  ) {
    out.push({ ...DETECTED_HOST_IMAGE, capabilities: [...DETECTED_HOST_IMAGE.capabilities] })
  }
  if (
    /\b(?:sepzok|pocket|zaoget|sepzap)\.ocr\.recognize\b/.test(blob) ||
    /invoke(?:Stream)?\(\s*['"](?:sepzok|pocket|zaoget|sepzap)-ocr['"]/.test(blob)
  ) {
    out.push({ ...DETECTED_HOST_OCR, capabilities: [...DETECTED_HOST_OCR.capabilities] })
  }
  if (
    /\b(?:sepzok|pocket|zaoget|sepzap)\.video\.edit\b/.test(blob) ||
    /invoke(?:Stream)?\(\s*['"](?:sepzok|pocket|zaoget|sepzap)-video['"]/.test(blob)
  ) {
    out.push({ ...DETECTED_HOST_VIDEO, capabilities: [...DETECTED_HOST_VIDEO.capabilities] })
  }
  const speechCaps: string[] = []
  if (
    /\b(?:sepzok|pocket|zaoget|sepzap)\.speech\.(?:recognize|listen|record)\b/.test(blob) ||
    /['"]speech_recognize['"]/.test(blob)
  ) {
    speechCaps.push('speech_recognize')
  }
  if (
    /\b(?:sepzok|pocket|zaoget|sepzap)\.speech\.speak\b/.test(blob) ||
    /['"]speech_synthesis['"]/.test(blob)
  ) {
    speechCaps.push('speech_synthesis')
  }
  if (speechCaps.length) {
    out.push({
      connectionId: 'sepzok-speech',
      capabilities: speechCaps,
      description:
        speechCaps.includes('speech_recognize') &&
        !speechCaps.includes('speech_synthesis')
          ? DETECTED_HOST_SPEECH_RECOGNIZE.description
          : speechCaps.includes('speech_synthesis') &&
              !speechCaps.includes('speech_recognize')
            ? DETECTED_HOST_SPEECH_SYNTH.description
            : '语音',
    })
  }
  if (/\b(?:sepzok|pocket|zaoget|sepzap)\.camera\b/.test(blob)) {
    out.push({
      connectionId: 'sepzok-camera',
      capabilities: ['camera_preview'],
      description: '实时开镜',
    })
  }
  if (/\b(?:sepzok|pocket|zaoget|sepzap)\.detect\b/.test(blob)) {
    const detectCaps = ['detect']
    if (/\.watch\b/.test(blob) || /['"]watch['"]/.test(blob)) detectCaps.push('watch')
    out.push({
      connectionId: 'sepzok-detect',
      capabilities: detectCaps,
      description: '找脸与物体',
    })
  }
  if (/\bsepzok\.decision\b/.test(blob) ||
    /invoke(?:Stream)?\(\s*['"]sepzok-decision['"]/.test(blob)
  ) {
    out.push({
      connectionId: 'sepzok-decision',
      capabilities: ['systemOne'],
      description: '本机决策',
    })
  }
  if (/\b(?:sepzok|pocket|zaoget|sepzap)\.media\b/.test(blob)) {
    out.push({
      connectionId: 'sepzok-media',
      capabilities: ['media_pick'],
      description: '拍照、相册选图或实时扫码',
    })
  }
  const starter = starterRecordMethods(files)
  if (starter.has('export') || /\b(?:sepzok|pocket|zaoget|sepzap)\.files\b/.test(blob)) {
    out.push({
      connectionId: 'sepzok-files',
      capabilities: ['files_save'],
      description: '保存图片、视频或文件到这台设备',
    })
  }
  const methods = new Set<string>()
  const code = storageCode(codeBlob(files, true))
  for (const match of code.matchAll(/(?:^|[^\w$.])(?:window\.)?(?:sepzok|pocket|zaoget|sepzap)\.store\.(search|read|create|write|unlink|putBlob|getBlob|deleteBlob)\s*\(/g)) {
    methods.add(match[1]!)
  }
  if (starter.has('list')) methods.add('search')
  if (starter.has('write')) methods.add('write')
  if (starter.has('blob')) methods.add('getBlob')
  const points = []
  if (methods.has('read') || methods.has('search')) points.push('store_read')
  if (['write','unlink','create'].some(m=>methods.has(m))) points.push('store_write')
  if (['putBlob','getBlob','deleteBlob'].some(m=>methods.has(m))) points.push('store_blob')
  if (points.length) out.push({connectionId:'sepzok-store',capabilities:points})

  if (/\b(?:sepzok|pocket|zaoget|sepzap)\.activity\b/.test(blob)) {
    out.push({
      connectionId: 'sepzok-activity',
      capabilities: ['activity_steps'],
      description: '读取本机步数',
    })
  }
  if (/\b(?:sepzok|pocket|zaoget|sepzap)\.motion\b/.test(blob)) {
    out.push({
      connectionId: 'sepzok-motion',
      capabilities: ['motion'],
      description: '读取本机体感',
    })
  }
  if (
    /\b(?:sepzok|pocket|zaoget|sepzap)\.voxel\b/.test(blob) ||
    (files &&
      Object.keys(files).some(
        (name) =>
          /(^|\/)voxel\.json$/i.test(name) || /(^|\/)world\.pvox$/i.test(name),
      ))
  ) {
    out.push({
      connectionId: 'sepzok-voxel',
      capabilities: ['world'],
      description: '体素世界',
    })
  }
  if (/\b(?:sepzok|pocket|zaoget|sepzap)\.shake\b/.test(blob)) {
    out.push({
      connectionId: 'sepzok-shake',
      capabilities: ['shake'],
      description: '读取本机摇动',
    })
  }
  if (
    /\b(?:sepzok|pocket|zaoget|sepzap)\.translate\b/.test(blob) ||
    /invoke(?:Stream)?\(\s*['"](?:sepzok|pocket|zaoget|sepzap)-translate['"]/.test(blob)
  ) {
    out.push({
      connectionId: 'sepzok-translate',
      capabilities: ['translate'],
      description: '中英互译',
    })
  }
  if (
    /\b(?:sepzok|pocket|zaoget|sepzap)\.web\b/.test(blob) ||
    /invoke(?:Stream)?\(\s*['"](?:sepzok|pocket|zaoget|sepzap)-web['"]/.test(blob)
  ) {
    const webCaps = ['web_search']
    if (/['"]news_headlines['"]/.test(blob) || /\b(?:sepzok|pocket|zaoget|sepzap)\.web\.news\b/.test(blob)) {
      webCaps.push('news_headlines')
    }
    out.push({
      ...DETECTED_HOST_WEB,
      capabilities: webCaps,
    })
  }
  return out
}

export function mergeCapabilityRequests(
  declared: CapabilityRequest[] | undefined,
  detected: CapabilityRequest[],
): CapabilityRequest[] {
  const out: CapabilityRequest[] = (declared || []).map((r) => ({
    ...r,
    connectionId: rewriteOfficialConnectionId(r.connectionId),
    capabilities: [...(r.capabilities || [])],
  }))
  for (const req of detected) {
    const id = rewriteOfficialConnectionId(req.connectionId?.trim())
    if (!id) continue
    const existing = out.find((r) => r.connectionId === id)
    if (!existing) {
      out.push({
        ...req,
        connectionId: id,
        capabilities: [...req.capabilities],
      })
      continue
    }
    for (const cap of req.capabilities) {
      if (!existing.capabilities.includes(cap)) existing.capabilities.push(cap)
    }
  }
  return out
}

function capKey(req: CapabilityRequest): string {
  const caps = [...(req.capabilities || [])].sort().join(',')
  return `${req.connectionId || ''}|${req.provider || ''}|${caps}|${req.optional ? 'o' : ''}`
}

export function sameCapabilityRequests(
  a: CapabilityRequest[] | undefined,
  b: CapabilityRequest[] | undefined,
): boolean {
  const left = (a || []).map(capKey).sort()
  const right = (b || []).map(capKey).sort()
  if (left.length !== right.length) return false
  return left.every((k, i) => k === right[i])
}

/**
 * What the app declared, with legacy connection ids rewritten. The only runtime
 * source of an app's host capabilities: code is never scanned here, so an app
 * that clears its declarations stays cleared.
 */
export function declaredRequestedCapabilities(
  app: Pick<PocketApp, 'requestedCapabilities'>,
): CapabilityRequest[] {
  return mergeCapabilityRequests(app.requestedCapabilities ?? undefined, [])
}

/** Host-connection uses in `files` that `declared` does not cover (connection + capability). */
export function undeclaredHostCapabilityUse(
  files: AppFileMap | undefined,
  declared: CapabilityRequest[] | null | undefined,
): CapabilityRequest[] {
  const have = new Map<string, Set<string>>()
  for (const row of declared ?? []) {
    const id = rewriteOfficialConnectionId(row.connectionId?.trim())
    if (!id) continue
    const set = have.get(id) ?? new Set<string>()
    for (const cap of row.capabilities || []) set.add(cap)
    have.set(id, set)
  }
  const out: CapabilityRequest[] = []
  for (const use of detectHostCapabilityUse(files)) {
    const id = rewriteOfficialConnectionId(use.connectionId?.trim())
    if (!id) continue
    const missing = use.capabilities.filter((cap) => !have.get(id)?.has(cap))
    if (missing.length) out.push({ ...use, connectionId: id, capabilities: missing })
  }
  return out
}

/**
 * Materialize detected uses as declared rows marked `optional` (first-use grant,
 * the behavior apps had before declarations were explicit). For the one-time data
 * upgrade and for package import, where no Agent can declare. Returns `declared`
 * itself when nothing is missing.
 */
export function declareDetectedHostCapabilityUse(
  files: AppFileMap | undefined,
  declared: CapabilityRequest[] | null | undefined,
): CapabilityRequest[] | undefined {
  const missing = undeclaredHostCapabilityUse(files, declared).filter(row =>
    row.connectionId !== 'sepzok-store' || (declared === undefined && !!files?.['db-schema.json'])
  )
  if (!missing.length) return declared ?? undefined
  const next = mergeCapabilityRequests(declared ?? undefined, [])
  for (const row of missing) {
    const existing = next.find((r) => r.connectionId === row.connectionId)
    if (existing) {
      for (const cap of row.capabilities) {
        if (!existing.capabilities.includes(cap)) existing.capabilities.push(cap)
      }
    } else {
      next.push({ ...row, optional: true })
    }
  }
  return next
}
