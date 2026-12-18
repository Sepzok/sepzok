import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'
import {
  previewDeviceSize,
  previewSceneCssSize,
  previewSceneVisualSize,
  type PreviewHostSize,
} from '../previewDevice.ts'

export const PREVIEW_FLOAT_STORAGE_KEY = 'sepzok.studio.previewFloat.v2'
export const PREVIEW_FLOAT_PAD = 16
/** Midpoint of the 120–160 CSS px video-call short side. */
export const PREVIEW_PIP_SHORT_SIDE = 144
/** Side rail fits labeled actions (收起 / 去使用 / 主屏幕 / 安装). */
export const PREVIEW_GUTTER_MIN = 72
/** Create test caption auto-hides after this many ms. */
export const PREVIEW_TRIAL_HINT_HIDE_MS = 5000

/** Session dismiss for「现在是测试」— survives preview remounts. */
const trialHintDismissedApps = new Set<string>()

export function isPreviewTrialHintDismissed(appId: string | undefined | null): boolean {
  return Boolean(appId) && trialHintDismissedApps.has(appId!)
}

export function dismissPreviewTrialHint(appId: string | undefined | null): void {
  if (appId) trialHintDismissedApps.add(appId)
}

/** Test-only. */
export function clearPreviewTrialHintDismissals(): void {
  trialHintDismissedApps.clear()
}
/** Bezel + side buttons so inspect / create pager do not clip the frame. */
export const PREVIEW_BEZEL_CHROME_PX = 16
/** Logical metal thickness on the unscaled 390×844 device (inside zoom). */
export const PREVIEW_BEZEL_RING_PX = 10
/** Logical phone corner on the unscaled 390×844 device (iPhone 14/15 pt). */
export const PREVIEW_BEZEL_RADIUS_PX = 47
/** Overlay inspect keeps a composer strip under the device. */
export const PREVIEW_COMPOSER_RESERVE = 120

export type PreviewAttentionMode = 'pip' | 'inspect' | 'collapsed'
export type PreviewPersistedMode = 'pip' | 'inspect'
export type InspectGutterSide = 'end' | 'bottom' | 'none'

export type PreviewFloatStored = {
  v: 2
  mode: PreviewPersistedMode
  fullscreenFromInspect: boolean
  left: number
  top: number
}

export function isPreviewPersistedMode(value: unknown): value is PreviewPersistedMode {
  return value === 'pip' || value === 'inspect'
}

export function parsePreviewFloatStored(raw: string | null): PreviewFloatStored | null {
  if (!raw) return null
  try {
    const row = JSON.parse(raw) as Partial<PreviewFloatStored>
    if (row.v !== 2) return null
    if (!isPreviewPersistedMode(row.mode)) return null
    if (typeof row.fullscreenFromInspect !== 'boolean') return null
    if (typeof row.left !== 'number' || !Number.isFinite(row.left)) return null
    if (typeof row.top !== 'number' || !Number.isFinite(row.top)) return null
    return {
      v: 2,
      mode: row.mode,
      fullscreenFromInspect: row.fullscreenFromInspect,
      left: row.left,
      top: row.top,
    }
  } catch {
    return null
  }
}

export function defaultPreviewFloatStored(): PreviewFloatStored {
  return { v: 2, mode: 'inspect', fullscreenFromInspect: false, left: 16, top: 16 }
}

export function loadPreviewFloatStored(): PreviewFloatStored {
  try {
    return parsePreviewFloatStored(hostStorageGet(PREVIEW_FLOAT_STORAGE_KEY))
      ?? defaultPreviewFloatStored()
  } catch {
    return defaultPreviewFloatStored()
  }
}

export function savePreviewFloatStored(row: PreviewFloatStored): boolean {
  try {
    hostStorageSet(PREVIEW_FLOAT_STORAGE_KEY, JSON.stringify(row))
    return true
  } catch {
    return false
  }
}

