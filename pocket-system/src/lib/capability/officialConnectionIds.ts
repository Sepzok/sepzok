/** Official host connection / provider ids. One-way leftover gens → sepzok-*. */

const CONNECTION_STEMS = [
  'llm',
  'reply',
  'web',
  'speech',
  'image',
  'ocr',
  'video',
  'detect',
  'decision',
  'camera',
  'media',
  'files',
  'activity',
  'motion',
  'shake',
  'translate',
  'voxel',
  'session',
] as const

const LEGS = ['pocket', 'zaoget', 'sepzap', 'suyzoy', 'sepzod', 'sepzok'] as const

function flattenStemMap(stems: readonly string[], sep = '-'): Record<string, string> {
  const out: Record<string, string> = {}
  for (const stem of stems) {
    const next = `sepzok${sep}${stem}`
    for (const leg of LEGS) {
      if (leg === 'sepzok') continue
      out[`${leg}${sep}${stem}`] = next
    }
  }
  return out
}

/** Task-form short reply; leftover `*-slm` / `sepzok-slm` rewrite here (never into sepzok-llm). */
const SLM_TO_REPLY: Record<string, string> = Object.fromEntries(
  LEGS.map((leg) => [`${leg}-slm`, 'sepzok-reply']),
)

export const OFFICIAL_CONNECTION_RENAME: Record<string, string> = {
  ...flattenStemMap(CONNECTION_STEMS),
  ...SLM_TO_REPLY,
}

export const OFFICIAL_PROVIDER_RENAME: Record<string, string> = {
  pocket_web_search: 'sepzok_web_search',
  zaoget_web_search: 'sepzok_web_search',
  sepzap_web_search: 'sepzok_web_search',
  suyzoy_web_search: 'sepzok_web_search',
  sepzod_web_search: 'sepzok_web_search',
  pocket_speech: 'sepzok_speech',
  zaoget_speech: 'sepzok_speech',
  sepzap_speech: 'sepzok_speech',
  suyzoy_speech: 'sepzok_speech',
  sepzod_speech: 'sepzok_speech',
}


export function rewriteOfficialConnectionId(id: string | undefined): string {
  if (!id) return id || ''
  return OFFICIAL_CONNECTION_RENAME[id] || id
}

export function rewriteOfficialProvider(provider: string | undefined): string {
  if (!provider) return provider || ''
  return OFFICIAL_PROVIDER_RENAME[provider] || provider
}

export function officialConnectionIdsEqual(
  a: string | undefined,
  b: string | undefined,
): boolean {
  return rewriteOfficialConnectionId(a) === rewriteOfficialConnectionId(b)
}
