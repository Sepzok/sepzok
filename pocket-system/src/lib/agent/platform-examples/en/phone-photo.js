/**
 * Take a photo with the phone from this page.
 * Default is this device. Switch when the phone is ready.
 * The person on the phone taps the shutter. The picture stays on this page.
 * Do not invent peer origins. Do not call getUserMedia.
 */
;(async () => {
  const camera = window.sepzok && window.sepzok.camera
  if (!camera || typeof camera.start !== 'function') {
    document.body.textContent = 'Host camera is required'
    return
  }
  try {
    await camera.start({})
    document.body.textContent = 'Take the photo on the phone and send it'
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    document.body.textContent = msg
  }
})()
