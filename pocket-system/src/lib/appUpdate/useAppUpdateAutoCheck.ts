import { useEffect, useState } from 'react'
import { appUpdateEnabled } from '../distribution/mode.ts'
import { developerModeOn } from '../settings/developerMode.ts'
import { isHostListsReady, runOrWaitBootIdle } from '../hostDockFirst.ts'
import { isHostUiHot, runWhenHostIdle } from '../hostUiLane.ts'

/** User has opened Settings at least once this session (or cold fallback fired). */
let appUpdateArmed = false

export function resetAppUpdateArmForTests(): void {
  appUpdateArmed = false
}
import {
  clearUpdateBadge,
  isAutoCheckDue,
  loadAutoCheckState,
  performAutoCheck,
  pickAutoCheckDelayMs,
  subscribeAutoCheckBadge,
  type AppUpdateAutoCheckState,
} from './autoCheck.ts'
import { showAppUpdatePrompt } from './prompt.ts'
import { seedAppUpdateManifestUrlOnce } from './settings.ts'
import { getLocalShellVersion, hasAppUpdateBridge } from './transport.ts'
import { hasLegalAccepted } from '../cloud/serviceProfile.ts'
import { subscribeLegalConsentChanged } from '../legal/consentEvents.ts'

/**
 * Schedules a jittered silent check when due (Android shell only).
 * Returns whether the settings tab should show a red badge.
 * Seeds the manifest URL once from BuildConfig before checking.
 */
export function useAppUpdateAutoCheck(options?: {
  /** When true, clear the settings badge (e.g. user opened Settings). */
  clearBadge?: boolean
}): { settingsBadge: boolean; state: AppUpdateAutoCheckState } {
  const clearBadge = options?.clearBadge === true
  const updateOn = appUpdateEnabled()
  const [state, setState] = useState<AppUpdateAutoCheckState>(() =>
    loadAutoCheckState(),
  )

  useEffect(() => {
    return subscribeAutoCheckBadge(() => {
      setState(loadAutoCheckState())
    })
  }, [])

  useEffect(() => {
    if (!clearBadge) return
    const next = clearUpdateBadge()
    setState(next)
  }, [clearBadge])

  // Consent may arrive later (settings, login confirm): re-run the effect by
  // bumping a token so the silent check starts once it is allowed.
  const [consentTick, setConsentTick] = useState(0)
  useEffect(
    () =>
      subscribeLegalConsentChanged(() => {
        if (hasLegalAccepted()) setConsentTick((n) => n + 1)
      }),
    [],
  )

  useEffect(() => {
    if (!updateOn || !hasAppUpdateBridge()) return
    // 更新检查会带着版本号请求更新域名：没有同意处理时不发。
    if (!hasLegalAccepted()) return

    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | null = null
    let inFlight = false

    const clearTimer = () => {
      if (timer != null) {
        clearTimeout(timer)
        timer = null
      }
    }

    const scheduleIfDue = () => {
      if (cancelled) return
      if (isHostUiHot()) {
        runWhenHostIdle(scheduleIfDue, 'app_update_check')
        return
      }
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return
      }
      const cur = loadAutoCheckState()
      setState(cur)
      if (!isAutoCheckDue(cur, Date.now())) return
      if (timer != null || inFlight) return

      const delay = pickAutoCheckDelayMs()
      timer = setTimeout(() => {
        timer = null
        if (cancelled) return
        if (isHostUiHot()) {
          runWhenHostIdle(scheduleIfDue, 'app_update_check')
          return
        }
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
          return
        }
        // Re-check due after jitter (user may have disabled meanwhile).
        const latest = loadAutoCheckState()
        if (!isAutoCheckDue(latest, Date.now())) {
          setState(latest)
          return
        }
        inFlight = true
        void (async () => {
          try {
            try {
              const local = await getLocalShellVersion()
              if (!cancelled) {
                seedAppUpdateManifestUrlOnce(
                  local.defaultManifestUrl,
                  developerModeOn(),
                )
              }
            } catch (err) {
              console.warn('[appUpdate] seed before auto-check failed', err)
            }
            if (cancelled) return
            const result = await performAutoCheck()
            if (cancelled) return
            setState(result.state)
            if (result.ok && result.updateAvailable) {
              showAppUpdatePrompt({
                kind: 'available',
                result: result.result,
              })
            }
          } finally {
            inFlight = false
          }
        })()
      }, delay)
    }

    if (clearBadge) {
      appUpdateArmed = true
      runOrWaitBootIdle(scheduleIfDue, 'app_update_check')
    }

    const coldFallback = window.setTimeout(() => {
      if (cancelled || appUpdateArmed) return
      if (!isHostListsReady()) return
      appUpdateArmed = true
      runOrWaitBootIdle(scheduleIfDue, 'app_update_check')
    }, 60_000)

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        if (!appUpdateArmed || !isHostListsReady()) return
        runOrWaitBootIdle(scheduleIfDue, 'app_update_check')
      } else clearTimer()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      cancelled = true
      clearTimer()
      window.clearTimeout(coldFallback)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [clearBadge, updateOn, consentTick])

  return {
    settingsBadge: updateOn && state.updateAvailable === true,
    state,
  }
}
