/** Domestic-only copy (carrier one-tap sign-in, APP 备案).
 *
 * Merged into the locale catalogs only behind FUSION_CARRIER_LOGIN_BUILD, so
 * builds without the domestic carrier login plugin drop these keys and the
 * module entirely. Key list locked by src/lib/cloud/fusionGate.test.ts.
 */

export const domesticChromeZh: Record<string, string> = {
  'chrome.inviteGate.fusionLogin': '手机号码登录',
}

export const domesticSettingsZh: Record<string, string> = {
  'settings.hub.about.previewWithFiling': '版本、协议、许可和备案',
  'settings.cloud.account.fusionLogin': '手机号码登录',
}

export const domesticErrorsZh: Record<string, string> = {
  'errors.cloud.fusionNeedOfficialApp':
    '请使用随造官方安装包登录，网页与预览包不支持本机号码认证',
  'errors.cloud.fusionCancelled': '登录已取消，请重试',
}
