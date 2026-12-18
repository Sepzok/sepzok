import type { ApiSettings } from '../../types'
import {
  getCloudApiBase,
  getCloudSessionToken,
  isCloudEnabled,
} from '../cloud/index.ts'
import {
  effectiveAiTransport,
  prefersOfficialCloud,
} from '../cloud/preferOfficialCloud.ts'
import { t } from '../i18n/runtime.ts'
import { loadSettings } from '../settings'
import {
  GatewayError,
  ensureNativeGatewayPaired,
  isGatewayPaired,
  upsertGatewayConnection,
  upsertGatewayCredential,
} from './client'
import { chatBinding, ownChatSettings } from '../llm/chatConnection.ts'
import { protocolWireById } from '../llm/protocolWireRegistry.ts'
import { anthropicPreset, preset as defaultByokPreset } from '../llm/presets.generated.ts'
import { explicitDialogueProvider } from '../llm/dialogueChoice.ts'
import { getCachedOfficialCatalog } from '../llm/officialCatalog.ts'

export type SyncLlmSkipReason =
  | 'not_paired'
  | 'proxy_cloud_disabled'
  | 'proxy_not_logged_in'
  | 'proxy_missing_api_base'
  | 'byok_missing_base_url'
  | 'byok_missing_api_key'

export type SyncLlmOutcome =
  | { status: 'ok'; message: string }
  | { status: 'skipped'; reason: SyncLlmSkipReason }
  | { status: 'error'; message: string }

/** Official / proxy transport — credential is the cloud session, not a local key. */
export function officialGatewayLabel(): string {
  return t('settings.ai.channel.official')
}

/** Live binding only. Do not invent a shipped catalog name. */
export function officialGatewayDefaultModel(model: string): string {
  return model.trim()
}

/** Studio / plus-page model id (BYOK / gateway HTTP fill). */
export function hostStandardChatModel(apiSettings: ApiSettings): string {
  return (
    apiSettings.effortBindings?.standard?.modelId ||
    apiSettings.model ||
    ''
  ).trim()
}

/** Resolve the connection once, before preparing messages or building a request. */
export function hostDialogueSettings(settings: ApiSettings, prefer = prefersOfficialCloud()): ApiSettings {
  const binding = chatBinding(settings)
  const chat = { ...settings, capability: 'chat' as const }
  if (!binding || binding.providerId === 'pocket_official') return chat
  return hostLlmUsesProxy(chat, prefer) ? chat : ownChatSettings(chat)
}

/** Light-app / host-chat / translate. Never the plus-page Studio binding. */
export function hostDialogueModel(apiSettings: ApiSettings): string {
  if (apiSettings.aiTransport === 'byok' && apiSettings.capability === 'chat') {
    return apiSettings.effortBindings?.standard?.providerId === 'pocket_official'
      ? '' : apiSettings.model.trim()
  }
  const chat = chatBinding(apiSettings)
  if (chat?.modelId.trim() && (apiSettings.aiTransport !== 'pocket_proxy' || chat.providerId === 'pocket_official')) {
    return chat.modelId.trim()
  }
  const fromCatalog = getCachedOfficialCatalog()?.capabilities?.chat?.standard
    ?.modelId
  if (fromCatalog?.trim()) return fromCatalog.trim()
  if (apiSettings.aiTransport === 'pocket_proxy' || hostLlmUsesProxy(apiSettings)) return ''
  return hostStandardChatModel(apiSettings)
}

export function hostLlmUsesProxy(
  apiSettings: ApiSettings,
  prefer = prefersOfficialCloud(),
): boolean {
  if (!prefer) {
    return explicitDialogueProvider(apiSettings) === 'pocket_official' &&
      effectiveAiTransport(apiSettings, prefer) === 'pocket_proxy'
  }
  const binding = apiSettings.effortBindings?.standard
  const provider = binding
    ? apiSettings.providers?.find((p) => p.id === binding.providerId)
    : undefined
  if (provider?.kind === 'ondevice') return false
  return (
    provider?.kind === 'pocket_official' ||
    effectiveAiTransport(apiSettings, prefer) === 'pocket_proxy'
  )
}

