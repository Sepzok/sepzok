/** Grow a textarea to its wrapped content. CSS `max-height` then caps and scrolls. */
export function fitTextareaToContent(el: HTMLTextAreaElement | null): void {
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${el.scrollHeight}px`
}

/** Re-fit when the box width changes (wrap depends on width, not height). */
export function observeTextareaFitWidth(
  el: HTMLTextAreaElement,
  fit: (node: HTMLTextAreaElement) => void = fitTextareaToContent,
): () => void {
  let lastWidth = el.getBoundingClientRect().width
  const ro = new ResizeObserver((entries) => {
    const width = entries[0]?.contentRect.width
    if (width == null || width === lastWidth) return
    lastWidth = width
    fit(el)
  })
  ro.observe(el)
  return () => ro.disconnect()
}
