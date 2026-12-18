/**
 * Use the phone camera from this page.
 * Default is this device. Switch with 换一台 when the phone is ready.
 * The person on the phone taps the shutter. The picture stays on this page.
 * Do not invent peer origins. Do not call getUserMedia.
 */
;(async () => {
  const camera = window.sepzok && window.sepzok.camera
  if (!camera || typeof camera.start !== 'function') {
    document.body.textContent = '需要宿主相机'
    return
  }
  try {
    await camera.start({})
    document.body.textContent = '在手机上拍照并发送'
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    document.body.textContent = msg
  }
})()