/** Pure prereq check — exported for unit tests. */
export function resolveLlmSyncPrereq(flags: {
  paired: boolean
  useProxy: boolean
  cloudEnabled: boolean
  apiBase: string | null | undefined
  session: string | null | undefined
  baseUrl: string
  apiKey: string
}): { ready: true } | { ready: false; reason: SyncLlmSkipReason } {
  if (!flags.paired) return { ready: false, reason: 'not_paired' }
  if (flags.useProxy) {
    if (!flags.cloudEnabled) return { ready: false, reason: 'proxy_cloud_disabled' }
    if (!flags.apiBase) return { ready: false, reason: 'proxy_missing_api_base' }
    if (!flags.session) return { ready: false, reason: 'proxy_not_logged_in' }
    return { ready: true }
  }
  if (!flags.baseUrl.trim()) return { ready: false, reason: 'byok_missing_base_url' }
  if (!flags.apiKey.trim()) return { ready: false, reason: 'byok_missing_api_key' }
  return { ready: true }
}

export function llmSyncSkipMessage(reason: SyncLlmSkipReason): string {
  switch (reason) {
    case 'not_paired':
      return t('errors.gateway.syncNotPaired')
    case 'proxy_cloud_disabled':
      return t('errors.gateway.syncProxyCloudDisabled')
    case 'proxy_not_logged_in':
      return t('errors.gateway.syncNotLoggedIn')
    case 'proxy_missing_api_base':
      return t('errors.gateway.syncMissingCloudApiBase')
    case 'byok_missing_base_url':
      return t('errors.gateway.syncMissingHostBaseUrl')
    case 'byok_missing_api_key':
      return t('errors.gateway.syncMissingHostApiKey')
  }
}

