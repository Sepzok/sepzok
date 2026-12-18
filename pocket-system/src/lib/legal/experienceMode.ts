/**
 * Experience mode: entered the app through the first-launch gate without
 * agreeing to the legal pack.
 *
 * China's PIPL art. 16 and 《常见类型移动互联网应用程序必要个人信息范围规定》
 * art. 4 forbid denying the basic service because a person declined the
 * processing of (non-necessary) personal information, so declining must still
 * let people use what runs without it. Everything that touches an account,
 * official models or cloud stays behind `hasLegalAccepted()` and asks for
 * consent where it is first needed.
 */
const KEY = 'sepzok.legal.experienceMode'

export function isExperienceMode(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export function enterExperienceMode(): void {
  try {
    localStorage.setItem(KEY, '1')
  } catch {
    // Storage disabled: the gate simply asks again next launch.
  }
}

export function clearExperienceMode(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Nothing to clear.
  }
}
