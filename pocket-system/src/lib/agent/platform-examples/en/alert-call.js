/**
 * Sepzok platform example: sepzok.alert (fullscreen call-style)
 * Source of truth for Agent tool read_platform_example id=alert-call
 * Runtime bridge: src/lib/runtime.ts (RunView + Studio preview both inject alert)
 *
 * Use sepzok.alert for immersive interrupt UI (accept / dismiss).
 * Use sepzok.remind for tray Notification banners — do not mix.
 * Do NOT probe SepzokAndroid / alertRpc in the iframe — use sepzok.alert only.
 */
function hasSepzokAlert() {
  return typeof sepzok !== 'undefined' && sepzok.alert
}

function requireSepzokAlert() {
  if (!hasSepzokAlert()) {
    throw new Error('sepzok.alert is not available here')
  }
}

/** Probe host capabilities before scheduling background alerts. */
async function ensureBackgroundCallAlertReady() {
  requireSepzokAlert()
  var cap = await sepzok.alert.getCapabilities()
  if (!cap.backgroundReliable) {
    await sepzok.alert.requestPermission()
    cap = await sepzok.alert.getCapabilities()
  }
  if (!cap.backgroundReliable) {
    var needs = (cap.needsSettings || []).join(', ')
    throw new Error('Background call alert is not ready: ' + (needs || 'missing notification or exact-alarm permission'))
  }
  return cap
}

/** Immediate fullscreen interrupt. Resolves when user accepts or dismisses. */
async function presentCallAlert(title, body, tag) {
  requireSepzokAlert()
  // { id, action: 'accept'|'dismiss'|'superseded', vibratePlayed, soundPlayed }
  return sepzok.alert.present({
    title,
    body,
    tag: tag || 'app-call-alert',
    vibrate: true,
    sound: true,
  })
}

/** Schedule a future fullscreen alert (Android APK: native AlarmManager + FSI). */
async function scheduleCallAlert(ms, title, body, tag) {
  await ensureBackgroundCallAlertReady()
  return sepzok.alert.schedule({
    in: ms,
    title,
    body,
    tag: tag || 'app-call-alert',
  })
  // or: sepzok.alert.schedule({ at: Date.now() + ms, title, body, tag })
}

async function clearCallAlerts() {
  if (!hasSepzokAlert()) return
  await sepzok.alert.cancelAll()
  // or: await sepzok.alert.cancel(alertId)
}

/** Optional: listen for accept/dismiss on scheduled fires (and supersede). */
function watchCallAlertActions(onAction) {
  if (!hasSepzokAlert() || typeof sepzok.alert.onAction !== 'function') {
    return function () {}
  }
  return sepzok.alert.onAction(function (payload) {
    // payload: { id, action, appId, tag, vibratePlayed, soundPlayed }
    onAction(payload)
  })
}

// Do NOT use new Notification() for call-style interrupts — use sepzok.alert.
// Do NOT read window.SepzokAndroid — it is host-only and unavailable in sandbox iframes.
