/**
 * Keep layout height and focused inputs above the soft keyboard.
 * Uses visualViewport when available; falls back to innerHeight.
 */

import { isAndroidShell, isIosShell } from './a2hs'
import {
  FOCUS_BAND_MARGIN_PX,
  iosShellLayoutHeightPx,
  nativeShellLayoutHeightPx,
  layoutImeOverlapPx,
  layoutResidualImePx,
  layoutViewportHeight,
  layoutVvConsumedImePx,
  nextClosedInnerHeight,
  scrollDeltaToFitRect,
  shouldMarkKeyboardOpen,
  stableLayoutHeight,
  visualViewportKeyboardInsetPx,
} from './viewportMath'

const FOCUSABLE =
  'input:not([type="hidden"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="checkbox"]):not([type="radio"]), textarea, select, [contenteditable="true"]'

const LOCKED_SHELL_SELECTOR =
  '#root, .app-shell, .app-shell > main, .studio, .studio-body, .studio-preview-host, .base-chat-page-body, .studio-create-sheet.is-plan-floor .studio-create-sheet-body, .studio-create-stage'

function resetScrollZero(el: Element | null): void {
  if (!(el instanceof HTMLElement)) return
  if (el.scrollTop !== 0) el.scrollTop = 0
  if (el.scrollLeft !== 0) el.scrollLeft = 0
}

function resetLockedShellScroll(): void {
  resetScrollZero(document.documentElement)
  resetScrollZero(document.body)
  if (window.scrollY !== 0 || window.scrollX !== 0) {
    window.scrollTo(0, 0)
  }
  const nodes = document.querySelectorAll(LOCKED_SHELL_SELECTOR)
  for (let i = 0; i < nodes.length; i += 1) {
    resetScrollZero(nodes[i])
  }
}

let closedInnerHeight = 0
let pendingClosedInnerHeight = 0
let lastGoodVvh = 0

function parseCssPx(raw: string): number {
  const n = Number.parseFloat(raw)
  return Number.isFinite(n) && n > 0 ? n : 0
}

function readRawImePx(root: HTMLElement): number {
  const style = getComputedStyle(root)
  return Math.max(
    parseCssPx(style.getPropertyValue('--android-ime-bottom')),
    parseCssPx(style.getPropertyValue('--ios-keyboard-bottom')),
  )
}

function writeImeOverlap(root: HTMLElement, overlap: number, viewportHeight: number): void {
  // Media queries alone miss keyboards that overlay a full-height WebView.
  root.classList.toggle('compact-overlays', viewportHeight - overlap <= 320)
  const px = `${overlap}px`
  setRootPx(root, '--ime-overlap', px)
  setRootPx(root, '--ime-bottom', px)
}

function setRootPx(root: HTMLElement, name: string, px: string): void {
  if (root.style.getPropertyValue(name) === px) return
  root.style.setProperty(name, px)
}

function readNativeLayoutHeightPx(root: HTMLElement): number {
  const name = isAndroidShell()
    ? '--android-layout-height'
    : '--ios-layout-height'
  return parseCssPx(
    root.style.getPropertyValue(name) ||
      getComputedStyle(root).getPropertyValue(name),
  )
}

