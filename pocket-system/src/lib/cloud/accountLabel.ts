/** Friendly account label for 「我」and account previews. */

const PHONE_LOCAL = /@phone\.local$/i
const SYNTHETIC_PHONE_EMAIL = /^p(1[3-9]\d{9})@phone\.local$/i
const CN_MOBILE = /^1[3-9]\d{9}$/

export function maskCnMobile(digits: string): string {
  return `${digits.slice(0, 3)}****${digits.slice(7)}`
}

/** 11-digit CN mobile, or null. Accepts E.164, national, or p{11}@phone.local. */
export function cnMobileDigits(
  raw: string | undefined | null,
): string | null {
  const value = raw?.trim()
  if (!value) return null
  const fromEmail = value.match(SYNTHETIC_PHONE_EMAIL)
  if (fromEmail) return fromEmail[1]
  let digits = value.replace(/[\s-]/g, '')
  if (digits.startsWith('+86')) digits = digits.slice(3)
  else if (digits.startsWith('86') && digits.length === 13) digits = digits.slice(2)
  return CN_MOBILE.test(digits) ? digits : null
}

export function formatAccountLabel(account: {
  displayName?: string
  phone?: string
  email?: string
} | null | undefined): string {
  const name = account?.displayName?.trim()
  if (name) return name
  const digits =
    cnMobileDigits(account?.phone) || cnMobileDigits(account?.email)
  if (digits) return maskCnMobile(digits)
  const email = account?.email?.trim()
  if (email && !PHONE_LOCAL.test(email)) return email
  return ''
}
