import { FUSION_CARRIER_LOGIN_BUILD } from '../../../cloud/carrierLoginGate.ts'
import { chromeZh as chromeZhBase } from './chrome.ts'
import { settingsZh as settingsZhBase } from './settings.ts'
import { helpZh } from './help.ts'
import { libraryZh as libraryZhBase } from './library.ts'
import { studioZh as studioZhBase } from './studio.ts'
import { promptsZh } from './prompts.ts'
import { errorsZh as errorsZhBase } from './errors.ts'
import { composerVoiceZh } from './composer.voice.ts'
import {
  domesticChromeZh,
  domesticErrorsZh,
  domesticSettingsZh,
} from './domestic.ts'

/** Domestic-only keys follow the carrier-login build gate; open builds drop them. */
export const chromeZh: Record<string, string> = {
  ...chromeZhBase,
  ...(FUSION_CARRIER_LOGIN_BUILD ? domesticChromeZh : {}),
}

export const settingsZh: Record<string, string> = {
  ...settingsZhBase,
  ...(FUSION_CARRIER_LOGIN_BUILD ? domesticSettingsZh : {}),
}

export const errorsZh: Record<string, string> = {
  ...errorsZhBase,
  ...(FUSION_CARRIER_LOGIN_BUILD ? domesticErrorsZh : {}),
}


function prefixVoice(
  prefix: string,
  src: Record<string, string>,
): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(src)) out[`${prefix}.${k}`] = v
  return out
}

const studioComposerVoiceZh = prefixVoice('studio.composer', composerVoiceZh)
const libraryAssistantVoiceZh = prefixVoice('library.assistant', composerVoiceZh)

export const studioZh: Record<string, string> = {
  ...studioZhBase,
  ...studioComposerVoiceZh,
}

export const libraryZh: Record<string, string> = {
  ...libraryZhBase,
  ...libraryAssistantVoiceZh,
}

export {
  helpZh,
  promptsZh,
  composerVoiceZh,
  studioComposerVoiceZh,
  libraryAssistantVoiceZh,
}