function applyViewportVars(): void {
  const root = document.documentElement
  const nativeLayoutHeightPx = readNativeLayoutHeightPx(root)
  const measuredInner = isIosShell()
    ? iosShellLayoutHeightPx({
        innerHeight: window.innerHeight,
        iosLayoutHeightPx: nativeLayoutHeightPx,
      })
    : isAndroidShell()
      ? nativeShellLayoutHeightPx({
          innerHeight: window.innerHeight,
          nativeLayoutHeightPx,
        })
      : window.innerHeight
  const layoutHeight = stableLayoutHeight(measuredInner, lastGoodVvh)
  if (layoutHeight == null) return
  lastGoodVvh = layoutHeight
  if (!closedInnerHeight) closedInnerHeight = layoutHeight

  if (isAndroidShell() || isIosShell()) {
    // Native writes raw IME tokens. Layout may already have resized; only
    // leftover overlap belongs in --ime-bottom. Clear keyboard-open when
    // residual overlap is gone so a stale native class cannot keep chrome lifted.
    const rawImePx = readRawImePx(root)
    const overlap = layoutImeOverlapPx({
      innerHeight: layoutHeight,
      closedInnerHeight,
      rawImePx,
    })
    const nextClosed = nextClosedInnerHeight({
      innerHeight: layoutHeight,
      rawImePx,
      closedInnerHeight,
      pendingClosedInnerHeight,
    })
    closedInnerHeight = nextClosed.closedInnerHeight
    pendingClosedInnerHeight = nextClosed.pendingClosedInnerHeight
    const imeOpen = shouldMarkKeyboardOpen({
      overlap,
      keyboardInset: 0,
      rawImePx,
    })
    setRootPx(root, '--vvh', `${layoutHeight}px`)
    setRootPx(root, '--vvh-closed', `${closedInnerHeight || layoutHeight}px`)
    setRootPx(root, '--vv-offset-top', '0px')
    writeImeOverlap(root, imeOpen ? overlap : 0, layoutHeight)
    root.classList.toggle('keyboard-open', imeOpen)
    resetLockedShellScroll()
    return
  }

  const vv = window.visualViewport
  if (!vv) {
    setRootPx(root, '--vvh', `${layoutHeight}px`)
    setRootPx(root, '--vvh-closed', `${layoutHeight}px`)
    setRootPx(root, '--vv-offset-top', '0px')
    setRootPx(root, '--keyboard-inset', '0px')
    writeImeOverlap(root, 0, layoutHeight)
    root.classList.remove('keyboard-open')
    closedInnerHeight = layoutHeight
    pendingClosedInnerHeight = 0
    resetLockedShellScroll()
    return
  }
  const keyboardInset = visualViewportKeyboardInsetPx({
    layoutHeight,
    vvHeight: vv.height,
    vvOffsetTop: vv.offsetTop,
    textEntryFocused: isTextEntry(document.activeElement),
  })
  const rawImePx = Math.max(keyboardInset, readRawImePx(root))
  const overlap = layoutImeOverlapPx({
    innerHeight: layoutHeight,
    closedInnerHeight,
    rawImePx,
  })
  const nextClosed = nextClosedInnerHeight({
    innerHeight: layoutHeight,
    rawImePx,
    closedInnerHeight,
    pendingClosedInnerHeight,
  })
  closedInnerHeight = nextClosed.closedInnerHeight
  pendingClosedInnerHeight = nextClosed.pendingClosedInnerHeight
  const imeOpen = shouldMarkKeyboardOpen({ overlap, keyboardInset, rawImePx })
  const vvConsumedPx = layoutVvConsumedImePx({
    imeOpen,
    innerHeight: layoutHeight,
    vvHeight: vv.height,
    keyboardInset,
  })
  const residual = layoutResidualImePx({
    innerHeight: layoutHeight,
    closedInnerHeight,
    rawImePx,
    vvConsumedPx,
  })
  const viewportHeight = layoutViewportHeight({
    innerHeight: layoutHeight,
    vvHeight: vv.height,
    imeOpen,
  })
  setRootPx(root, '--vvh', `${viewportHeight}px`)
  setRootPx(root, '--vvh-closed', `${closedInnerHeight || layoutHeight}px`)
  setRootPx(root, '--vv-offset-top', imeOpen ? `${vv.offsetTop}px` : '0px')
  setRootPx(root, '--keyboard-inset', imeOpen ? `${residual}px` : '0px')
  writeImeOverlap(root, imeOpen ? residual : 0, viewportHeight)
  root.classList.toggle('keyboard-open', imeOpen)
  resetLockedShellScroll()
}

function isTextEntry(el: EventTarget | null): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false
  if (el.matches(FOCUSABLE)) return true
  return false
}