/** Empty starter is always collapsed. Otherwise the framed inspect window. */
export function resolvePreviewAttentionMode(opts: {
  empty: boolean
  stored: PreviewFloatStored | null
}): PreviewAttentionMode {
  if (opts.empty) return 'collapsed'
  void opts.stored
  return 'inspect'
}

/** Leaving an empty starter opens inspect so the device + input are visible. */
export function attentionModeAfterContentAppears(): 'inspect' {
  return 'inspect'
}

/** Parked home: portal only after the user asks to open preview. */
export function shouldPortalParkedPreview(opts: {
  sessionActive: boolean
  empty: boolean
  requested: boolean
}): boolean {
  return !opts.sessionActive && !opts.empty && opts.requested
}

export function parkedPreviewTargetId(appId: string): string {
  return `studio-parked-preview-${appId}`
}

export function parkedPreviewComposerSlotId(appId: string): string {
  return `studio-parked-composer-${appId}`
}

const parkedPreviewTargets = new Map<string, HTMLElement>()
const parkedPreviewTargetListeners = new Set<() => void>()

function notifyParkedPreviewTargets(): void {
  for (const fn of parkedPreviewTargetListeners) fn()
}

export function registerParkedPreviewTarget(
  appId: string,
  el: HTMLElement | null,
): void {
  if (el) parkedPreviewTargets.set(appId, el)
  else parkedPreviewTargets.delete(appId)
  notifyParkedPreviewTargets()
}

export function getParkedPreviewTarget(appId: string): HTMLElement | null {
  return parkedPreviewTargets.get(appId) ?? null
}

export function subscribeParkedPreviewTargets(fn: () => void): () => void {
  parkedPreviewTargetListeners.add(fn)
  return () => {
    parkedPreviewTargetListeners.delete(fn)
  }
}

/**
 * Stack of create-preview panes. Process and preview peer faces each mount a
 * CreateWorkStage; leaving process must not wipe the preview face's pane with
 * an unconditional null register (that left sceneInSheet with nowhere to portal).
 */
const createPreviewPaneStack: HTMLElement[] = []
const createPreviewPaneListeners = new Set<() => void>()

function notifyCreatePreviewPane(): void {
  for (const fn of createPreviewPaneListeners) fn()
}

function topCreatePreviewPane(): HTMLElement | null {
  return createPreviewPaneStack[createPreviewPaneStack.length - 1] ?? null
}

export function registerCreatePreviewPane(el: HTMLElement | null): void {
  if (!el) return
  const i = createPreviewPaneStack.indexOf(el)
  if (i >= 0) createPreviewPaneStack.splice(i, 1)
  createPreviewPaneStack.push(el)
  notifyCreatePreviewPane()
}

/** Drop only this pane; an earlier peer face stays the portal target. */
export function unregisterCreatePreviewPane(el: HTMLElement | null): void {
  if (!el) return
  const i = createPreviewPaneStack.indexOf(el)
  if (i < 0) return
  createPreviewPaneStack.splice(i, 1)
  notifyCreatePreviewPane()
}

export function getCreatePreviewPane(): HTMLElement | null {
  return topCreatePreviewPane()
}

export function subscribeCreatePreviewPane(fn: () => void): () => void {
  createPreviewPaneListeners.add(fn)
  return () => {
    createPreviewPaneListeners.delete(fn)
  }
}

export function resetCreatePreviewPaneForTests(): void {
  createPreviewPaneStack.length = 0
}

/**
 * True while the create sheet shows its preview page. The live scene sits in
 * the base layer except then, when the device frame is shown inside the sheet.
 */
let createPreviewPageOpen = false
const createPreviewPageOpenListeners = new Set<() => void>()

export function setCreatePreviewPageOpen(open: boolean): void {
  if (createPreviewPageOpen === open) return
  createPreviewPageOpen = open
  for (const fn of createPreviewPageOpenListeners) fn()
}

export function getCreatePreviewPageOpen(): boolean {
  return createPreviewPageOpen
}

