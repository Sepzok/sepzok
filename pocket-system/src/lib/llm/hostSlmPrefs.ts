/**
 * On-device short reply picker — never lists official / BYOK LLM backends.
 */
import { ensureNativeGatewayPaired } from '../gateway/client.ts'
import { syncHostSlmToGateway } from '../gateway/syncSlm.ts'
import { t } from '../i18n/runtime.ts'
import { loadSettings, saveSettings } from '../settings.ts'
import { projectLegacyFields } from './aiProviders.ts'
import { bindSlmOnDevice } from './languageSlots.ts'
import { ONDEVICE_MODELS } from './ondevice/catalog.ts'
import { canUseOnDeviceLlm } from './ondevice/infer.ts'
import { isOnDeviceModelId } from './ondevice/ids.ts'
import {
  ONDEVICE_IMPORTED_MODEL_ID,
  loadOnDeviceLlmPrefs,
  saveOnDeviceLlmPrefs,
  type OnDeviceLlmPrefs,
} from './ondevice/prefs.ts'
import { refreshOnDeviceLlmPrefsFromNative } from './hostLlmPrefs.ts'

export type SlmProviderOption = {
  id: string
  label: string
  kind: 'ondevice'
  modelId: string
  installed: boolean
  ready: boolean
  hint?: string
}

export type SlmProvidersView = {
  selectedId: string
  options: SlmProviderOption[]
}

function modelLabel(modelId: string): string {
  const entry = ONDEVICE_MODELS.find((m) => m.id === modelId)
  if (!entry) return modelId
  const key = entry.titleKey
  const translated = t(key)
  return translated !== key ? translated : modelId
}

function resolveSelectedId(prefs: OnDeviceLlmPrefs): string {
  const active = prefs.activeModelId.trim()
  if (active && prefs.installedModelIds.includes(active)) return active
  return prefs.installedModelIds[0] || ''
}

export function buildSlmProvidersView(
  prefs: OnDeviceLlmPrefs = loadOnDeviceLlmPrefs(),
): SlmProvidersView {
  const options: SlmProviderOption[] = []
  for (const model of ONDEVICE_MODELS) {
    const installed = prefs.installedModelIds.includes(model.id)
    const ready = installed && canUseOnDeviceLlm()
    options.push({
      id: model.id,
      label: modelLabel(model.id),
      kind: 'ondevice',
      modelId: model.id,
      installed,
      ready,
      hint: ready
        ? undefined
        : installed
          ? t('settings.ondevice.androidOnly')
          : t('settings.ondevice.hint'),
    })
  }
  return {
    selectedId: resolveSelectedId(prefs),
    options,
  }
}

export async function resolveSlmProvidersView(): Promise<SlmProvidersView> {
  return buildSlmProvidersView(refreshOnDeviceLlmPrefsFromNative())
}

function persistSlmSelection(modelId: string) {
  const prefs = saveOnDeviceLlmPrefs({
    activeModelId: modelId,
    lightAppUsesOnDevice: true,
  })
  const next = bindSlmOnDevice(loadSettings(), modelId)
  const legacy = projectLegacyFields(next)
  const saved = { ...next, ...legacy }
  saveSettings(saved)
  return { settings: saved, prefs }
}

export async function selectReplyProvider(
  optionId: string,
  deps: {
    sync?: () => Promise<unknown>
  } = {},
): Promise<SlmProvidersView> {
  const trimmed = String(optionId || '').trim()
  if (!trimmed) {
    throw new Error(t('settings.ai.provider.missing'))
  }
  if (!isOnDeviceModelId(trimmed) && trimmed !== ONDEVICE_IMPORTED_MODEL_ID) {
    throw new Error(`未知本机模型：${trimmed}`)
  }

  const sync = deps.sync ?? syncHostSlmToGateway
  await ensureNativeGatewayPaired()

  const prefs = refreshOnDeviceLlmPrefsFromNative()
  if (!prefs.installedModelIds.includes(trimmed)) {
    throw new Error(t('errors.chat.ondeviceUnavailable'))
  }
  persistSlmSelection(trimmed)
  await sync()
  return buildSlmProvidersView(loadOnDeviceLlmPrefs())
}
