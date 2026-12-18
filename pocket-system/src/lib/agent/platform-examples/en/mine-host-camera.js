/**
 * Mine host camera — sepzok.camera.start / stop.
 * Default is this device. A ready mine device can be chosen from the device list.
 * The person on the capture device taps the shutter. Do not invent peer origins.
 * Do not call getUserMedia.
 */
;(async () => {
  const camera = window.sepzok && window.sepzok.camera
  if (!camera || typeof camera.start !== 'function') {
    document.body.textContent = 'Host camera is required'
    return
  }
  try {
    await camera.start({})
    document.body.textContent = 'Camera is open'
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    document.body.textContent = msg
  }
})()
