const STORAGE_KEY = 'sepzok.cloud.smsVerificationId'

export function setSmsVerificationId(id: string | null): void {
  try {
    if (typeof sessionStorage === 'undefined') return
    if (id) sessionStorage.setItem(STORAGE_KEY, id)
    else sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    /* private mode / missing storage */
  }
}

export function getSmsVerificationId(): string | null {
  try {
    if (typeof sessionStorage === 'undefined') return null
    const value = sessionStorage.getItem(STORAGE_KEY)
    return value && value.trim() ? value.trim() : null
  } catch {
    return null
  }
}
