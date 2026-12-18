import { t } from '../../i18n/runtime.ts'
import { appendOnDeviceRuntimeLog } from '../../ondevice/runtimeLog.ts'
import { getOnDeviceModel, modelHasVision } from './catalog.ts'
import { chatOnDeviceLlm, canUseOnDeviceLlm } from './infer.ts'
import { loadOnDeviceLlmPrefs } from './prefs.ts'

export const VISION_TEST_DEFAULT_PROMPT = '图里有什么？请用一两句话说明。'
export const VISION_TEST_MAX_TOKENS = 64

export type VisionTestAvailability = {
  ready: boolean
  modelId: string
  blocked?: string
}

export function isOnDeviceVisionModelId(id: string): boolean {
  return modelHasVision(getOnDeviceModel(id))
}

export function resolveVisionTestModelId(input: {
  installedModelIds: string[]
  activeModelId?: string
  preferredModelId?: string
}): string {
  const installed = input.installedModelIds.filter(Boolean)
  const preferred = input.preferredModelId?.trim() || ''
  if (preferred && installed.includes(preferred) && isOnDeviceVisionModelId(preferred)) {
    return preferred
  }
  const active = input.activeModelId?.trim() || ''
  if (active && installed.includes(active) && isOnDeviceVisionModelId(active)) {
    return active
  }
  return installed.find((id) => isOnDeviceVisionModelId(id)) || ''
}

export function resolveVisionTestAvailability(input?: {
  installedModelIds?: string[]
  activeModelId?: string
  preferredModelId?: string
}): VisionTestAvailability {
  if (!canUseOnDeviceLlm()) {
    return { ready: false, modelId: '', blocked: t('settings.ondevice.androidOnly') }
  }
  const prefs = loadOnDeviceLlmPrefs()
  const modelId = resolveVisionTestModelId({
    installedModelIds: input?.installedModelIds ?? prefs.installedModelIds,
    activeModelId: input?.activeModelId ?? prefs.activeModelId,
    preferredModelId: input?.preferredModelId,
  })
  if (!modelId) {
    return {
      ready: false,
      modelId: '',
      blocked: t('settings.ondevice.visionTestNeedDownload'),
    }
  }
  return { ready: true, modelId }
}

export function buildVisionTestMessages(
  dataUrl: string,
  prompt = VISION_TEST_DEFAULT_PROMPT,
): Array<{ role: string; content: Array<Record<string, unknown>> }> {
  const text = prompt.trim() || VISION_TEST_DEFAULT_PROMPT
  return [
    {
      role: 'user',
      content: [
        { type: 'image_url', image_url: { url: dataUrl } },
        { type: 'text', text },
      ],
    },
  ]
}

export async function runOnDeviceVisionTest(input: {
  dataUrl: string
  modelId?: string
  prompt?: string
  onToken?: (text: string) => void
}): Promise<{ text: string; modelId: string }> {
  const avail = resolveVisionTestAvailability({ preferredModelId: input.modelId })
  if (!avail.ready) {
    const blocked = avail.blocked || t('settings.ondevice.visionTestFailed')
    appendOnDeviceRuntimeLog({
      kind: 'llm',
      level: 'e',
      message: `vision test blocked ${blocked}`,
    })
    throw new Error(blocked)
  }
  appendOnDeviceRuntimeLog({
    kind: 'llm',
    message: `vision test start id=${avail.modelId}`,
  })
  try {
    const chatOut = await chatOnDeviceLlm({
      messages: buildVisionTestMessages(input.dataUrl, input.prompt),
      modelId: avail.modelId,
      maxTokens: VISION_TEST_MAX_TOKENS,
      onToken: input.onToken,
    })
    const trimmed = chatOut.text.trim()
    if (!trimmed) {
      appendOnDeviceRuntimeLog({
        kind: 'llm',
        level: 'w',
        message: `vision test empty id=${avail.modelId}`,
      })
      throw new Error(t('settings.ondevice.visionTestEmpty'))
    }
    appendOnDeviceRuntimeLog({
      kind: 'llm',
      message: `vision test ok id=${avail.modelId} chars=${trimmed.length}`,
    })
    return { text: trimmed, modelId: avail.modelId }
  } catch (err) {
    if (err instanceof Error && err.message === t('settings.ondevice.visionTestEmpty')) {
      throw err
    }
    appendOnDeviceRuntimeLog({
      kind: 'llm',
      level: 'e',
      message: `vision test fail id=${avail.modelId} ${
        err instanceof Error ? err.message : String(err)
      }`,
    })
    throw err
  }
}
