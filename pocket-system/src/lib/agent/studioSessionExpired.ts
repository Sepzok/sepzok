import { CloudApiError } from '../cloud/commercial-core.ts'
import { t } from '../i18n/runtime.ts'

export function isStudioSessionExpiredError(err: unknown): boolean {
  if (err instanceof CloudApiError) {
    if (err.status === 401 && err.code === 'unauthorized') return true
    if (/登录已过期|Sign-in expired|sessionExpired/i.test(err.message)) return true
  }
  const blob = err instanceof Error ? err.message : String(err || '')
  return /登录已过期|Sign-in expired|sessionExpired/i.test(blob)
}

export function studioSessionExpiredUserText(): string {
  return t('errors.cloud.sessionExpired')
}
