/**
 * Create-session replay cassette registry (client-scoped VCR).
 * chatClient must not read this; createSessionCompletions routes Studio create paths.
 * Product remix cassettes are always scoped to one appId; DEV lab is unbound until
 * the first Studio open claims that app.
 */

export type ReplayChatFacade = {
  chatCompletions: (params: {
    settings?: unknown
    body?: Record<string, unknown>
    signal?: AbortSignal
    onThinking?: (cumulative: string) => void
    onContent?: (cumulative: string) => void
  }) => Promise<{ status: number; text: string }>
}

export type CreateReplayScope =
  | { kind: 'lab' }
  | { kind: 'app'; appId: string }

let facade: ReplayChatFacade | null = null
let active = false
let scope: CreateReplayScope | null = null
/** First Studio app claimed by an active DEV lab cassette. */
let labBoundAppId: string | null = null

export function setReplayChatFacade(
  next: ReplayChatFacade | null,
  installed: boolean,
  nextScope?: CreateReplayScope | null,
): void {
  facade = next
  active = installed && next != null
  if (!active) {
    scope = null
    labBoundAppId = null
    return
  }
  if (nextScope !== undefined) {
    scope = nextScope ?? null
    if (scope?.kind !== 'lab') labBoundAppId = null
    else labBoundAppId = null
  }
}

export function createReplayScope(): CreateReplayScope | null {
  return scope
}

/** DEV lab: claim the first Studio session. No-op for product scope. */
export function bindCreateReplayApp(appId: string): void {
  const id = String(appId || '').trim()
  if (!id || !active || scope?.kind !== 'lab') return
  if (labBoundAppId == null) labBoundAppId = id
}

/** Lab reinstall drops the claim; product scope is fixed at install. */
export function clearCreateReplayBind(): void {
  if (active && scope?.kind === 'lab') labBoundAppId = null
}

export function createReplayBoundAppId(): string | null {
  if (!active) return null
  if (scope?.kind === 'app') return scope.appId
  return labBoundAppId
}

export function createReplayChatFacade(forAppId?: string | null): ReplayChatFacade | null {
  if (!active || !facade) return null
  if (scope?.kind === 'app') {
    const id = typeof forAppId === 'string' ? forAppId.trim() : ''
    if (!id || id !== scope.appId) return null
    return facade
  }
  if (scope?.kind === 'lab') {
    const id = typeof forAppId === 'string' ? forAppId.trim() : ''
    if (!id) {
      return labBoundAppId == null ? facade : null
    }
    if (labBoundAppId == null) return facade
    return labBoundAppId === id ? facade : null
  }
  return null
}

export function isCreateReplayActive(): boolean {
  return active
}

/** Promo 做同款 cassette (scope app); not DEV-only lab loops. */
export function isProductReplayActive(): boolean {
  return active && scope?.kind === 'app'
}

/** Agent / oneshots: product only for bound appId; lab unbound serves no-appId oneshots. */
export function isCreateReplayBoundTo(appId: string | null | undefined): boolean {
  if (!active) return false
  if (scope?.kind === 'app') {
    const id = typeof appId === 'string' ? appId.trim() : ''
    return Boolean(id) && id === scope.appId
  }
  if (scope?.kind === 'lab') {
    const id = typeof appId === 'string' ? appId.trim() : ''
    if (!id) return labBoundAppId == null
    if (labBoundAppId == null) return true
    return labBoundAppId === id
  }
  return false
}