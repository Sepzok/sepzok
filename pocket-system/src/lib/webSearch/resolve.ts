import type { ApiSettings } from '../../types.ts'
import { hostLlmUsesProxy } from '../gateway/syncLlm.ts'
import {
  CLOUD_WEB_SEARCH_ENGINE,
  type WebSearchEngineId,
} from './contract.ts'
import {
  getWebSearchEngine,
  isLocalWebSearchEngine,
  listWebSearchEngines,
  type WebSearchAudience,
  type WebSearchEngine,
} from './engineRegistry.ts'

/**
 * The engine decides by the chosen model. Official proxy dialogue always uses the cloud.
 * Otherwise the first registered local engine that applies wins; none means the cloud.
 * A local engine with a missing key does not switch back to the cloud — search throws.
 */
export function resolveWebSearchEngine(
  settings: ApiSettings,
  audience: WebSearchAudience = 'dialogue',
): WebSearchEngineId {
  if (audience === 'dialogue' && hostLlmUsesProxy(settings)) return CLOUD_WEB_SEARCH_ENGINE
  for (const engine of listWebSearchEngines()) {
    if (engine.applies(settings, audience)) return engine.id
  }
  return CLOUD_WEB_SEARCH_ENGINE
}

/** The local engine that handles this audience, or undefined when search goes to the cloud. */
export function localWebSearchEngine(
  settings: ApiSettings,
  audience: WebSearchAudience = 'dialogue',
): WebSearchEngine | undefined {
  const id = resolveWebSearchEngine(settings, audience)
  return isLocalWebSearchEngine(id) ? getWebSearchEngine(id) : undefined
}
