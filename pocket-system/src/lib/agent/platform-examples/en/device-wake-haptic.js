/**
 * Sepzok platform example: sepzok.device (wake lock + vibrate)
 * Source of truth for Agent tool read_platform_example id=device-wake-haptic
 * Runtime bridge: src/lib/runtime.ts (always injected with layout assist)
 *
 * Use for landscape games: keep screen on during a match; short haptics on hit/fire.
 * Unsupported APIs resolve { ok: false, reason } — never throw for missing vibrate/wakeLock.
 * Release wake lock when the match ends or the tab is hidden for long.
 * Installed Android: keepAwake / vibrate go through the host (screen flag + Vibrator).
 * Do not probe navigator.wakeLock / navigator.vibrate / SepzokAndroid in the iframe.
 */

function hasSepzokDevice() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.device &&
    typeof sepzok.device.getCapabilities === 'function'
  )
}

/** Call from a user gesture (start match / first pointer). */
async function beginSessionHaptics() {
  if (!hasSepzokDevice()) {
    return { ok: false, reason: 'no-bridge' }
  }
  var caps = await sepzok.device.getCapabilities()
  // caps: { vibrate, wakeLock, fullscreen }
  if (caps.vibrate) await sepzok.device.vibrate(12)
  if (caps.wakeLock) await sepzok.device.keepAwake()
  return { ok: true, caps: caps }
}

async function pulseHit() {
  if (!hasSepzokDevice()) return
  // pattern: vibrate ms or [on, off, on, ...]
  await sepzok.device.vibrate([10, 30, 18])
}

async function endSessionHaptics() {
  if (!hasSepzokDevice()) return
  await sepzok.device.releaseAwake()
}

void beginSessionHaptics
void pulseHit
void endSessionHaptics