export function subscribeCreatePreviewPageOpen(fn: () => void): () => void {
  createPreviewPageOpenListeners.add(fn)
  return () => {
    createPreviewPageOpenListeners.delete(fn)
  }
}

export type PreviewOverlayCommand = {
  appId: string
  attention: Exclude<PreviewAttentionMode, 'collapsed'>
}

let overlayCommand: PreviewOverlayCommand | null = null
const overlayCommandListeners = new Set<() => void>()
const overlayPreviewOpen = new Set<string>()
const overlayPreviewOpenListeners = new Set<() => void>()

function notifyOverlayPreviewOpen(): void {
  for (const fn of overlayPreviewOpenListeners) fn()
}

export function isOverlayPreviewRequested(appId: string): boolean {
  return overlayPreviewOpen.has(appId)
}

export function setOverlayPreviewRequested(appId: string, open: boolean): void {
  const has = overlayPreviewOpen.has(appId)
  if (open === has) return
  if (open) overlayPreviewOpen.add(appId)
  else overlayPreviewOpen.delete(appId)
  notifyOverlayPreviewOpen()
}

export function subscribeOverlayPreviewRequested(fn: () => void): () => void {
  overlayPreviewOpenListeners.add(fn)
  return () => {
    overlayPreviewOpenListeners.delete(fn)
  }
}

export function resetOverlayPreviewRequestedForTests(): void {
  overlayPreviewOpen.clear()
  overlayPreviewOpenListeners.clear()
  overlayCommand = null
}

export function requestPreviewOverlayAttention(
  appId: string,
  attention: Exclude<PreviewAttentionMode, 'collapsed'>,
): void {
  setOverlayPreviewRequested(appId, true)
  overlayCommand = { appId, attention }
  for (const fn of overlayCommandListeners) fn()
}

export function takePreviewOverlayCommand(
  appId: string,
): PreviewOverlayCommand | null {
  if (overlayCommand?.appId !== appId) return null
  const row = overlayCommand
  overlayCommand = null
  return row
}

export function subscribePreviewOverlayCommand(fn: () => void): () => void {
  overlayCommandListeners.add(fn)
  return () => {
    overlayCommandListeners.delete(fn)
  }
}

export function previewOrientationCss(landscape: boolean): { width: number; height: number } {
  return previewDeviceSize(landscape ? 'landscape' : 'portrait')
}

/** True when the float / native slot should report host CSS px (no phone letterbox). */
export function previewFloatFillsHost(opts: {
  fullscreen?: boolean
  chromeHost: boolean
  inlineScene?: boolean
}): boolean {
  return Boolean(opts.fullscreen) || !opts.chromeHost || Boolean(opts.inlineScene)
}

/**
 * CSS px the preview iframe / native slot should report.
 * Fullscreen create underlay and run surfaces fill the measured host
 * (`this-device`); framed pip / inspect keep the fixed phone scene.
 */
export function previewFloatSceneCss(opts: {
  fillHost: boolean
  landscape: boolean
  host: PreviewHostSize
}): { width: number; height: number } {
  if (opts.fillHost) {
    return previewSceneCssSize('this-device', opts.host)
  }
  return previewOrientationCss(opts.landscape)
}

export function pipVisualSize(css: { width: number; height: number }): {
  width: number
  height: number
} {
  const short = Math.min(css.width, css.height)
  const scale = PREVIEW_PIP_SHORT_SIDE / Math.max(1, short)
  return previewSceneVisualSize(css, scale)
}

/** Device visual plus bezel ring. Shared by inspect content box and pip. */
export function previewChromeSize(
  visual: { width: number; height: number },
  bezelChrome: number,
): { width: number; height: number } {
  const chrome = Math.max(0, bezelChrome)
  return {
    width: visual.width + chrome * 2,
    height: visual.height + chrome * 2,
  }
}

