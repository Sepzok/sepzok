/** Domestic-only copy (carrier one-tap sign-in, filing notice).
 *
 * Merged into the locale catalogs only behind FUSION_CARRIER_LOGIN_BUILD, so
 * builds without the domestic carrier login plugin drop these keys and the
 * module entirely. Key list locked by src/lib/cloud/fusionGate.test.ts.
 */

export const domesticChromeEn: Record<string, string> = {
  'chrome.inviteGate.fusionLogin': 'Sign in with phone number',
}

export const domesticSettingsEn: Record<string, string> = {
  'settings.hub.about.previewWithFiling':
    'Version, agreements, licenses, and filing',
  'settings.cloud.account.fusionLogin': 'Sign in with phone number',
}

export const domesticErrorsEn: Record<string, string> = {
  'errors.cloud.fusionNeedOfficialApp':
    'Sign in with the official Sepzok app. Web and preview builds cannot use carrier login.',
  'errors.cloud.fusionCancelled': 'Sign-in was cancelled. Try again.',
}
