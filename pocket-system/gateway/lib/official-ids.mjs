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
  'camera',
  'mascot',
  'media',
  'files',
  'activity',
  'motion',
  'shake',
  'translate',
]

const LEGS = ['pocket', 'zaoget', 'sepzap', 'suyzoy', 'sepzod', 'sepzok']

function flattenStemMap(stems, sep = '-') {
  const out = {}
  for (const stem of stems) {
    const next = `sepzok${sep}${stem}`
    for (const leg of LEGS) {
      if (leg === 'sepzok') continue
      out[`${leg}${sep}${stem}`] = next
    }
  }
  return out
}

const SLM_TO_REPLY = Object.fromEntries(LEGS.map((leg) => [`${leg}-slm`, 'sepzok-reply']))

export const OFFICIAL_CONNECTION_RENAME = {
  ...flattenStemMap(CONNECTION_STEMS),
  ...SLM_TO_REPLY,
}

export const OFFICIAL_PROVIDER_RENAME = {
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

export function rewriteOfficialConnectionId(id) {
  if (!id || typeof id !== 'string') return id
  return OFFICIAL_CONNECTION_RENAME[id] || id
}

export function rewriteOfficialProvider(provider) {
  if (!provider || typeof provider !== 'string') return provider
  return OFFICIAL_PROVIDER_RENAME[provider] || provider
}

export function rewriteOfficialCredentialRef(ref) {
  if (!ref || typeof ref !== 'string') return ref
  return OFFICIAL_CONNECTION_RENAME[ref] || ref
}