/** Pip window box including bezel ring so the phone frame is not clipped. */
export function pipChromeSize(
  visual: { width: number; height: number },
  bezelChrome: number,
): { width: number; height: number } {
  return previewChromeSize(visual, bezelChrome)
}

function previewBezelScale(scale: number): number {
  return Number.isFinite(scale) && scale > 0 ? scale : 1
}

/** Unscaled wrap length so it matches the zoomed device. Not iframe CSS px. */
export function previewBezelVisualPx(logicalPx: number, scale: number): number {
  return Math.max(0, logicalPx) * previewBezelScale(scale)
}

/** Unscaled wrap radius so it matches the zoomed 47px device. */
export function previewBezelVisualRadius(scale: number): number {
  return previewBezelVisualPx(PREVIEW_BEZEL_RADIUS_PX, scale)
}

/** Unscaled wrap ring so it matches the zoomed 10px device. */
export function previewBezelVisualRing(scale: number): number {
  return previewBezelVisualPx(PREVIEW_BEZEL_RING_PX, scale)
}

/** Unscaled wrap chrome so the zoomed ring is not clipped. */
export function previewBezelVisualChrome(scale: number): number {
  return previewBezelVisualPx(PREVIEW_BEZEL_CHROME_PX, scale)
}

export type InspectLayoutOpts = {
  /** Extra strip already outside the host (create framed). Do not pass the same composer twice. */
  composerReserve?: number
  bezelChrome?: number
  /** Override the portrait/landscape rail. Create test stage uses `none`. */
  gutter?: InspectGutterSide
  /** Extra inset on top of `PREVIEW_FLOAT_PAD`. */
  stagePad?: number
  /** Multiply the contain-fit scale. `1` fills the inner box. */
  stageFit?: number
  /** Bottom desk strip reserved for the trial caption. */
  hintSlot?: number
}

export function inspectCanvasBox(
  host: PreviewHostSize,
  dockInset: number,
  opts?: InspectLayoutOpts,
): { left: number; top: number; width: number; height: number } {
  const pad = PREVIEW_FLOAT_PAD + Math.max(0, opts?.stagePad ?? 0)
  const composer = Math.max(0, opts?.composerReserve ?? 0)
  const hint = Math.max(0, opts?.hintSlot ?? 0)
  const availW = Math.max(1, host.width - pad * 2)
  const availH = Math.max(
    1,
    host.height - Math.max(0, dockInset) - composer - hint - pad * 2,
  )
  return {
    width: availW,
    height: availH,
    left: pad,
    top: pad,
  }
}

export type InspectLayout = {
  box: { left: number; top: number; width: number; height: number }
  scale: number
  visual: { width: number; height: number }
  gutter: InspectGutterSide
  leftoverW: number
  leftoverH: number
}

export function inspectLayout(
  css: { width: number; height: number },
  host: PreviewHostSize,
  dockInset: number,
  opts?: InspectLayoutOpts,
): InspectLayout {
  const box = inspectCanvasBox(host, dockInset, opts)
  const bezel = Math.max(0, opts?.bezelChrome ?? PREVIEW_BEZEL_CHROME_PX)
  const gutter: InspectGutterSide =
    opts?.gutter ?? (css.height >= css.width ? 'end' : 'bottom')
  const innerW =
    gutter === 'end' ? Math.max(1, box.width - PREVIEW_GUTTER_MIN) : box.width
  const innerH =
    gutter === 'bottom' ? Math.max(1, box.height - PREVIEW_GUTTER_MIN) : box.height
  const fit = Math.max(0.05, Math.min(1, opts?.stageFit ?? 1))
  const scale = Math.max(
    0.05,
    Math.min(
      innerW / Math.max(1, css.width + bezel * 2),
      innerH / Math.max(1, css.height + bezel * 2),
    ) * fit,
  )
  const visualW = css.width * scale
  const visualH = css.height * scale
  const leftoverW = gutter === 'end' ? PREVIEW_GUTTER_MIN : box.width - visualW
  const leftoverH = gutter === 'bottom' ? PREVIEW_GUTTER_MIN : box.height - visualH
  return {
    box,
    scale,
    visual: { width: visualW, height: visualH },
    gutter,
    leftoverW,
    leftoverH,
  }
}