/** Sync host OpenAI-compatible settings into gateway sepzok-llm (explicit; no silent skip). */
export async function syncHostLlmToGateway(
  apiSettings: ApiSettings = loadSettings(),
): Promise<{ ok: true; message: string }> {
  await ensureNativeGatewayPaired()
  if (!isGatewayPaired()) {
    throw new GatewayError(t('errors.gateway.syncNotPaired'))
  }

  apiSettings = hostDialogueSettings(apiSettings)
  const model = hostDialogueModel(apiSettings)
  const useProxy = hostLlmUsesProxy(apiSettings)

  if (useProxy) {
    if (!isCloudEnabled()) {
      throw new GatewayError(t('errors.gateway.syncProxyCloudDisabled'))
    }
    const apiBase = getCloudApiBase()
    const session = getCloudSessionToken()
    if (!apiBase) {
      throw new GatewayError(t('errors.gateway.syncMissingCloudApiBase'))
    }
    if (!session) {
      throw new GatewayError(t('errors.gateway.syncNotLoggedIn'))
    }
    const baseUrl = `${apiBase}/v1/llm`
    await upsertGatewayCredential('sepzok-llm', {
      type: 'bearer',
      token: session,
    })
    await upsertGatewayConnection({
      id: 'sepzok-llm',
      type: 'http',
      provider: protocolWireById('chat_completions').gatewayProvider,
      enabled: true,
      label: officialGatewayLabel(),
      baseUrl,
      defaultModel: officialGatewayDefaultModel(model),
      credentialRef: 'sepzok-llm',
      routes: [
        {
          name: 'chat_completions',
          method: 'POST',
          path: protocolWireById('chat_completions').gatewayPath,
          readOnly: true,
          confirmRequired: false,
          invokeStyle: 'openai_chat',
        },
      ],
    })
    return {
      ok: true,
      message: t('errors.gateway.syncProxyOk', {
        baseUrl,
        model: model || 'default',
      }),
    }
  }

  const baseUrl = apiSettings.baseUrl.trim().replace(/\/$/, '')
  const apiKey = apiSettings.apiKey.trim()
  if (!baseUrl) throw new GatewayError(t('errors.gateway.syncMissingHostBaseUrl'))
  if (!apiKey) throw new GatewayError(t('errors.gateway.syncMissingHostApiKey'))

  const { resolveByokHttpWire } = await import('../llm/aiProviders.ts')
  const wire = protocolWireById(resolveByokHttpWire(apiSettings))

  if (wire.id === 'messages') {
    const root = baseUrl
      .replace(/\/v1\/messages$/i, '')
      .replace(/\/messages$/i, '')
      .replace(/\/v1$/i, '')
    await upsertGatewayCredential('sepzok-llm', {
      type: 'headers',
      headers: {
        'x-api-key': apiKey,
        ...wire.gatewayHeaders,
      },
    })
    await upsertGatewayConnection({
      id: 'sepzok-llm',
      type: 'http',
      provider: wire.gatewayProvider,
      enabled: true,
      label: '宿主 LLM（消息接口）',
      baseUrl: root,
      defaultModel: model || anthropicPreset.defaultModel,
      credentialRef: 'sepzok-llm',
      routes: [
        {
          name: 'chat_completions',
          method: 'POST',
          path: wire.gatewayPath,
          readOnly: true,
          confirmRequired: false,
          invokeStyle: 'anthropic_messages',
        },
      ],
    })
    return {
      ok: true,
      message: t('errors.gateway.syncHostOk', {
        baseUrl: root,
        model: model || 'default',
      }),
    }
  }

  await upsertGatewayCredential('sepzok-llm', {
    type: 'bearer',
    token: apiKey,
  })
  await upsertGatewayConnection({
    id: 'sepzok-llm',
    type: 'http',
    provider: wire.gatewayProvider,
    enabled: true,
    label: '宿主 LLM（对话补全接口）',
    baseUrl,
    defaultModel: model || defaultByokPreset.defaultModel,
    credentialRef: 'sepzok-llm',
    routes: [
      {
        name: 'chat_completions',
        method: 'POST',
        path: wire.gatewayPath,
        readOnly: true,
        confirmRequired: false,
        invokeStyle: 'openai_chat',
      },
    ],
  })

  return {
    ok: true,
    message: t('errors.gateway.syncHostOk', {
      baseUrl,
      model: model || 'default',
    }),
  }
}

/** Sync sepzok-llm when host AI is ready; skip (do not throw) when prereqs are missing. */
export async function syncHostLlmToGatewayIfReady(
  apiSettings: ApiSettings = loadSettings(),
): Promise<SyncLlmOutcome> {
  await ensureNativeGatewayPaired()
  apiSettings = hostDialogueSettings(apiSettings)
  const prereq = resolveLlmSyncPrereq({
    paired: isGatewayPaired(),
    useProxy: hostLlmUsesProxy(apiSettings),
    cloudEnabled: isCloudEnabled(),
    apiBase: getCloudApiBase(),
    session: getCloudSessionToken(),
    baseUrl: apiSettings.baseUrl,
    apiKey: apiSettings.apiKey,
  })
  if (prereq.ready === false) {
    const { noteSyncSkip } = await import('../capability/kernel.ts')
    noteSyncSkip('sepzok-llm', prereq.reason, llmSyncSkipMessage(prereq.reason))
    return { status: 'skipped', reason: prereq.reason }
  }
  try {
    const sync = await syncHostLlmToGateway(apiSettings)
    const { noteSyncOk } = await import('../capability/kernel.ts')
    noteSyncOk('sepzok-llm')
    return { status: 'ok', message: sync.message }
  } catch (err) {
    const message =
      err instanceof Error ? err.message : t('errors.gateway.syncLlmFailed')
    const { noteSyncError } = await import('../capability/kernel.ts')
    noteSyncError('sepzok-llm', message)
    return { status: 'error', message }
  }
}

