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
 * Axes are device-natural (x 朝机身右, y 朝机身上, z 出屏).
 * Face-up az ≈ +9.8. 含重力：竖屏左侧朝下时 ax > 0。
 * 正转向 = 朝屏幕右侧，因此竖屏 steer = -ax/9.8（不要写 steer = ax/9.8）。
 * 宿主横屏是 SENSOR_LANDSCAPE：按 screen.orientation.angle 重映射，
 * 90° 用 ay，270° / -90° 用 -ay。不要写 landscape ? ay : ax。
 * hz: 15 | 30 | 60 (default 60; values above 60 stay at 60).
 * Discrete shake events: read_platform_example id=motion-shake (sepzok.shake).
 * Do not probe DeviceMotionEvent / Generic Sensor / SepzokAndroid in the iframe.
 * Missing hardware / permission resolve { ok: false, reason }.
 * subscribe 与 getReading 都是 { ok:true, ax, ay, ... }。旧包 subscribe 可能没有 ok：
 * 认 ax / ay 数字即可。只有 ok === false 才当没数据。不要只靠 ok 判断有没有数据。
 *
 * set_meta({
 *   requestedCapabilities: [{
 *     connectionId: 'sepzok-motion',
 *     capabilities: ['motion'],
 *     description: '读取本机体感',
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