/**
 * Inspect window is the device + rail + optional overlay composer.
 * Do not use `layout.box` (the leftover canvas) as the float size.
 * Framed create: composerReserve 0 — the sheet foot already holds input.
 * Overlay inspect: pass PREVIEW_COMPOSER_RESERVE so the parked input sits under the device.
 */
export function inspectContentBox(
  layout: Pick<InspectLayout, 'box' | 'visual' | 'gutter' | 'scale'>,
  opts?: { composerReserve?: number; bezelChrome?: number },
): { left: number; top: number; width: number; height: number } {
  const bezel = Math.max(
    0,
    opts?.bezelChrome ?? previewBezelVisualChrome(layout.scale),
  )
  const composer = Math.max(0, opts?.composerReserve ?? 0)
  const chrome = previewChromeSize(layout.visual, bezel)
  const gutterW = layout.gutter === 'end' ? PREVIEW_GUTTER_MIN : 0
  const gutterH = layout.gutter === 'bottom' ? PREVIEW_GUTTER_MIN : 0
  const width = chrome.width + gutterW
  const height = chrome.height + gutterH + composer
  const left =
    layout.gutter === 'none'
      ? layout.box.left + Math.max(0, (layout.box.width - width) / 2)
      : layout.box.left
  const top =
    layout.gutter === 'none'
      ? layout.box.top + Math.max(0, (layout.box.height - height) / 2)
      : layout.box.top
  return {
    left,
    top,
    width,
    height,
  }
}

export function previewTrialHintVisible(
  shownAt: number,
  now: number,
  hideAfterMs = PREVIEW_TRIAL_HINT_HIDE_MS,
): boolean {
  return now - shownAt < hideAfterMs
}

export function createPreviewStageLayoutOpts(bezelChrome: number): InspectLayoutOpts {
  return {
    composerReserve: 0,
    bezelChrome,
    gutter: 'none',
  }
}

/**
 * Framed contain-fit only: while the soft keyboard is open, keep the last
 * closed-keyboard host height so scale does not drop with `--vvh`, and return
 * a negative `translateY` so the same-size phone moves up instead of shrinking.
 * Do not enable when `previewFloatFillsHost` — fillHost sets scene CSS to the
 * host size (scale 1); latching a taller CSS box than the layout leaves a
 * stale iframe `--keyboard-inset` blank after dismiss. Underlay peek uses
 * `--vvh-closed` on `.studio-body` instead.
 */
export type PreviewFocusInputRect = {
  top: number
  bottom: number
  height?: number
}

export const PREVIEW_KEYBOARD_FOCUS_MARGIN_PX = 16

/**
 * Framed create inspect: negative translateY pans the float up while the host
 * shrinks with the soft keyboard. Uses the focused preview input rect when
 * available; {@link latchCreateUnderlayHostSize} only latches host height.
 */
export function computePreviewKeyboardTranslateY(opts: {
  keyboardOpen: boolean
  enabled: boolean
  measuredHeight: number
  hostHeight: number
  stageTop: number
  stageScale: number
  focusRect: PreviewFocusInputRect | null
  margin?: number
}): number {
  if (!opts.enabled || !opts.keyboardOpen) return 0
  const maxShift = Math.max(
    0,
    Math.round(opts.hostHeight) - Math.round(opts.measuredHeight),
  )
  if (maxShift <= 0) return 0
  if (!opts.focusRect) return 0
  const scale =
    Number.isFinite(opts.stageScale) && opts.stageScale > 0 ? opts.stageScale : 1
  const margin = opts.margin ?? PREVIEW_KEYBOARD_FOCUS_MARGIN_PX
  const inputTop = opts.stageTop + opts.focusRect.top * scale
  const inputBottom = opts.stageTop + opts.focusRect.bottom * scale
  if (inputBottom + margin <= opts.measuredHeight) return 0
  const needed = inputBottom + margin - opts.measuredHeight
  const maxWithoutClippingTop = Math.max(0, inputTop - margin)
  const shift = Math.min(maxShift, needed, maxWithoutClippingTop)
  return shift > 0 ? -Math.round(shift) : 0
}

