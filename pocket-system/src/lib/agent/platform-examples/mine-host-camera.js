/**
 * Mine host camera — sepzok.camera.start / stop.
 * Default is this device. A ready mine device can be chosen with 换一台.
 * The person on the capture device taps the shutter. Do not invent peer origins.
 * Do not call getUserMedia.
 */
;(async () => {
  const camera = window.sepzok && window.sepzok.camera
  if (!camera || typeof camera.start !== 'function') {
    document.body.textContent = '需要宿主相机'
    return
  }
  try {
    await camera.start({})
    document.body.textContent = '相机已打开'
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    document.body.textContent = msg
  }
})()