function scrollPanelComposer(el: HTMLElement): void {
  const foot = el.closest('.panel-foot')
  if (!foot?.parentElement) return
  const body = foot.parentElement.querySelector('.panel-body')
  if (body instanceof HTMLElement) {
    body.scrollTop = body.scrollHeight
  }
}

function scrollLibraryAssistantComposer(el: HTMLElement): void {
  const panel = el.closest('.library-assistant-panel')
  if (!panel) return
  const chat = panel.querySelector('.library-assistant-chat')
  if (chat instanceof HTMLElement) {
    chat.scrollTop = chat.scrollHeight
  }
}

function scrollHostChatSheetComposer(el: HTMLElement): void {
  const panel = el.closest('.host-chat-context-sheet')
  if (!panel) return
  const list = panel.querySelector('.host-chat-thread-list')
  if (list instanceof HTMLElement) {
    list.scrollTop = list.scrollHeight
  }
}

function scrollCreateProcessComposer(el: HTMLElement): void {
  const sheet = el.closest('.studio-create-sheet')
  if (!sheet) return
  const scroll = sheet.querySelector('.studio-create-process-scroll')
  if (scroll instanceof HTMLElement) {
    scroll.scrollTop = scroll.scrollHeight
  }
}

function scrollFeedbackComposer(el: HTMLElement): void {
  const modal = el.closest('.user-feedback-modal')
  if (!modal) return
  const body = modal.querySelector('.modal-body')
  if (!(body instanceof HTMLElement)) return
  const cluster = focusCluster(el)
  const clusterRect = cluster.getBoundingClientRect()
  const bodyRect = body.getBoundingClientRect()
  const delta = clusterRect.top - bodyRect.top - FOCUS_BAND_MARGIN_PX
  if (delta !== 0) body.scrollTop += delta
}

function nearestOverflowY(el: HTMLElement): HTMLElement | null {
  let node: HTMLElement | null = el.parentElement
  while (node) {
    const style = getComputedStyle(node)
    const canScroll =
      style.overflowY === 'auto' ||
      style.overflowY === 'scroll' ||
      style.overflowY === 'overlay'
    if (canScroll && node.scrollHeight > node.clientHeight + 1) {
      return node
    }
    node = node.parentElement
  }
  return null
}

function visibleBand(): { top: number; bottom: number } {
  const vv = window.visualViewport
  if (vv) {
    return { top: vv.offsetTop, bottom: vv.offsetTop + vv.height }
  }
  return { top: 0, bottom: window.innerHeight }
}

function ensureInVisibleBand(el: HTMLElement): void {
  const rect = el.getBoundingClientRect()
  const delta = scrollDeltaToFitRect(rect, visibleBand(), FOCUS_BAND_MARGIN_PX)
  if (delta === 0) return
  const parent = nearestOverflowY(el)
  if (parent) {
    parent.scrollTop += delta
  }
}

function focusCluster(el: HTMLElement): HTMLElement {
  const field = el.closest('.field')
  if (field instanceof HTMLElement) return field
  return el
}

function scrollFocusedIntoView(el: HTMLElement): void {
  const settle = () => {
    applyViewportVars()
    // Create sheet foot composer: scroll the process transcript, do not bail.
    if (el.closest('.studio-create-sheet-foot .studio-composer')) {
      scrollCreateProcessComposer(el)
      ensureInVisibleBand(focusCluster(el))
      return
    }
    if (el.closest('.studio-dock, .studio-composer')) {
      return
    }
    if (
      el.closest(
        '.home-pager-chrome-search-bar, .home-chat-dock-search, .home-chat-dock-search-input',
      )
    ) {
      return
    }
    if (el.closest('.panel-foot')) {
      scrollPanelComposer(el)
      ensureInVisibleBand(focusCluster(el))
      return
    }
    if (
      el.closest('.library-assistant-compose') ||
      el.closest('.library-assistant-panel .host-chat-composer')
    ) {
      scrollLibraryAssistantComposer(el)
      ensureInVisibleBand(focusCluster(el))
      return
    }
    if (
      el.closest('.host-chat-context-sheet .host-chat-composer') ||
      el.closest('.host-chat-sheet-foot .host-chat-composer')
    ) {
      scrollHostChatSheetComposer(el)
      ensureInVisibleBand(focusCluster(el))
      return
    }
    if (el.closest('.user-feedback-modal')) {
      scrollFeedbackComposer(el)
      ensureInVisibleBand(focusCluster(el))
      return
    }
    if (el.closest('.help-feedback-thread')) {
      ensureInVisibleBand(focusCluster(el))
      return
    }
    ensureInVisibleBand(focusCluster(el))
  }
  window.setTimeout(settle, 80)
  window.setTimeout(settle, 260)
  window.setTimeout(settle, 480)
}

