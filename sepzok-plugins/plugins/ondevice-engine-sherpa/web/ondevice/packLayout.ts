import { SPEECH_PACK_ROWS, type SpeechPackRow } from '../packs.generated.ts'
import { getSpeechPack, isFirstSliceInferPack } from './packs.ts'

export type SpeechFileMap = Record<string, Uint8Array>

export type ParaformerLayout = {
  model: string
  tokens: string
}

export type XiaoyaLayout = {
  model: string
  tokens: string
  lexicon: string
  phone: string
  date: string
  number: string
}

type PiperRoles = {
  model: string[]
  tokens: string[]
  lexicon: string[]
  rules: string[]
}

function fileName(path: string): string {
  const parts = path.split(/[/\\]/)
  return parts[parts.length - 1] || path
}

function findNamed(files: SpeechFileMap, names: string[]): string {
  const keys = Object.keys(files)
  for (const want of names) {
    const hit = keys.find((k) => fileName(k) === want)
    if (hit) return hit
  }
  return ''
}

function roleNames(files: SpeechPackRow['nativeFiles'], role: string): string[] {
  const names = files.find((file) => file.role === role)?.names
  if (!names?.length) throw new Error(`speech layout has no ${role} files`)
  return names
}

function firstSlicePiperFiles(): SpeechPackRow['nativeFiles'] {
  const rows = SPEECH_PACK_ROWS.filter(
    (row) => row.kind === 'tts' && row.firstSlice && row.nativeLayout === 'piper',
  )
  if (rows.length !== 1) throw new Error('speech piper first slice is not unique')
  return rows[0]!.nativeFiles
}

export function isBrowserSpeechInferId(id: string): boolean {
  return isFirstSliceInferPack(id)
}

export function resolveParaformerLayout(
  files: SpeechFileMap,
  modelNames: string[],
  tokenNames: string[],
): ParaformerLayout {
  const model = findNamed(files, modelNames)
  const tokens = findNamed(files, tokenNames)
  if (!model || !tokens) throw new Error('找不到 Paraformer 模型文件')
  return { model, tokens }
}

export function resolvePiperLayout(files: SpeechFileMap, roles: PiperRoles): XiaoyaLayout {
  const model = findNamed(files, roles.model)
  const tokens = findNamed(files, roles.tokens)
  const lexicon = findNamed(files, roles.lexicon)
  const rulePaths = roles.rules.map((name) => findNamed(files, [name]))
  if (!model || !tokens || !lexicon || rulePaths.length < 3 || rulePaths.some((path) => !path)) {
    throw new Error('找不到朗读模型文件')
  }
  return {
    model,
    tokens,
    lexicon,
    phone: rulePaths[0]!,
    date: rulePaths[1]!,
    number: rulePaths[2]!,
  }
}

export function resolveXiaoyaLayout(files: SpeechFileMap): XiaoyaLayout {
  const nativeFiles = firstSlicePiperFiles()
  return resolvePiperLayout(files, {
    model: roleNames(nativeFiles, 'model'),
    tokens: roleNames(nativeFiles, 'tokens'),
    lexicon: roleNames(nativeFiles, 'lexicon'),
    rules: roleNames(nativeFiles, 'rules'),
  })
}

export function resolveBrowserSpeechLayout(
  packId: string,
  files: SpeechFileMap,
): { kind: 'asr'; paths: ParaformerLayout } | { kind: 'tts'; paths: XiaoyaLayout } {
  const pack = isFirstSliceInferPack(packId) ? getSpeechPack(packId) : undefined
  if (pack?.nativeLayout === 'paraformer') {
    return {
      kind: 'asr',
      paths: resolveParaformerLayout(
        files,
        roleNames(pack.nativeFiles, 'model'),
        roleNames(pack.nativeFiles, 'tokens'),
      ),
    }
  }
  if (pack?.nativeLayout === 'piper') {
    return {
      kind: 'tts',
      paths: resolvePiperLayout(files, {
        model: roleNames(pack.nativeFiles, 'model'),
        tokens: roleNames(pack.nativeFiles, 'tokens'),
        lexicon: roleNames(pack.nativeFiles, 'lexicon'),
        rules: roleNames(pack.nativeFiles, 'rules'),
      }),
    }
  }
  throw new Error('unsupported_on_browser')
}
