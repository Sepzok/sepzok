import { LAYA_PACK_ROWS } from './packs.generated.ts'
import { LayaSettingsPanel } from './settingsPanel.ts'

const TOKENIZER_URL =
  'https://repo1.maven.org/maven2/ai/djl/android/tokenizer-native/0.33.0/tokenizer-native-0.33.0.aar'

type Answer = {
  confidence: number
  choice?: string
  probabilities?: Record<string, number>
  score?: number
  distribution?: number[]
  noul?: number
}

function parseAnswers(raw: unknown): Record<string, Answer> {
  if (!raw || typeof raw !== 'object') return {}
  const out: Record<string, Answer> = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!value || typeof value !== 'object') continue
    const row = value as Record<string, unknown>
    const answer: Answer = {
      confidence: typeof row.confidence === 'number' ? row.confidence : 0,
    }
    if (typeof row.choice === 'string') answer.choice = row.choice
    if (row.probabilities && typeof row.probabilities === 'object') {
      const probs: Record<string, number> = {}
      for (const [name, score] of Object.entries(row.probabilities as Record<string, unknown>)) {
        if (typeof score === 'number') probs[name] = score
      }
      answer.probabilities = probs
    }
    if (typeof row.score === 'number') answer.score = row.score
    if (Array.isArray(row.distribution)) {
      answer.distribution = row.distribution.filter((item): item is number => typeof item === 'number')
    }
    if (typeof row.noul === 'number') answer.noul = row.noul
    out[key] = answer
  }
  return out
}

export function readLayaResult(body: Record<string, unknown>, packId: string) {
  const usage = body.usage
  return {
    answers: parseAnswers(body.answers),
    model: typeof body.model === 'string' ? body.model : packId,
    usage: usage && typeof usage === 'object' ? (usage as { questions?: number; max_len?: number }) : undefined,
  }
}

export const capabilityModules = LAYA_PACK_ROWS.map((pack) => ({
  id: pack.id,
  slot: 'decision' as const,
  titleKey: `settings.ondeviceDecision.pack.${pack.id}`,
  install: 'pack' as const,
  packId: pack.id,
  dependsOnPackIds: ['ocr-engine-ondevice'] as const,
  capability: 'ondevice.decision',
  whenOnDeviceSettings: true,
  kind: 'decision' as const,
  space: 'decision.ondevice',
  nativeChannel: 'decisionRpc',
  desktopPath: '/__sepzok/decisionRpc',
  nativeEvent: 'sepzok-decision-ondevice-native',
  changeEvent: 'sepzok-decision-ondevice-changed',
  storageKey: 'sepzok.laya.ondevice.v1',
  officialPath: 'laya-packs',
  connectionId: 'sepzok-decision',
  originalUrl: pack.originalUrl,
  maxLen: pack.maxLen,
  headMaxLen: pack.headMaxLen,
  minAvailMb: pack.minAvailMb,
  minTotalRamMb: pack.minTotalRamMb,
  files: pack.files.map((file) => ({
    path: file.path,
    sha256: file.sha256,
    bytes: file.sizeBytes,
  })),
  enableToggle: false,
  errorCode: 'ondevice_laya',
  needInstalledKey: 'settings.ondeviceDecision.needInstalled',
  needEngineKey: 'settings.ondeviceDecision.needEngine',
  groupTitleKey: 'settings.ondeviceDecision.title',
  hintKey: 'settings.ondeviceDecision.hint',
  sizeHintKey: 'settings.ondeviceDecision.sizeHint',
  engineHintKey: 'settings.ondeviceDecision.engineHint',
  cancelKey: 'settings.ondeviceDecision.cancelDownload',
  diagnosticTag: 'ondevice-laya',
  tokenizer: {
    id: 'laya-tokenizer-engine',
    url: TOKENIZER_URL,
    kind: 'decision-tokenizer-engine' as const,
  },
  readResult: readLayaResult,
  Panel: LayaSettingsPanel,
}))
