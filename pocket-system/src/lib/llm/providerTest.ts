/**
 * Per-provider AI quick test — official, BYOK (local key), and on-device.
 * Official / BYOK use the same `testConnection` → `postChatCompletions` path
 * as online chat. On-device stays on `chatOnDeviceLlm`.
 */
import { isByokHttpProviderKind } from './protocolWireRegistry.ts'
import { getCloudSessionToken, isCloudEnabled } from '../cloud/index.ts'
import { isOfficialAiProviderAvailable } from '../cloud/serviceProfile.ts'
import { reportCapabilityTestFailure } from '../diagnostics/capabilityTestReport.ts'
import type { CapabilityTestRoute } from '../diagnostics/capabilityTestReport.ts'
import { t } from '../i18n/runtime.ts'
import { testConnection } from '../chatClient.ts'
import type { ApiSettings, AiProviderConfig } from '../../types.ts'
import {
  createOnDeviceProvider,
  DEFAULT_BYOK_PROVIDER_ID,
  findModel,
  findProvider,
  ONDEVICE_PROVIDER_ID,
  POCKET_OFFICIAL_PROVIDER_ID,
} from './aiProviders.ts'
import {
  canUseOnDeviceLlm,
  chatOnDeviceLlm,
  requireOnDeviceChatReply,
} from './ondevice/infer.ts'
import { loadOnDeviceLlmPrefs } from './ondevice/prefs.ts'
import { appendOnDeviceRuntimeLog } from '../ondevice/runtimeLog.ts'
import { ondeviceEngineByModality } from '../capability/ondeviceEngines.generated.ts'

export type AiProviderTestAvailability = {
  ready: boolean
  blocked?: string
}

export function ensureOnDeviceProviderInSettings(
  settings: ApiSettings,
): ApiSettings {
  if (settings.providers.some((p) => p.id === ONDEVICE_PROVIDER_ID)) {
    return settings
  }
  return {
    ...settings,
    providers: [...settings.providers, createOnDeviceProvider()],
  }
}

export function pickProviderTestModel(
  provider: AiProviderConfig,
  modelId?: string,
): string {
  if (modelId) {
    const picked = findModel(provider, modelId)
    if (picked) return picked.id
  }
  return provider.models[0]?.id?.trim() || ''
}

export function settingsForProviderTest(
  settings: ApiSettings,
  providerId: string,
  modelId?: string,
): ApiSettings {
  const base =
    providerId === ONDEVICE_PROVIDER_ID
      ? ensureOnDeviceProviderInSettings(settings)
      : settings
  const provider = findProvider(base.providers, providerId)
  if (!provider) {
    throw new Error(t('settings.ai.provider.missing'))
  }
  const mid = pickProviderTestModel(provider, modelId)
  if (!mid) {
    throw new Error(t('errors.chat.missingModel'))
  }

  if (provider.kind === 'ondevice') {
    return {
      ...base,
      model: mid,
      aiTransport: 'ondevice',
      baseUrl: '',
      apiKey: '',
      effortBindings: {
        ...base.effortBindings,
        standard: {
          providerId: ONDEVICE_PROVIDER_ID,
          modelId: mid,
        },
      },
    }
  }
  if (provider.kind === 'pocket_official') {
    return {
      ...base,
      model: mid,
      aiTransport: 'pocket_proxy',
      baseUrl: '',
      apiKey: '',
      effortBindings: {
        ...base.effortBindings,
        standard: {
          providerId: POCKET_OFFICIAL_PROVIDER_ID,
          modelId: mid,
        },
      },
    }
  }
  const model = findModel(provider, mid)!
  return {
    ...base,
    model: mid,
    aiTransport: 'byok',
    baseUrl: (model.baseUrl || provider.baseUrl || '').replace(/\/$/, ''),
    apiKey: provider.apiKey || '',
    effortBindings: {
      ...base.effortBindings,
      standard: {
        providerId: provider.id,
        modelId: mid,
      },
    },
  }
}

export function resolveAiProviderTestAvailability(
  settings: ApiSettings,
  providerId: string,
  modelId?: string,
): AiProviderTestAvailability {
  const base =
    providerId === ONDEVICE_PROVIDER_ID
      ? ensureOnDeviceProviderInSettings(settings)
      : settings
  const provider = findProvider(base.providers, providerId)
  if (!provider) {
    return { ready: false, blocked: t('settings.ai.provider.missing') }
  }

  if (provider.kind === 'ondevice') {
    if (!canUseOnDeviceLlm()) {
      return { ready: false, blocked: t('settings.ondevice.androidOnly') }
    }
    const prefs = loadOnDeviceLlmPrefs()
    const mid =
      pickProviderTestModel(provider, modelId || prefs.activeModelId) ||
      prefs.activeModelId
    if (!mid || !prefs.installedModelIds.includes(mid)) {
      return { ready: false, blocked: t('errors.chat.ondeviceUnavailable') }
    }
    return { ready: true }
  }

  if (provider.kind === 'pocket_official') {
    if (!isOfficialAiProviderAvailable()) {
      return { ready: false, blocked: t('settings.ai.provider.unavailable') }
    }
    if (!isCloudEnabled() || !getCloudSessionToken()) {
      return { ready: false, blocked: t('errors.chat.proxyCloudDisabled') }
    }
    if (!pickProviderTestModel(provider, modelId)) {
      return { ready: false, blocked: t('errors.chat.missingModel') }
    }
    return { ready: true }
  }

  const mid = pickProviderTestModel(provider, modelId)
  if (!mid) {
    return { ready: false, blocked: t('errors.chat.missingModel') }
  }
  const model = findModel(provider, mid)!
  const baseUrl = (model.baseUrl || provider.baseUrl || '').trim()
  const apiKey = (provider.apiKey || '').trim()
  if (!baseUrl) {
    return { ready: false, blocked: t('errors.chat.missingBaseUrl') }
  }
  if (!apiKey) {
    return { ready: false, blocked: t('errors.chat.missingApiKey') }
  }
  return { ready: true }
}

