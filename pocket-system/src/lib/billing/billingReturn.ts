/** Subscribe to billing / payment return signals (native deep link and tab visibility). */
export function onBillingReturn(cb: () => void): () => void {
  const onEvent = () => cb()
  const onVisibility = () => {
    if (document.visibilityState === 'visible') cb()
  }
  window.addEventListener('sepzok:billing-return', onEvent)
  document.addEventListener('visibilitychange', onVisibility)
  return () => {
    window.removeEventListener('sepzok:billing-return', onEvent)
    document.removeEventListener('visibilitychange', onVisibility)
  }
}