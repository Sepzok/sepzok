import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  ActiveCallAlert,
  AlertActionResult,
} from '../lib/alerts'
import { useT } from '../lib/i18n/react'

interface PendingAlert extends ActiveCallAlert {
  resolve: (result: AlertActionResult) => void
  vibratePlayed: boolean
  soundPlayed: boolean
}

let pushAlert: ((alert: ActiveCallAlert & { resolve: (r: AlertActionResult) => void }) => void) | null =
  null

/** Used by alerts.ts via bindCallAlertHost(requestCallAlertPresent, openApp). */
export function requestCallAlertPresent(
  alert: ActiveCallAlert,
): Promise<AlertActionResult> {
  return new Promise((resolve) => {
    if (!pushAlert) {
      resolve({
        id: alert.id,
        action: 'dismiss',
        vibratePlayed: false,
        soundPlayed: false,
      })
      return
    }
    pushAlert({ ...alert, resolve })
  })
}

function hasVibrateApi(): boolean {
  return (
    typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'
  )
}

/**
 * Chrome blocks Vibration API until the browsing context has received a
 * user gesture (sticky activation). Calling vibrate() without it logs
 * [Intervention] and does nothing — skip the call entirely when known.
 */
function hasStickyUserActivation(): boolean {
  const ua =
    typeof navigator !== 'undefined' ? navigator.userActivation : undefined
  if (!ua || typeof ua.hasBeenActive !== 'boolean') {
    return true
  }
  return ua.hasBeenActive
}

function tryVibratePattern(): boolean {
  if (!hasVibrateApi() || !hasStickyUserActivation()) {
    return false
  }
  try {
    return navigator.vibrate([200, 100, 200, 100, 200]) === true
  } catch {
    return false
  }
}

function stopVibrate(wasPlaying: boolean): void {
  if (!wasPlaying || !hasVibrateApi()) {
    return
  }
  try {
    navigator.vibrate(0)
  } catch {
    /* ignore */
  }
}

function createRinger(enabled: boolean): {
  stop: () => void
  didPlay: () => boolean
} {
  if (!enabled || typeof window === 'undefined') {
    return { stop: () => {}, didPlay: () => false }
  }
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext
  if (!AC) {
    return { stop: () => {}, didPlay: () => false }
  }

  let ctx: AudioContext | null = null
  let interval: ReturnType<typeof setInterval> | null = null
  let played = false

  const beep = () => {
    try {
      if (!ctx) ctx = new AC()
      if (ctx.state === 'suspended') void ctx.resume()
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = 880
      gain.gain.value = 0.08
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start()
      osc.stop(ctx.currentTime + 0.18)
      played = true
    } catch {
      /* autoplay / audio blocked */
    }
  }

  beep()
  interval = setInterval(beep, 1400)

  return {
    stop: () => {
      if (interval != null) clearInterval(interval)
      interval = null
      try {
        void ctx?.close()
      } catch {
        /* ignore */
      }
      ctx = null
    },
    didPlay: () => played,
  }
}

export function CallAlertHost() {
  const t = useT()
  const [pending, setPending] = useState<PendingAlert | null>(null)
  const vibeTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const vibeActiveRef = useRef(false)
  const vibratePlayedRef = useRef(false)
  const ringerRef = useRef<ReturnType<typeof createRinger> | null>(null)

  const stopEffects = useCallback(() => {
    if (vibeTimerRef.current != null) {
      clearInterval(vibeTimerRef.current)
      vibeTimerRef.current = null
    }
    stopVibrate(vibeActiveRef.current)
    vibeActiveRef.current = false
    ringerRef.current?.stop()
    ringerRef.current = null
  }, [])

  const startEffects = useCallback(
    (alert: ActiveCallAlert): { vibratePlayed: boolean } => {
      stopEffects()
      let vibratePlayed = false
      vibeActiveRef.current = false
      vibratePlayedRef.current = false
      if (alert.vibrate) {
        vibratePlayed = tryVibratePattern()
        vibeActiveRef.current = vibratePlayed
        vibratePlayedRef.current = vibratePlayed
        vibeTimerRef.current = setInterval(() => {
          if (tryVibratePattern()) {
            vibeActiveRef.current = true
            vibratePlayedRef.current = true
          }
        }, 1600)
      }
      ringerRef.current = createRinger(alert.sound)
      return { vibratePlayed }
    },
    [stopEffects],
  )

  useEffect(() => {
    pushAlert = (incoming) => {
      setPending((prev) => {
        if (prev) {
          const soundPlayed = Boolean(ringerRef.current?.didPlay())
          const vibratePlayed =
            vibratePlayedRef.current || prev.vibratePlayed
          stopEffects()
          prev.resolve({
            id: prev.id,
            action: 'superseded',
            vibratePlayed,
            soundPlayed,
          })
        }
        const effects = startEffects(incoming)
        return {
          ...incoming,
          vibratePlayed: effects.vibratePlayed,
          soundPlayed: false,
        }
      })
    }
    return () => {
      pushAlert = null
      stopEffects()
    }
  }, [startEffects, stopEffects])

  const finish = useCallback(
    (action: 'accept' | 'dismiss') => {
      if (!pending) return
      const soundPlayed = Boolean(ringerRef.current?.didPlay())
      const vibratePlayed = vibratePlayedRef.current || pending.vibratePlayed
      stopEffects()
      pending.resolve({
        id: pending.id,
        action,
        vibratePlayed,
        soundPlayed,
      })
      setPending(null)
    },
    [pending, stopEffects],
  )

  /** First gesture on the dialog unlocks Vibration API; start haptic then. */
  const onEngage = useCallback(() => {
    if (!pending?.vibrate || vibeActiveRef.current) return
    if (tryVibratePattern()) {
      vibeActiveRef.current = true
      vibratePlayedRef.current = true
    }
  }, [pending?.vibrate])

  if (!pending) return null

  return (
    <div
      className="call-alert-host"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="call-alert-title"
      aria-describedby="call-alert-body"
      onPointerDown={onEngage}
    >
      <div className="call-alert-pulse" aria-hidden="true" />
      <div className="call-alert-card">
        <p className="call-alert-kicker">{t('prompts.callAlert.kicker')}</p>
        <h2 id="call-alert-title">{pending.title}</h2>
        {pending.body ? (
          <p id="call-alert-body" className="call-alert-body">
            {pending.body}
          </p>
        ) : (
          <p id="call-alert-body" className="call-alert-body call-alert-body-empty">
            {t('prompts.callAlert.emptyBody')}
          </p>
        )}
        <div className="call-alert-actions">
          <button
            type="button"
            className="call-alert-btn call-alert-btn-dismiss"
            onClick={() => finish('dismiss')}
          >
            {t('prompts.callAlert.dismiss')}
          </button>
          <button
            type="button"
            className="call-alert-btn call-alert-btn-accept"
            onClick={() => finish('accept')}
          >
            {t('prompts.callAlert.accept')}
          </button>
        </div>
      </div>
    </div>
  )
}
