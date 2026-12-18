/** Single-line vs stacked composer box. Measure wrap at the *full* field width so one line of text does not force a blank icon row. */

export const COMPOSER_MULTILINE_SLOP_PX = 2

export function composerValueIsExplicitMultiline(value: string): boolean {
  return value.includes('\n')
}

export function parseCssPx(value: string): number {
  const n = parseFloat(value)
  return Number.isFinite(n) ? n : 0
}

/** `line-height: normal` → use font-size × 1.4 (matches `.field-textarea`). */
export function readLineHeightPx(style: {
  lineHeight: string
  fontSize: string
}): number {
  if (style.lineHeight === 'normal' || style.lineHeight === '') {
    const fs = parseCssPx(style.fontSize)
    return (fs || 16) * 1.4
  }
  const lh = parseCssPx(style.lineHeight)
  return lh || 22
}

export function composerSingleLineHeight(input: {
  lineHeightPx: number
  paddingY: number
  borderY: number
}): number {
  return input.lineHeightPx + input.paddingY + input.borderY
}

export function composerSingleLineInnerWidth(input: {
  boxClientWidth: number
  boxPadX: number
  columnGap: number
  leadWidth: number
  trailWidth: number
}): number {
  return Math.max(
    0,
    input.boxClientWidth -
      input.boxPadX -
      input.leadWidth -
      input.trailWidth -
      input.columnGap * 2,
  )
}

/** Text width in the stacked layout: full box minus padding, icons on the row below. */
export function composerStackedInnerWidth(input: {
  boxClientWidth: number
  boxPadX: number
}): number {
  return Math.max(0, input.boxClientWidth - input.boxPadX)
}

export function composerBoxNeedsMultiline(input: {
  value: string
  scrollHeight: number
  singleLineHeight: number
}): boolean {
  if (composerValueIsExplicitMultiline(input.value)) return true
  return input.scrollHeight > input.singleLineHeight + COMPOSER_MULTILINE_SLOP_PX
}

export function measureComposerNeedsMultiline(opts: {
  value: string
  textarea: HTMLTextAreaElement
  box: HTMLElement
}): boolean {
  if (composerValueIsExplicitMultiline(opts.value)) return true

  const boxStyle = getComputedStyle(opts.box)
  const inner = composerStackedInnerWidth({
    boxClientWidth: opts.box.clientWidth,
    boxPadX:
      parseCssPx(boxStyle.paddingLeft) + parseCssPx(boxStyle.paddingRight),
  })
  if (inner <= 0) return false

  const el = opts.textarea
  const style = getComputedStyle(el)
  const singleLineHeight = composerSingleLineHeight({
    lineHeightPx: readLineHeightPx(style),
    paddingY: parseCssPx(style.paddingTop) + parseCssPx(style.paddingBottom),
    borderY:
      parseCssPx(style.borderTopWidth) + parseCssPx(style.borderBottomWidth),
  })

  const prevWidth = el.style.width
  const prevMaxWidth = el.style.maxWidth
  const prevHeight = el.style.height
  const prevFlex = el.style.flex
  const prevJustify = el.style.justifySelf
  el.style.width = `${inner}px`
  el.style.maxWidth = `${inner}px`
  el.style.flex = '0 0 auto'
  el.style.justifySelf = 'start'
  el.style.height = 'auto'
  const scrollHeight = el.scrollHeight
  el.style.width = prevWidth
  el.style.maxWidth = prevMaxWidth
  el.style.height = prevHeight
  el.style.flex = prevFlex
  el.style.justifySelf = prevJustify

  return composerBoxNeedsMultiline({
    value: opts.value,
    scrollHeight,
    singleLineHeight,
  })
}
