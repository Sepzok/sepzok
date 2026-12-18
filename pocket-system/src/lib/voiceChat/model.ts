import { t } from '../i18n/runtime.ts'
import { POCKET_OFFICIAL_PROVIDER_ID } from '../llm/aiProviders.ts'
import { getOnDeviceModel } from '../llm/ondevice/catalog.ts'
import { readOnDeviceLlmRuntimeStatus } from '../llm/ondevice/infer.ts'
import { loadOnDeviceLlmPrefs } from '../llm/ondevice/prefs.ts'
import { resolveOnDeviceChatModelId } from '../llm/ondevice/resolveChatModel.ts'
import { resolveEffortModel } from '../llm/resolveEffortModel.ts'
import { loadSettings } from '../settings.ts'
import type { ApiSettings } from '../../types.ts'
import {
  chatNetworkSettings,
  resolveHostVoiceChatRoute,
  type VoiceChatRoute,
} from './route.ts'

export function stripModelParenLabel(label: string): string {
  return label.replace(/[（(][^）)]*[）)]/g, '').replace(/\s+/g, ' ').trim()
}

export function shortOfficialModelLabel(
  modelId: string,
  translate: (key: string) => string = t,
): string {
  const id = modelId.trim().toLowerCase()
  if (!id) return ''
  const key = id.includes('plus')
    ? 'settings.ai.official.model.plus'
    : id.includes('flash')
      ? 'settings.ai.official.model.flash'
      : ''
  if (key) {
    const named = stripModelParenLabel(translate(key))
    if (named) return named
  }
  return modelId.trim()
}

export function shortOnDeviceModelLabel(
  modelId: string,
  translate: (key: string) => string = t,
): string {
  const id = modelId.trim()
  if (!id) return ''
  const entry = getOnDeviceModel(id)
  if (!entry) return id
  const title = translate(entry.titleKey)
  return title !== entry.titleKey ? title : id
}

export function resolveLiveChatModelLabel(input: {
  route: VoiceChatRoute
  officialModelId?: string
  officialByok?: boolean
  ondeviceModelId?: string
  translate?: (key: string) => string
}): string {
  const translate = input.translate ?? t
  if (input.route === 'none') return ''
  if (input.route === 'official') {
    const modelId = input.officialModelId?.trim() || ''
    if (!modelId) return ''
    if (input.officialByok) return modelId
    return shortOfficialModelLabel(modelId, translate)
  }
  return shortOnDeviceModelLabel(input.ondeviceModelId || '', translate)
}

function officialChatModelId(settings: ApiSettings): {
  modelId: string
  byok: boolean
} {
  const tier = settings.effortTier || 'standard'
  const binding = settings.effortBindings?.[tier]
  if (binding?.modelId?.trim()) {
    return {
      modelId: binding.modelId.trim(),
      byok: Boolean(
        binding.providerId &&
          binding.providerId !== POCKET_OFFICIAL_PROVIDER_ID,
      ),
    }
  }
  return {
    modelId: resolveEffortModel(settings, tier) || settings.model || '',
    byok: false,
  }
}

/** 语音对话当前回复模型的短名，不含听写。 */
export function resolveLiveChatModelLabelFromHost(): string {
  const route = resolveHostVoiceChatRoute()
  if (route === 'none') return ''
  if (route === 'official') {
    const settings = chatNetworkSettings(loadSettings())
    const { modelId, byok } = officialChatModelId(settings)
    return resolveLiveChatModelLabel({
      route,
      officialModelId: modelId,
      officialByok: byok,
    })
  }
  const prefs = loadOnDeviceLlmPrefs()
  const modelId = resolveOnDeviceChatModelId({
    activeModelId: prefs.activeModelId,
    installedModelIds: prefs.installedModelIds,
    loadedModelId: readOnDeviceLlmRuntimeStatus()?.loadedModelId ?? '',
  })
  return resolveLiveChatModelLabel({
    route,
    ondeviceModelId: modelId,
  })
}
