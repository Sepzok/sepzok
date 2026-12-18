/** Remembered confirm / dismiss choices that settings can turn back on. */

import {
  loadSkipOpenTrialConfirm,
  saveSkipOpenTrialConfirm,
} from './officialTemplates/trial.ts'

/** First-ask dialogs learn a preference; remember it unless the user unchecks. */
export const REMEMBER_CHOICE_DEFAULT = true

export const REMEMBERED_CHOICE_IDS = ['trial-ask'] as const

export type RememberedChoiceId = (typeof REMEMBERED_CHOICE_IDS)[number]

export type RememberedChoice = {
  id: RememberedChoiceId
  titleKey: string
  hintKey: string
  checked: boolean
}

export function loadRememberedChoice(_id: RememberedChoiceId): boolean {
  return !loadSkipOpenTrialConfirm()
}

export function saveRememberedChoice(
  id: RememberedChoiceId,
  checked: boolean,
): void {
  if (id === 'trial-ask') saveSkipOpenTrialConfirm(!checked)
}

export function listRememberedChoices(): RememberedChoice[] {
  return [
    {
      id: 'trial-ask',
      titleKey: 'chrome.remember.trialAsk',
      hintKey: 'chrome.remember.trialAskHint',
      checked: loadRememberedChoice('trial-ask'),
    },
  ]
}