export function latchCreateUnderlayHostSize(opts: {
  measured: PreviewHostSize
  latchedHeight: number | null
  keyboardOpen: boolean
  enabled: boolean
}): {
  host: PreviewHostSize
  latchedHeight: number | null
  /** Negative = shift the phone up by how much the host shrank. */
  translateY: number
} {
  const width = Math.max(1, Math.round(opts.measured.width))
  const height = Math.max(1, Math.round(opts.measured.height))
  if (!opts.enabled) {
    return { host: { width, height }, latchedHeight: null, translateY: 0 }
  }
  if (!opts.keyboardOpen) {
    return { host: { width, height }, latchedHeight: height, translateY: 0 }
  }
  const latch =
    opts.latchedHeight != null && opts.latchedHeight > 0
      ? opts.latchedHeight
      : height
  const hostHeight = Math.max(height, latch)
  return {
    host: { width, height: hostHeight },
    latchedHeight: latch,
    translateY: Math.min(0, height - hostHeight),
  }
}

export function defaultPipOrigin(
  visual: { width: number; height: number },
  host: PreviewHostSize,
  dockInset: number,
  opts?: { corner?: 'end-end' | 'end-start' },
): { left: number; top: number } {
  const pad = PREVIEW_FLOAT_PAD
  const top =
    opts?.corner === 'end-start'
      ? pad
      : host.height - Math.max(0, dockInset) - visual.height - pad
  return clampPreviewFloatOrigin(
    {
      left: host.width - visual.width - pad,
      top,
      width: visual.width,
      height: visual.height,
    },
    host,
    dockInset,
  )
}

export function clampPreviewFloatOrigin(
  box: { left: number; top: number; width: number; height: number },
  host: PreviewHostSize,
  dockInset: number,
): { left: number; top: number } {
  const pad = PREVIEW_FLOAT_PAD
  const maxLeft = Math.max(pad, host.width - box.width - pad)
  const maxTop = Math.max(pad, host.height - Math.max(0, dockInset) - box.height - pad)
  return {
    left: Math.min(maxLeft, Math.max(pad, box.left)),
    top: Math.min(maxTop, Math.max(pad, box.top)),
  }
}

/**
 * Overlay-back only after the user entered fullscreen from inspect.
 * Phone fill and create-IM use their own stacks.
 */
export function shouldPushPreviewFullscreenBack(opts: {
  createIm: boolean
  fullscreen: boolean
  enteredFromInspect: boolean
}): boolean {
  if (opts.createIm) return false
  if (!opts.fullscreen) return false
  return opts.enteredFromInspect
}

export function readDockInsetPx(el: HTMLElement | null): number {
  if (!el) return 0
  const raw = getComputedStyle(el).getPropertyValue('--studio-dock-inset')
  const n = Number.parseFloat(raw)
  return Number.isFinite(n) && n > 0 ? n : 0
}

export function measurePreviewHostSize(el: HTMLElement | null): PreviewHostSize {
  if (!el) return { width: 390, height: 844 }
  const r = el.getBoundingClientRect()
  return {
    width: Math.max(1, Math.round(r.width)),
    height: Math.max(1, Math.round(r.height)),
  }
}

export function measureViewportHostSize(): PreviewHostSize {
  if (typeof window === 'undefined') return { width: 390, height: 844 }
  return {
    width: Math.max(1, Math.round(window.innerWidth)),
    height: Math.max(1, Math.round(window.innerHeight)),
  }
}
