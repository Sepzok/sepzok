/** Native insets can move an anchor without resizing it or the window. */
export function observeHostLayout(measure: () => void, target: EventTarget = window) {
  const events = ['resize', 'sepzok-ios-layout', 'sepzok-android-layout']
  for (const event of events) target.addEventListener(event, measure)
  return () => {
    for (const event of events) target.removeEventListener(event, measure)
  }
}

/** Match the host's CSS viewport. Only the residual IME overlaps --vvh. */
export function overlayViewport() {
  const style = document.documentElement.style
  const px = (name: string, initial = 0) => {
    const value = parseFloat(style.getPropertyValue(name))
    return Number.isFinite(value) ? value : initial
  }
  return {
    left: 0,
    top: px('--vv-offset-top'),
    width: window.innerWidth,
    height: Math.max(0, px('--vvh', window.innerHeight) - px('--ime-bottom')),
  }
}

export function observeOverlayLayout(measure: () => void) {
  const stop = observeHostLayout(measure)
  const viewport = window.visualViewport
  viewport?.addEventListener('resize', measure)
  viewport?.addEventListener('scroll', measure)
  return () => {
    stop()
    viewport?.removeEventListener('resize', measure)
    viewport?.removeEventListener('scroll', measure)
  }
}
