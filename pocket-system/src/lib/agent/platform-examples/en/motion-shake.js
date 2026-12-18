/**
 * Sepzok platform example: sepzok.shake (host-computed shake)
 * Source of truth for Agent tool read_platform_example id=motion-shake
 * Runtime bridge: src/lib/runtime/shakeBridge.ts
 * Injected on the installed app when requestedCapabilities includes
 * sepzok-shake (or source uses sepzok.shake) and host device.motion is active.
 * Host uses the same IMU / DeviceMotionEvent path as sepzok.motion.
 * No sensor / denied → { ok: false, reason: 'unsupported'|'permission' }.
 * Do not fake a shake. Do not probe DeviceMotionEvent in the iframe.
 *
 * Host runs the same spike detector as shake-to-reveal (noteShakeSample).
 * subscribe only fires a discrete event { t, strength }.
 * Do not read ax / ay / az. Do not compute Math.sqrt(ax*ax+ay*ay+az*az)-9.8.
 * Continuous tilt still uses sepzok.motion (motion-tilt).
 * Do not probe DeviceMotionEvent / Generic Sensor / SepzokAndroid in the iframe.
 *
 * set_meta({
 *   requestedCapabilities: [{
 *     connectionId: 'sepzok-shake',
 *     capabilities: ['shake'],
 *     description: 'Read on-device shake',
 *   }],
 * })
 */

function hasSepzokShake() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.shake &&
    typeof sepzok.shake.start === 'function'
  )
}

/** Call from a user gesture (start play / first pointer). */
async function beginShakePlay(onShake) {
  if (!hasSepzokShake()) {
    return { ok: false, reason: 'no-bridge' }
  }
  var caps = await sepzok.shake.getCapabilities()
  if (!caps || !caps.accelerometer) {
    return { ok: false, reason: 'unsupported', caps: caps }
  }
  if (caps.permission === 'prompt' && typeof sepzok.shake.requestPermission === 'function') {
    await sepzok.shake.requestPermission()
  }
  var started = await sepzok.shake.start()
  if (!started || !started.ok) {
    return started || { ok: false, reason: 'unsupported' }
  }
  if (typeof onShake === 'function' && typeof sepzok.shake.subscribe === 'function') {
    sepzok.shake.subscribe(onShake)
  }
  return { ok: true, caps: caps }
}

async function endShakePlay() {
  if (!hasSepzokShake()) return
  if (typeof sepzok.shake.unsubscribe === 'function') {
    sepzok.shake.unsubscribe()
  }
  await sepzok.shake.stop()
}

document.addEventListener('visibilitychange', function () {
  if (document.visibilityState === 'hidden') void endShakePlay()
})

void beginShakePlay
void endShakePlay
