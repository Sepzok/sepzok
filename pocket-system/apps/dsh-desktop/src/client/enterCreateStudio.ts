/**
 * Enter light-app create (Studio) on the Session Views main column.
 * Does not change develop scope / conversation bindKey to sepzok:app.
 * Seat mode (对话 | 创作) reads the same guest store via get + subscribe.
 */
import { buildStudioUrl } from './bridgeClient.ts'
import { t } from './i18n.ts'

export type MainGuestSnap = { url: string; label: string } | null

export type MainGuestApi = {
  setMainGuest?: (spec: {
    url: string
    label?: string
  }) => void
  clearMainGuest?: () => void
  getMainGuest?: () => MainGuestSnap
  subscribeMainGuest?: (listener: () => void) => () => void
}

let boundGuestApi: MainGuestApi | null = null

/** Wired from desktop plugin apply() with sessionView main-guest API. */
export function setCreateStudioGuestApi(api: MainGuestApi | null) {
  boundGuestApi = api
}

/** Same store Session Views clears on「返回项目对话」. */
export function getCreateStudioGuest(): MainGuestSnap {
  const get = boundGuestApi?.getMainGuest
  if (typeof get !== 'function') return null
  return get()
}

export function subscribeCreateStudioGuest(listener: () => void): () => void {
  const sub = boundGuestApi?.subscribeMainGuest
  if (typeof sub !== 'function') return () => {}
  return sub(listener)
}

export function isCreateStudioActive(): boolean {
  const guest = getCreateStudioGuest()
  return Boolean(guest && String(guest.url || '').trim())
}

/**
 * Occupy middle column with Studio iframe for this app.
 * Requires a selected app id — fails visibly when missing.
 */
export function enterCreateStudio(appId: string): void {
  const id = String(appId || '').trim()
  if (!id) throw new Error(t('error.needAppForCreate'))
  const setGuest = boundGuestApi?.setMainGuest
  if (typeof setGuest !== 'function') {
    throw new Error(t('error.createGuestUnavailable'))
  }
  setGuest({
    url: buildStudioUrl(id),
    label: t('chrome.studio'),
  })
}

export function leaveCreateStudio(): void {
  boundGuestApi?.clearMainGuest?.()
}
