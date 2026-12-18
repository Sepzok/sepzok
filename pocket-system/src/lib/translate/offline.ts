import { defaultModelIdForCapabilityTier } from '../llm/ondevice/tiers.ts'
import { chatOnDeviceLlm } from '../llm/ondevice/infer.ts'
import { t } from '../i18n/runtime.ts'
import {
  TRANSLATE_MAX_TOKENS,
  buildTranslatePrompt,
  stripTranslateArtifacts,
  type TranslateLang,
} from './prompt.ts'

export async function translateOffline(input: {
  text: string
  from: TranslateLang
  to: TranslateLang
}): Promise<string> {
  const raw = await chatOnDeviceLlm({
    modelId: defaultModelIdForCapabilityTier('standard'),
    maxTokens: TRANSLATE_MAX_TOKENS,
    enableThinking: false,
    messages: [{ role: 'user', content: buildTranslatePrompt(input.text, input.from, input.to) }],
  })
  const text = stripTranslateArtifacts(raw.text)
  if (!text) throw new Error(t('errors.translate.failed'))
  return text
}
