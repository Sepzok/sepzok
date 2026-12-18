/**
 * Sepzok platform example: sepzok.motion (tilt)
 * Source of truth for Agent tool read_platform_example id=motion-tilt
 * Runtime bridge: src/lib/runtime/motionBridge.ts
 * Injected on the installed app when requestedCapabilities includes
 * sepzok-motion (or source uses sepzok.motion) and host device.motion is active.
 * Host uses the installed IMU when present; otherwise DeviceMotionEvent.
 * No sensor / denied → { ok: false, reason: 'unsupported'|'permission' }.
 * Do not fake 9.8. Do not probe DeviceMotionEvent in the iframe.
 *
 * Installed app reads the IMU (Android SensorManager / iOS CMMotionManager).
 * Axes are device-natural (x right on the phone body, y up, z out of the screen).
 * Face-up az ≈ +9.8. With gravity: portrait left-side-down → ax > 0.
 * Positive steer = toward screen-right, so portrait steer = -ax/9.8
 * (do not write steer = ax/9.8).
 * Host landscape is SENSOR_LANDSCAPE: remap with screen.orientation.angle;
 * 90° uses ay, 270° / -90° uses -ay. Do not write landscape ? ay : ax.
 * hz: 15 | 30 | 60 (default 60; values above 60 stay at 60).
 * Discrete shake events: read_platform_example id=motion-shake (sepzok.shake).
 * Do not probe DeviceMotionEvent / Generic Sensor / SepzokAndroid in the iframe.
 * Missing hardware / permission resolve { ok: false, reason }.
 * subscribe and getReading are { ok:true, ax, ay, ... }. Older subscribe may omit ok:
 * accept numeric ax / ay. Only ok === false means no data. Do not treat missing ok as no data.
 *
 * set_meta({
 *   requestedCapabilities: [{
 *     connectionId: 'sepzok-motion',
 *     capabilities: ['motion'],
 *     description: 'Read on-device motion',
 *   }],
 * })
 */

function hasSepzokMotion() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.motion &&
    typeof sepzok.motion.start === 'function'
  )
}

/** Call from a user gesture (start match / first pointer). */
async function beginTiltPlay(onSample) {
  if (!hasSepzokMotion()) {
    return { ok: false, reason: 'no-bridge' }
  }
  var caps = await sepzok.motion.getCapabilities()
  if (!caps || !caps.accelerometer) {
    return { ok: false, reason: 'unsupported', caps: caps }
  }
  if (caps.permission === 'prompt' && typeof sepzok.motion.requestPermission === 'function') {
    await sepzok.motion.requestPermission()
  }
  var started = await sepzok.motion.start({ hz: 60 })
  if (!started || !started.ok) {
    return started || { ok: false, reason: 'unsupported' }
  }
  if (typeof onSample === 'function' && typeof sepzok.motion.subscribe === 'function') {
    sepzok.motion.subscribe(onSample)
  }
  return { ok: true, caps: caps }
}

function screenAngleDeg() {
  if (screen.orientation && typeof screen.orientation.angle === 'number') {
    return screen.orientation.angle
  }
  if (typeof window.orientation === 'number') {
    return window.orientation
  }
  return window.innerWidth > window.innerHeight ? 90 : 0
}

function tiltFromReading(reading) {
  if (!reading || reading.ok === false) return { steer: 0 }
  var ax = typeof reading.ax === 'number' ? reading.ax : 0
  var ay = typeof reading.ay === 'number' ? reading.ay : 0
  var angle = ((screenAngleDeg() % 360) + 360) % 360
  var screenAx = ax
  if (angle > 45 && angle <= 135) screenAx = -ay
  else if (angle > 135 && angle <= 225) screenAx = -ax
  else if (angle > 225 && angle <= 315) screenAx = ay
  return { steer: -screenAx / 9.8 }
}

async function endTiltPlay() {
  if (!hasSepzokMotion()) return
  if (typeof sepzok.motion.unsubscribe === 'function') {
    sepzok.motion.unsubscribe()
  }
  await sepzok.motion.stop()
}

document.addEventListener('visibilitychange', function () {
  if (document.visibilityState === 'hidden') void endTiltPlay()
})

void beginTiltPlay
void tiltFromReading
void endTiltPlay
