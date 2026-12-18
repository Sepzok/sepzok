import { FUSION_CARRIER_LOGIN_BUILD } from '../../../cloud/carrierLoginGate.ts'
import { chromeEn as chromeEnBase } from './chrome.ts'
import { settingsEn as settingsEnBase } from './settings.ts'
import { helpEn } from './help.ts'
import { libraryEn as libraryEnBase } from './library.ts'
import { studioEn as studioEnBase } from './studio.ts'
import { promptsEn } from './prompts.ts'
import { errorsEn as errorsEnBase } from './errors.ts'
import { composerVoiceEn } from './composer.voice.ts'
import {
  domesticChromeEn,
  domesticErrorsEn,
  domesticSettingsEn,
} from './domestic.ts'

/** Domestic-only keys follow the carrier-login build gate; open builds drop them. */
export const chromeEn: Record<string, string> = {
  ...chromeEnBase,
  ...(FUSION_CARRIER_LOGIN_BUILD ? domesticChromeEn : {}),
}

export const settingsEn: Record<string, string> = {
  ...settingsEnBase,
  ...(FUSION_CARRIER_LOGIN_BUILD ? domesticSettingsEn : {}),
}

export const errorsEn: Record<string, string> = {
  ...errorsEnBase,
  ...(FUSION_CARRIER_LOGIN_BUILD ? domesticErrorsEn : {}),
}


function prefixVoice(
  prefix: string,
  src: Record<string, string>,
): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(src)) out[`${prefix}.${k}`] = v
  return out
}

const studioComposerVoiceEn = prefixVoice('studio.composer', composerVoiceEn)
const libraryAssistantVoiceEn = prefixVoice('library.assistant', composerVoiceEn)

export const studioEn: Record<string, string> = {
  ...studioEnBase,
  ...studioComposerVoiceEn,
}

export const libraryEn: Record<string, string> = {
  ...libraryEnBase,
  ...libraryAssistantVoiceEn,
}

export {
  helpEn,
  promptsEn,
  composerVoiceEn,
  studioComposerVoiceEn,
  libraryAssistantVoiceEn,
}
