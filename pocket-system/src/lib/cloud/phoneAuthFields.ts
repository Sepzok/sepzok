/** Which phone-login fields to show for the current public-config flags. */
export function phoneAuthVisibleFields(flags: {
  requiresInvite: boolean
  requiresSms: boolean
}): { showInvite: boolean; showSms: boolean; showSendSms: boolean } {
  return {
    showInvite: flags.requiresInvite === true,
    showSms: flags.requiresSms === true,
    showSendSms: flags.requiresSms === true,
  }
}

export const INVITE_CODE_DIGITS = 6
/** Crockford era was 8–10 chars; a later wave issued 8 digits. */
export const INVITE_CODE_MAX_LEN = 10

export function normalizeInviteCodeInput(raw: string): string {
  return String(raw || '')
    .toUpperCase()
    .replace(/[IL]/g, '1')
    .replace(/O/g, '0')
    .replace(/U/g, 'V')
    .replace(/[\s-]/g, '')
    .replace(/[^0-9A-HJKMNP-TV-Z]/g, '')
    .slice(0, INVITE_CODE_MAX_LEN)
}

export function inviteCodeInputAcceptable(raw: string): boolean {
  const code = normalizeInviteCodeInput(raw)
  if (!code) return false
  if (/^\d{6}$/.test(code) || /^\d{8}$/.test(code)) return true
  return code.length >= 8 && code.length <= INVITE_CODE_MAX_LEN
}

export function phoneAuthCanSubmit(input: {
  phone: string
  inviteCode?: string
  smsCode?: string
  requiresInvite: boolean
  requiresSms: boolean
}): boolean {
  if (!input.phone.trim()) return false
  if (input.requiresInvite && !inviteCodeInputAcceptable(input.inviteCode || '')) {
    return false
  }
  if (input.requiresSms && !String(input.smsCode || '').trim()) return false
  return true
}
