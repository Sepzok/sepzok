/** Open channels have no official model catalog. The access plugin replaces this module. */

export const OFFICIAL_AI_MODELS: readonly string[] = []

export type OfficialAiModel = string

export const DEFAULT_OFFICIAL_AI_MODEL: OfficialAiModel = ''

export function normalizeOfficialAiModels(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const ids = raw
    .map((x) => (typeof x === 'string' ? x.trim() : ''))
    .filter(Boolean)
  return ids.length ? [...new Set(ids)] : []
}

export function pickOfficialAiModel(
  preferred: string | undefined,
  allowed: string[],
): string {
  const list = allowed.length ? allowed : [...OFFICIAL_AI_MODELS]
  const want = preferred?.trim()
  if (want && list.includes(want)) return want
  if (DEFAULT_OFFICIAL_AI_MODEL && list.includes(DEFAULT_OFFICIAL_AI_MODEL)) {
    return DEFAULT_OFFICIAL_AI_MODEL
  }
  return list[0] || DEFAULT_OFFICIAL_AI_MODEL
}
