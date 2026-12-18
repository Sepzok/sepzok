/**
 * Host exit guard when any Studio creation session is still live.
 *
 * Covers both browser/WebView close (`beforeunload`) and installed host
 * system-back exit (`guardHostExitWithLiveStudio`).
 */
import { requestHostConfirm } from '../hostDialog.ts'
import { t } from '../i18n/runtime.ts'
import { exitHostApp } from '../legal/exitHostApp.ts'
import {
  anyStudioSessionLive,
  listStudioSessions,
  subscribeStudioSession,
} from './session.ts'

let asking = false

/** True when at least one Studio creation session is busy, awaiting input, or pending continue. */
export function hasLiveStudioCreation(): boolean {
  return anyStudioSessionLive(listStudioSessions())
}

function onBeforeUnload(event: BeforeUnloadEvent): void {
  if (!hasLiveStudioCreation()) return
  event.preventDefault()
  event.returnValue = ''
}

/**
 * Dynamically attach `beforeunload` only while a Studio creation session is live
 * (keeps browser bfcache intact when idle). Returns an uninstall function.
 */
export function installStudioExitBeforeUnloadGuard(
  target: Pick<Window, 'addEventListener' | 'removeEventListener'> | undefined = typeof window !== 'undefined'
    ? window
    : undefined,
): () => void {
  if (!target) return () => {}
  let listening = false
  const sync = () => {
    const want = hasLiveStudioCreation()
    if (want && !listening) {
      target.addEventListener('beforeunload', onBeforeUnload)
      listening = true
    } else if (!want && listening) {
      target.removeEventListener('beforeunload', onBeforeUnload)
      listening = false
    }
  }
  sync()
  const unsubscribe = subscribeStudioSession(sync)
  return () => {
    unsubscribe()
    if (listening) {
      target.removeEventListener('beforeunload', onBeforeUnload)
      listening = false
    }
  }
}

async function askExitHostConfirm(): Promise<boolean> {
  return requestHostConfirm({
    title: t('studio.exitHost.title'),
    body: t('studio.exitHost.body'),
    confirmLabel: t('studio.exitHost.confirm'),
    cancelLabel: t('studio.exitHost.cancel'),
    danger: true,
  })
}

/**
 * Gate host exit (e.g. Android system back on home).
 * Returns false when no Studio creation is live (caller exits immediately).
 * Returns true when intercepted: the confirm modal decides whether `proceed` runs.
 */
export function guardHostExitWithLiveStudio(
  proceed: () => void = () => {
    exitHostApp()
  },
  ask: () => Promise<boolean> = askExitHostConfirm,
): boolean {
  if (!hasLiveStudioCreation()) return false
  if (asking) return true
  asking = true
  void ask().then(
    (confirmed) => {
      asking = false
      if (confirmed) proceed()
    },
    () => {
      asking = false
    },
  )
  return true
}

/** Test hook. */
export function __resetStudioExitGuardForTests(): void {
  asking = false
}