export function providerIdForLlmHostPlugin(
  settings: ApiSettings,
  pluginId: string,
): string | null {
  switch (pluginId) {
    case 'llm-online':
      return POCKET_OFFICIAL_PROVIDER_ID
    case ondeviceEngineByModality('llm').slotBackendId:
      return ONDEVICE_PROVIDER_ID
    case 'llm-local': {
      const withKey = settings.providers.find(
        (p) => isByokHttpProviderKind(p.kind) && p.apiKey?.trim(),
      )
      if (withKey) return withKey.id
      const primary = findProvider(settings.providers, DEFAULT_BYOK_PROVIDER_ID)
      if (primary && isByokHttpProviderKind(primary.kind)) {
        return primary.id
      }
      return (
        settings.providers.find(
          (p) => isByokHttpProviderKind(p.kind),
        )?.id ?? null
      )
    }
    default:
      return null
  }
}

/** MiniCPM / Qwen think tags can consume a tiny cap; 8 tokens often strip to empty. */
export const ONDEVICE_PROVIDER_TEST_MAX_TOKENS = 64

export function llmTestRoute(providerId?: string): CapabilityTestRoute {
  if (providerId === ONDEVICE_PROVIDER_ID) return 'ondevice'
  if (providerId === POCKET_OFFICIAL_PROVIDER_ID) return 'cloud'
  return 'direct'
}

export function formatAiProviderTestOk(model: string, reply: string): string {
  return t('settings.ai.msg.testOkShort', {
    model,
    reply: reply.slice(0, 80),
  })
}

export function formatAiProviderTestFail(model: string, error: string): string {
  return t('settings.ai.msg.testFailed', { model, error })
}

export async function invokeOfficialOrByokProviderTest(
  snap: ApiSettings,
  deps: {
    testConnection?: typeof testConnection
  } = {},
): Promise<string> {
  const run = deps.testConnection ?? testConnection
  const text = await run(snap)
  return text.trim() || t('errors.chat.connectionOk')
}

function reportLlmTestFailure(
  err: unknown,
  providerId: string,
  modelId?: string,
  uiMessage?: string,
): void {
  reportCapabilityTestFailure(err, {
    area: 'llm',
    source: 'settings',
    route: llmTestRoute(providerId),
    providerId,
    modelId,
    uiMessage,
  })
}

export async function testAiProvider(
  settings: ApiSettings,
  providerId: string,
  modelId?: string,
  deps: {
    testConnection?: typeof testConnection
    chatOnDevice?: typeof chatOnDeviceLlm
  } = {},
): Promise<string> {
  const avail = resolveAiProviderTestAvailability(settings, providerId, modelId)
  if (!avail.ready) {
    const err = new Error(avail.blocked || t('settings.ai.providerTest.failed'))
    if (providerId === ONDEVICE_PROVIDER_ID) {
      appendOnDeviceRuntimeLog({
        kind: 'llm',
        level: 'e',
        message: `trial blocked ${err.message}`,
      })
    }
    reportLlmTestFailure(err, providerId, modelId, err.message)
    throw err
  }
  const snap = settingsForProviderTest(settings, providerId, modelId)
  if (providerId === ONDEVICE_PROVIDER_ID) {
    appendOnDeviceRuntimeLog({
      kind: 'llm',
      message: `trial start id=${snap.model} route=${llmTestRoute(providerId)}`,
    })
  }

  try {
    if (providerId === ONDEVICE_PROVIDER_ID) {
      const chatOnDevice = deps.chatOnDevice ?? chatOnDeviceLlm
      const chatOut = await chatOnDevice({
        messages: [{ role: 'user', content: 'Reply with exactly: ok' }],
        maxTokens: ONDEVICE_PROVIDER_TEST_MAX_TOKENS,
        modelId: snap.model,
      })
      const out = requireOnDeviceChatReply(chatOut.text)
      appendOnDeviceRuntimeLog({
        kind: 'llm',
        message: `trial ok id=${snap.model} chars=${out.length}`,
      })
      return out
    }

    return invokeOfficialOrByokProviderTest(snap, deps)
  } catch (err) {
    const ui =
      err instanceof Error ? err.message : String(err ?? t('settings.ai.providerTest.failed'))
    if (providerId === ONDEVICE_PROVIDER_ID) {
      appendOnDeviceRuntimeLog({
        kind: 'llm',
        level: 'e',
        message: `trial fail id=${snap.model} ${ui}`,
      })
    }
    reportLlmTestFailure(err, providerId, snap.model, ui)
    throw err
  }
}