function hostDocumentHidden(): boolean {
  return typeof document !== 'undefined' && document.visibilityState === 'hidden'
}

/** Re-measure after a long background; innerHeight is often still 0 on the first tick. */
function scheduleVisibleViewportApply(): void {
  if (hostDocumentHidden()) return
  applyViewportVars()
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => applyViewportVars())
  }
  window.setTimeout(() => applyViewportVars(), 80)
  window.setTimeout(() => applyViewportVars(), 240)
}

type HostViewportWindow = Window & {
  __sepzokApplyHostViewport?: (reason?: string) => void
}

/** Install once on the Sepzok host document. */
export function installVisualViewport(): () => void {
  const apply = () => applyViewportVars()

  apply()

  const onFocusIn = (e: FocusEvent) => {
    if (!isTextEntry(e.target)) return
    apply()
    scrollFocusedIntoView(e.target)
  }
  const onFocusOut = () => {
    window.setTimeout(apply, 120)
    window.setTimeout(apply, 300)
    window.setTimeout(apply, 560)
  }
  const onVisible = () => {
    if (hostDocumentHidden()) return
    scheduleVisibleViewportApply()
  }

  window.visualViewport?.addEventListener('resize', apply)
  window.visualViewport?.addEventListener('scroll', apply)
  window.addEventListener('resize', apply)
  window.addEventListener('sepzok-ios-layout', apply)
  window.addEventListener('sepzok-android-layout', apply)
  window.addEventListener('pageshow', onVisible)
  document.addEventListener('visibilitychange', onVisible)
  document.addEventListener('focusin', onFocusIn)
  document.addEventListener('focusout', onFocusOut)
  const onCaptureScroll = (e: Event) => {
    const target = e.target
    if (
      target === document ||
      target === document.documentElement ||
      target === document.body
    ) {
      resetScrollZero(document.documentElement)
      resetScrollZero(document.body)
      if (window.scrollY !== 0 || window.scrollX !== 0) window.scrollTo(0, 0)
      return
    }
    if (target instanceof HTMLElement && target.matches(LOCKED_SHELL_SELECTOR)) {
      resetScrollZero(target)
    }
  }
  document.addEventListener('scroll', onCaptureScroll, {
    capture: true,
    passive: true,
  })
  const tokenObs = new MutationObserver(apply)
  tokenObs.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['style', 'class'],
  })
  const hostWindow = window as HostViewportWindow
  hostWindow.__sepzokApplyHostViewport = (reason) => {
    if (reason === 'resume') scheduleVisibleViewportApply()
    else apply()
  }

  return () => {
    tokenObs.disconnect()
    window.visualViewport?.removeEventListener('resize', apply)
    window.visualViewport?.removeEventListener('scroll', apply)
    window.removeEventListener('resize', apply)
    window.removeEventListener('sepzok-ios-layout', apply)
    window.removeEventListener('sepzok-android-layout', apply)
    window.removeEventListener('pageshow', onVisible)
    document.removeEventListener('visibilitychange', onVisible)
    document.removeEventListener('focusin', onFocusIn)
    document.removeEventListener('focusout', onFocusOut)
    document.removeEventListener('scroll', onCaptureScroll, { capture: true })
    delete hostWindow.__sepzokApplyHostViewport
  }
}
