import type { ApiSettings } from '../../types.ts'
import { CLOUD_WEB_SEARCH_ENGINE, type WebSearchDocument } from './contract.ts'

export type WebSearchAudience = 'dialogue' | 'studio'

export type WebSearchEngineRequest = {
  query: string
  count: number
  settings: ApiSettings
  fetchImpl?: typeof fetch
}

/** A local engine searches with the user's own key on this device. Plugins register them. */
export type WebSearchEngine = {
  id: string
  label: string
  gatewayProvider: string
  applies(settings: ApiSettings, audience: WebSearchAudience): boolean
  search(input: WebSearchEngineRequest): Promise<WebSearchDocument>
}

const engines = new Map<string, WebSearchEngine>()

export function registerWebSearchEngine(engine: WebSearchEngine): void {
  if (!engine.id || engine.id === CLOUD_WEB_SEARCH_ENGINE) {
    throw new Error(`联网搜索引擎编号无效：${engine.id}`)
  }
  engines.set(engine.id, engine)
}

export function listWebSearchEngines(): WebSearchEngine[] {
  return [...engines.values()]
}

export function getWebSearchEngine(id: string): WebSearchEngine | undefined {
  return engines.get(id)
}

/** Every engine id except the cloud route is local. */
export function isLocalWebSearchEngine(id: string | undefined): boolean {
  return Boolean(id) && id !== CLOUD_WEB_SEARCH_ENGINE
}
