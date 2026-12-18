import { getCloudSessionToken, isCloudEnabled } from '../cloud/index.ts'
import { prefersOfficialCloud } from '../cloud/preferOfficialCloud.ts'
import { isOfficialAiProviderAvailable } from '../cloud/serviceProfile.ts'
import { isGatewayPaired } from '../gateway/client.ts'
import { syncHostLlmToGateway } from '../gateway/syncLlm.ts'
import { t } from '../i18n/runtime.ts'
import { loadSettings } from '../settings.ts'
import { POCKET_OFFICIAL_PROVIDER_ID } from './aiProviders.ts'
import { readOnDeviceLlmRuntimeStatus } from './ondevice/infer.ts'
import { isOnDeviceModelId } from './ondevice/ids.ts'
import {
  ONDEVICE_IMPORTED_MODEL_ID,
  loadOnDeviceLlmPrefs,
  saveOnDeviceLlmPrefs,
  type OnDeviceLlmPrefs,
} from './ondevice/prefs.ts'

export const LLM_OFFICIAL_OPTION_ID = POCKET_OFFICIAL_PROVIDER_ID

export type LlmProviderOption = {
  id: string
  label: string
  kind: 'cloud'
  modelId?: string
  installed: boolean
  ready: boolean
  hint?: string
}

export type LlmProvidersView = {
  selectedId: string
  options: LlmProviderOption[]
}

export function isOfficialLlmCloudReady(
  login: {
    enabled: boolean
    hasSession: boolean
    officialAvailable: boolean
  } = {
    enabled: isCloudEnabled(),
    hasSession: Boolean(getCloudSessionToken()),
    officialAvailable: isOfficialAiProviderAvailable() && prefersOfficialCloud(),
  },
): boolean {
  return login.enabled && login.hasSession && login.officialAvailable
}

function cloudLoginReady(): boolean {
  return isOfficialLlmCloudReady()
}

export function buildLlmProvidersView(): LlmProvidersView {
  const cloudOk = cloudLoginReady()
  return {
    selectedId: LLM_OFFICIAL_OPTION_ID,
    options: [
      {
        id: LLM_OFFICIAL_OPTION_ID,
        label: t('settings.ai.channel.official'),
        kind: 'cloud',
        installed: true,
        ready: cloudOk,
        hint: cloudOk ? undefined : t('errors.chat.proxyCloudDisabled'),
      },
    ],
  }
}

/** Union native installed model ids into stored prefs (never drop imported / extras). */
export function refreshOnDeviceLlmPrefsFromNative(
  deps: {
    readStatus?: typeof readOnDeviceLlmRuntimeStatus
  } = {},
): OnDeviceLlmPrefs {
  const readStatus = deps.readStatus ?? readOnDeviceLlmRuntimeStatus
  const status = readStatus()
  if (!status) return loadOnDeviceLlmPrefs()
  const installed = [
    ...new Set(
      status.installedModelIds.filter(
        (id) => isOnDeviceModelId(id) || id === ONDEVICE_IMPORTED_MODEL_ID,
      ),
    ),
  ]
  const cur = loadOnDeviceLlmPrefs()
  if (!installed.length) return cur
  const merged = [...new Set([...cur.installedModelIds, ...installed])]
  const same =
    merged.length === cur.installedModelIds.length &&
    merged.every((id) => cur.installedModelIds.includes(id))
  if (same) return cur
  return saveOnDeviceLlmPrefs({ installedModelIds: merged })
}

export async function resolveLlmProvidersView(): Promise<LlmProvidersView> {
  return buildLlmProvidersView()
}

export async function selectLlmProvider(
  optionId: string,
  deps: {
    sync?: (settings?: ReturnType<typeof loadSettings>) => Promise<unknown>
    paired?: () => boolean
  } = {},
): Promise<LlmProvidersView> {
  const trimmed = String(optionId || '').trim()
  if (!trimmed) {
    throw new Error(t('settings.ai.provider.missing'))
  }

  if (trimmed !== LLM_OFFICIAL_OPTION_ID) {
    throw new Error(`未知对话模型：${trimmed}`)
  }

  const paired = deps.paired ?? isGatewayPaired
  if (paired()) {
    const sync = deps.sync ?? syncHostLlmToGateway
    const next = loadSettings()
    await sync(next)
  }
  return buildLlmProvidersView()
}
