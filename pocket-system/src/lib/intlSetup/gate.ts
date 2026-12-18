/**
 * First-run locale hold. The channel bakes which Android builds hold,
 * and the hold uses only whether the host has injected a label.
 */
import { isAndroidShell } from '../platformShell.ts'
import {
  channelConfig,
  injectedDistributionLabel,
  type LocaleGate,
} from '../capability/query.ts'
import { readLocaleChosen } from '../i18n/storage.ts'

export type IntlLocaleHoldInput = {
  chosen: boolean
  androidShell: boolean
  localeGate: LocaleGate
  /** True after the host sets __sepzokDistribution. */
  injected: boolean
}

export function readInjectedDistribution(): string | null {
  return injectedDistributionLabel()
}

export function shouldHoldIntlLocale(input: IntlLocaleHoldInput): boolean {
  if (input.chosen || !input.androidShell) return false
  if (input.localeGate === 'full') return true
  return input.localeGate === 'other' && !input.injected
}

export function shouldReleaseIntlLocaleHold(input: IntlLocaleHoldInput): boolean {
  if (input.chosen || !input.androidShell) return false
  return input.localeGate === 'other' && input.injected
}

export function shouldShowIntlSetup(input: IntlLocaleHoldInput): boolean {
  return (
    input.androidShell &&
    !input.chosen &&
    input.localeGate === 'full' &&
    input.injected
  )
}

export function liveIntlLocaleHoldInput(): IntlLocaleHoldInput {
  let androidShell = false
  try {
    androidShell = isAndroidShell()
  } catch {
    androidShell = false
  }
  return {
    chosen: readLocaleChosen(),
    androidShell,
    localeGate: channelConfig().localeGate,
    injected: injectedDistributionLabel() != null,
  }
}

export function liveIntlLocaleHold(): boolean {
  return shouldHoldIntlLocale(liveIntlLocaleHoldInput())
}

export function isIntlFullAndroidShell(
  input: Pick<IntlLocaleHoldInput, 'androidShell' | 'localeGate' | 'injected'> = liveIntlLocaleHoldInput(),
): boolean {
  return input.androidShell && input.localeGate === 'full' && input.injected
}
