/** Short haptic for host chrome (icon long-press, etc.). No-op when unavailable. */
export function tryHostTapHaptic(): void {
  if (typeof navigator === 'undefined') return
  const vibrate = navigator.vibrate
  if (typeof vibrate !== 'function') return
  try {
    vibrate(12)
  } catch {
    /* unsupported */
  }
}