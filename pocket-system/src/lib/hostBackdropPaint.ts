/**
 * Whether backdrop-filter actually paints (not just CSS.supports).
 * Cached; probed once after lists_ready on cache miss.
 *
 * Android: dual PixelCopy of the real dock glass (plate vs blur) — no
 * dedicated red/blue fixture. iOS / Mac / browser: CSS.supports → ok.
 */

import { isIosShell, isMacShell } from './a2hs.ts'
import { addHostCustomEventListener } from './bridgeChannel.ts'
import { parseChromeMajorFromUa } from './hostChromeMajor.ts'
import {
  hostStorageGet,
  hostStorageRemove,
  hostStorageSet,
} from './hostStorage.ts'

export type HostBackdropPaint = 'ok' | 'flat'

/**
 * v5: cache is `{paint, webview}` and only counts for the Chromium major that
 * produced it. v4 entries are never read.
 */
export const HOST_BACKDROP_PAINT_KEY = 'sepzok.backdropPaint.v5'
/** Failed-launch counter `{webview, n}`; inconclusive launches only. */
export const HOST_BACKDROP_PAINT_ATTEMPTS_KEY = 'sepzok.backdropPaint.v5.attempts'
/** Last probe report `{paint, source, ...}`; read by the diagnostic pack. */
export const HOST_BACKDROP_PAINT_REPORT_KEY = 'sepzok.backdropPaint.v5.report'
/** After this many launches that end inconclusive, record flat and stop probing. */
export const BACKDROP_PROBE_MAX_FAILED_LAUNCHES = 3
export const HOST_BACKDROP_PAINT_CHANGE_EVENT = 'sepzok-backdrop-paint-change'
/** Safe until a probe (or cache) proves blur paints. */
export const DEFAULT_HOST_BACKDROP_PAINT: HostBackdropPaint = 'flat'

/** Temporary html[data-backdrop-paint-probe] values during Android dual capture. */
export const BACKDROP_PAINT_PROBE_PLATE = 'plate'
export const BACKDROP_PAINT_PROBE_BLUR = 'blur'
/** Opaque plate, no blur: proves the sampler sees composited change at all. */
export const BACKDROP_PAINT_PROBE_CONTROL = 'control'

/** Blur radius forced on the dock while probing (matches product dock blur). */
export const BACKDROP_PROBE_BLUR_PX = 32

/**
 * Max channel-sum delta (R+G+B abs) between plate and blur samples that still
 * counts as flat (blur did not change the glass).
 */
export const BACKDROP_PAINT_DELTA_FLAT_MAX = 6
/**
 * Min channel-sum delta that proves blur painted (wallpaper softens under glass).
 */
export const BACKDROP_PAINT_DELTA_OK_MIN = 18
/**
 * Min plate↔control delta. Below this the sampler cannot see composited change,
 * so no blur verdict from it is trusted.
 */
export const BACKDROP_PAINT_CONTROL_MIN = 30

/** @deprecated red/blue fixture path removed; kept for old test imports. */
export const FIXTURE_BLUR_PX = BACKDROP_PROBE_BLUR_PX
/** @deprecated */
export const BACKDROP_PAINT_BLEED_MIN = 40
/** @deprecated seam-center classifier removed; kept for old test imports. */
export const BACKDROP_PAINT_MIX_MAX_RB_DIFF = 80

const GLASS_PROBE_SELECTORS = ['.launcher-dock', '.sv-seat-dock'] as const
const MIN_GLASS_PROBE_PX = 32
const PROBE_TARGET_RETRIES = 6
const PROBE_TARGET_RETRY_MS = 400

export type BackdropPaintRgb = { r: number; g: number; b: number }

/** ok / flat are conclusive. inconclusive must not be cached. */
export type BackdropProbeVerdict = HostBackdropPaint | 'inconclusive'

export type BackdropPaintHalves = {
  left: BackdropPaintRgb
  right: BackdropPaintRgb
}

const PAINTS = new Set<string>(['ok', 'flat'])

let probeInFlight: Promise<HostBackdropPaint> | null = null

export function isHostBackdropPaint(value: unknown): value is HostBackdropPaint {
  return typeof value === 'string' && PAINTS.has(value)
}

/** Chromium major of this WebView from the UA. Null when the UA has none. */
export function currentWebviewMajor(): number | null {
  if (typeof navigator === 'undefined') return null
  return parseChromeMajorFromUa(navigator.userAgent || '')
}

/** Cache only counts for the WebView major that wrote it. Other majors = no cache. */
function readCacheRecord(): {
  paint: HostBackdropPaint
  webview: number | null
} | null {
  let raw: string | null
  try {
    raw = hostStorageGet(HOST_BACKDROP_PAINT_KEY)
  } catch {
    return null
  }
  if (!raw) return null
  try {
    const row = JSON.parse(raw) as { paint?: unknown; webview?: unknown } | null
    if (!row || !isHostBackdropPaint(row.paint)) return null
    const webview = typeof row.webview === 'number' ? row.webview : null
    if (webview !== currentWebviewMajor()) return null
    return { paint: row.paint, webview }
  } catch {
    return null
  }
}

export function loadHostBackdropPaint(): HostBackdropPaint {
  return readCacheRecord()?.paint ?? DEFAULT_HOST_BACKDROP_PAINT
}

export function readHostBackdropPaint(): HostBackdropPaint {
  if (typeof document === 'undefined') return DEFAULT_HOST_BACKDROP_PAINT
  const raw = document.documentElement.dataset.backdropPaint
  if (isHostBackdropPaint(raw)) return raw
  return loadHostBackdropPaint()
}

export function applyHostBackdropPaint(paint: HostBackdropPaint): void {
  if (typeof document === 'undefined') return
  document.documentElement.dataset.backdropPaint = paint
}

/** Sync: restore cached mode onto <html> before first glass badges paint. */
export function applyHostBackdropPaintFromCache(): HostBackdropPaint {
  const paint = loadHostBackdropPaint()
  applyHostBackdropPaint(paint)
  return paint
}

export function saveHostBackdropPaint(paint: HostBackdropPaint): void {
  if (!isHostBackdropPaint(paint)) {
    throw new Error(`无效毛玻璃探测结果：${String(paint)}`)
  }
  try {
    hostStorageSet(
      HOST_BACKDROP_PAINT_KEY,
      JSON.stringify({ paint, webview: currentWebviewMajor() }),
    )
  } catch {
    /* ignore */
  }
  applyHostBackdropPaint(paint)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(HOST_BACKDROP_PAINT_CHANGE_EVENT, {
        detail: { paint },
      }),
    )
  }
}

export function subscribeHostBackdropPaint(
  callback: (paint: HostBackdropPaint) => void,
): () => void {
  if (typeof window === 'undefined') return () => {}
  const handler = () => callback(readHostBackdropPaint())
  const stop = addHostCustomEventListener(
    HOST_BACKDROP_PAINT_CHANGE_EVENT,
    handler,
  )
  window.addEventListener('storage', handler)
  return () => {
    stop()
    window.removeEventListener('storage', handler)
  }
}

export function cssSupportsBackdropFilter(): boolean {
  if (typeof CSS === 'undefined' || typeof CSS.supports !== 'function') {
    return false
  }
  return (
    CSS.supports('backdrop-filter', 'blur(2px)') ||
    CSS.supports('-webkit-backdrop-filter', 'blur(2px)')
  )
}

/** Installed hosts expose PixelCopy / equivalent; browsers do not. */
export function hasNativeVisibleCapture(): boolean {
  if (typeof window === 'undefined') return false
  const android = window.SepzokAndroid
  const ios = window.SepzokIos
  const mac = window.SepzokMac
  return (
    (typeof android?.captureVisible === 'function') ||
    (typeof ios?.captureVisible === 'function') ||
    (typeof mac?.captureVisible === 'function')
  )
}

/** erf approximation (Abramowitz & Stegun 7.1.26). */
function erfApprox(x: number): number {
  const sign = x < 0 ? -1 : 1
  const ax = Math.abs(x)
  const t = 1 / (1 + 0.3275911 * ax)
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) *
      t +
      0.254829592) *
      t *
      Math.exp(-ax * ax))
  return sign * y
}

/**
 * Other-channel value (0–255) of a 0|255 step, `distancePx` from the seam,
 * under CSS `blur(blurPx)` (stddev = radius). Kept for math / docs tests.
 */
export function backdropStepBleed(blurPx: number, distancePx: number): number {
  if (!(blurPx > 0)) return 0
  const x = distancePx / (blurPx * Math.SQRT2)
  return 255 * 0.5 * (1 - erfApprox(x))
}

export function rgbChannelSumDelta(
  a: BackdropPaintRgb,
  b: BackdropPaintRgb,
): number {
  return Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b)
}

/**
 * Dual-capture classifier: same glass rect without blur vs with blur.
 * Blur that paints softens wallpaper under the plate → channel delta rises.
 * Identical captures → flat. Mid band / noisy → inconclusive (do not cache).
 */
export function classifyBackdropProbeDelta(
  plate: BackdropPaintHalves,
  blurred: BackdropPaintHalves,
): BackdropProbeVerdict {
  const left = rgbChannelSumDelta(plate.left, blurred.left)
  const right = rgbChannelSumDelta(plate.right, blurred.right)
  const delta = Math.max(left, right)
  if (delta >= BACKDROP_PAINT_DELTA_OK_MIN) return 'ok'
  if (delta <= BACKDROP_PAINT_DELTA_FLAT_MAX) return 'flat'
  return 'inconclusive'
}

/**
 * @deprecated red/blue fixture classifier. Prefer classifyBackdropProbeDelta.
 */
export function classifyBackdropProbe(
  left: BackdropPaintRgb,
  right: BackdropPaintRgb,
): BackdropProbeVerdict {
  const leftBleed = left.b >= BACKDROP_PAINT_BLEED_MIN
  const rightBleed = right.r >= BACKDROP_PAINT_BLEED_MIN
  if (leftBleed && rightBleed && left.r >= 40 && right.b >= 40 && left.g <= 80 && right.g <= 80) {
    return 'ok'
  }
  const leftHard =
    left.r >= 140 && left.b < BACKDROP_PAINT_BLEED_MIN && left.r > left.b + 80
  const rightHard =
    right.b >= 140 &&
    right.r < BACKDROP_PAINT_BLEED_MIN &&
    right.b > right.r + 80
  if (leftHard && rightHard) return 'flat'
  return 'inconclusive'
}

/** @deprecated use classifyBackdropProbeDelta. */
export function classifyBackdropPaintHalves(
  left: BackdropPaintRgb,
  right: BackdropPaintRgb,
): HostBackdropPaint {
  return classifyBackdropProbe(left, right) === 'ok' ? 'ok' : 'flat'
}

/** @deprecated use classifyBackdropProbeDelta. */
export function classifyBackdropPaintSample(
  r: number,
  g: number,
  b: number,
): HostBackdropPaint {
  void g
  return Math.abs(r - b) <= BACKDROP_PAINT_MIX_MAX_RB_DIFF ? 'ok' : 'flat'
}

function waitTwoFrames(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame !== 'function') {
      setTimeout(resolve, 32)
      return
    }
    requestAnimationFrame(() => {
      requestAnimationFrame(() => resolve())
    })
  })
}

/** Let the compositor present probe styles before PixelCopy. */
async function waitForCompositorPresent(): Promise<void> {
  await waitTwoFrames()
  await waitTwoFrames()
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 120)
  })
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

/**
 * Product chrome that already sits over wallpaper — used instead of a
 * dedicated fixture square.
 */
function isGlassProbeElement(el: Element | null): el is HTMLElement {
  return (
    !!el &&
    typeof (el as HTMLElement).getBoundingClientRect === 'function'
  )
}

export function findBackdropPaintGlassTarget(): HTMLElement | null {
  if (typeof document === 'undefined') return null
  for (const sel of GLASS_PROBE_SELECTORS) {
    const el = document.querySelector(sel)
    if (!isGlassProbeElement(el)) continue
    const rect = el.getBoundingClientRect()
    if (rect.width >= MIN_GLASS_PROBE_PX && rect.height >= MIN_GLASS_PROBE_PX) {
      return el
    }
  }
  return null
}

export type BackdropPaintProbeMode =
  | typeof BACKDROP_PAINT_PROBE_PLATE
  | typeof BACKDROP_PAINT_PROBE_BLUR
  | typeof BACKDROP_PAINT_PROBE_CONTROL

export function setBackdropPaintProbeMode(
  mode: BackdropPaintProbeMode | null,
): void {
  if (typeof document === 'undefined') return
  if (!mode) {
    delete document.documentElement.dataset.backdropPaintProbe
    return
  }
  document.documentElement.dataset.backdropPaintProbe = mode
}

function hostBridgeToken(): string {
  return typeof window !== 'undefined'
    ? window.__sepzokHostBridgeToken?.trim() || ''
    : ''
}

function readProbeRgb(raw: unknown): BackdropPaintRgb | null {
  if (!raw || typeof raw !== 'object') return null
  const row = raw as { r?: unknown; g?: unknown; b?: unknown }
  const r = Number(row.r)
  const g = Number(row.g)
  const b = Number(row.b)
  if (![r, g, b].every((n) => Number.isFinite(n))) return null
  return { r, g, b }
}

/**
 * Android PixelCopy of a CSS rect. `unsupported` when this host has no
 * composited probe. Null = inconclusive capture.
 */
function readAndroidCompositedHalves(
  spec: string,
): BackdropPaintHalves | 'unsupported' | null {
  if (typeof window === 'undefined') return 'unsupported'
  const android = window.SepzokAndroid
  if (!android || typeof android.sampleBackdropProbe !== 'function') {
    return 'unsupported'
  }
  const token = hostBridgeToken()
  if (!token) return null
  let raw: string | null = null
  try {
    raw = android.sampleBackdropProbe(token, spec)
  } catch {
    return null
  }
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as {
      ok?: boolean
      composited?: boolean
      left?: unknown
      right?: unknown
    }
    if (!parsed?.ok || parsed.composited !== true) return null
    const left = readProbeRgb(parsed.left)
    const right = readProbeRgb(parsed.right)
    if (!left || !right) return null
    return { left, right }
  } catch {
    return null
  }
}

function glassRectSpec(el: HTMLElement): string {
  const rect = el.getBoundingClientRect()
  return JSON.stringify({
    l: rect.left,
    t: rect.top,
    w: rect.width,
    h: rect.height,
    vw: window.innerWidth,
    vh: window.innerHeight,
  })
}

/**
 * WKWebView (iOS / Mac) always composites backdrop-filter when CSS.supports
 * says so. Never run PixelCopy dual-capture there.
 */
export function trustCssBackdropWithoutFixture(): boolean {
  try {
    return isIosShell() || isMacShell()
  } catch {
    return false
  }
}

/**
 * Native backdrop-paint verdict. Only `mode: "css"` trusts CSS; anything else
 * (bad JSON, unknown mode, non-string, rejected RPC) keeps the PixelCopy probe.
 */
export type AndroidBackdropPaintTrust = {
  css: boolean
  /** Build.BRAND / Build.MODEL as the OS reports them. Diagnostics only. */
  brand: string | null
  model: string | null
}

const NO_NATIVE_TRUST: AndroidBackdropPaintTrust = {
  css: false,
  brand: null,
  model: null,
}

function trustFromReply(parsed: unknown): AndroidBackdropPaintTrust {
  const reply = parsed as {
    mode?: unknown
    brand?: unknown
    model?: unknown
  } | null
  return {
    css: reply?.mode === 'css',
    brand: typeof reply?.brand === 'string' ? reply.brand : null,
    model: typeof reply?.model === 'string' ? reply.model : null,
  }
}

/**
 * Parse the reply body `{"mode","brand","model"}`. brand / model are reported,
 * never used to decide.
 */
export function parseAndroidBackdropPaintTrustInfo(
  raw: unknown,
): AndroidBackdropPaintTrust {
  if (typeof raw !== 'string' || !raw) return NO_NATIVE_TRUST
  try {
    return trustFromReply(JSON.parse(raw))
  } catch {
    return NO_NATIVE_TRUST
  }
}

/**
 * Parse the systemUiRpc envelope `{ok,status,body}` for method backdropPaintTrust.
 * A deny envelope (rejected host token) or any other non-ok reply is probe.
 */
function parseBackdropPaintTrustEnvelope(raw: unknown): AndroidBackdropPaintTrust {
  if (typeof raw !== 'string' || !raw) return NO_NATIVE_TRUST
  try {
    const envelope = JSON.parse(raw) as { ok?: unknown; body?: unknown } | null
    if (envelope?.ok !== true) return NO_NATIVE_TRUST
    return trustFromReply(envelope.body)
  } catch {
    return NO_NATIVE_TRUST
  }
}

export function parseAndroidBackdropPaintTrust(raw: unknown): boolean {
  return parseAndroidBackdropPaintTrustInfo(raw).css
}

/**
 * Native verdict for this device family, via systemUiRpc(method backdropPaintTrust).
 * Missing bridge, empty token, rejected token, or a throw all return false:
 * the PixelCopy probe stays in charge.
 */
function readAndroidBackdropPaintTrust(): AndroidBackdropPaintTrust {
  if (typeof window === 'undefined') return NO_NATIVE_TRUST
  const android = window.SepzokAndroid
  if (!android || typeof android.systemUiRpc !== 'function') {
    return NO_NATIVE_TRUST
  }
  const token = hostBridgeToken()
  if (!token) return NO_NATIVE_TRUST
  try {
    return parseBackdropPaintTrustEnvelope(
      android.systemUiRpc(token, 'backdropPaintTrust', '{}'),
    )
  } catch {
    return NO_NATIVE_TRUST
  }
}

function androidTrustsCssBackdropPaint(): boolean {
  return readAndroidBackdropPaintTrust().css
}

/**
 * CSS.supports is the paint verdict, no PixelCopy: WKWebView (iOS / Mac) and
 * Android families whose capture cannot see composited blur (vivo / iQOO).
 */
export function trustCssBackdropPaint(): boolean {
  return trustCssBackdropWithoutFixture() || androidTrustsCssBackdropPaint()
}

/** Android PixelCopy dual-capture is the only native paint probe. */
export function needsAndroidBackdropPaintProbe(): boolean {
  if (typeof window === 'undefined') return false
  if (trustCssBackdropPaint()) return false
  return typeof window.SepzokAndroid?.sampleBackdropProbe === 'function'
}

/** @deprecated use needsAndroidBackdropPaintProbe — no on-screen fixture. */
export function needsBackdropPaintFixture(): boolean {
  return needsAndroidBackdropPaintProbe()
}

async function sampleGlassHalvesOnce(
  el: HTMLElement,
): Promise<BackdropPaintHalves | null> {
  const first = readAndroidCompositedHalves(glassRectSpec(el))
  if (first === 'unsupported') return null
  if (first) return first
  // Gradient / glass can settle after the first present; one hard miss must
  // not end the probe — retry after the compositor catches up.
  await delay(320)
  const again = readAndroidCompositedHalves(glassRectSpec(el))
  if (again === 'unsupported' || !again) return null
  return again
}

export type BackdropProbeOutcome = {
  verdict: BackdropProbeVerdict
  /** Round-one plate↔blur delta; null when no blur sample was taken. */
  plateBlurDelta: number | null
  /** Plate↔control delta; null when the control sample was not taken. */
  controlDelta: number | null
}

const NO_PROBE: BackdropProbeOutcome = {
  verdict: 'inconclusive',
  plateBlurDelta: null,
  controlDelta: null,
}

/** Stricter side decides: the larger of left / right channel-sum deltas. */
export function backdropProbeHalvesDelta(
  a: BackdropPaintHalves,
  b: BackdropPaintHalves,
): number {
  return Math.max(
    rgbChannelSumDelta(a.left, b.left),
    rgbChannelSumDelta(a.right, b.right),
  )
}

/** Control proves the sampler sees composited change between plate and opaque plate. */
export function classifyBackdropProbeControl(
  plate: BackdropPaintHalves,
  control: BackdropPaintHalves,
): boolean {
  return backdropProbeHalvesDelta(plate, control) >= BACKDROP_PAINT_CONTROL_MIN
}

async function captureProbeMode(
  glass: HTMLElement,
  mode: BackdropPaintProbeMode,
): Promise<BackdropPaintHalves | null> {
  setBackdropPaintProbeMode(mode)
  await waitForCompositorPresent()
  return sampleGlassHalvesOnce(glass)
}

/**
 * One-shot probe with structured result. Android only; iOS / Mac / browser
 * return by CSS.supports. Order: plate → control → blur.
 * ok: one blur delta ≥ OK_MIN. flat: control proves sampling, and two
 * independent plate→blur rounds both ≤ FLAT_MAX. Anything else: inconclusive.
 */
export async function probeHostBackdropPaintDetailed(): Promise<BackdropProbeOutcome> {
  if (typeof document === 'undefined') return NO_PROBE
  if (!cssSupportsBackdropFilter()) return { ...NO_PROBE, verdict: 'flat' }
  if (trustCssBackdropPaint()) return { ...NO_PROBE, verdict: 'ok' }
  if (!needsAndroidBackdropPaintProbe()) return { ...NO_PROBE, verdict: 'ok' }

  const glass = findBackdropPaintGlassTarget()
  if (!glass) return NO_PROBE

  try {
    const plate = await captureProbeMode(glass, BACKDROP_PAINT_PROBE_PLATE)
    if (!plate) return NO_PROBE
    const control = await captureProbeMode(glass, BACKDROP_PAINT_PROBE_CONTROL)
    if (!control) return NO_PROBE
    const controlDelta = backdropProbeHalvesDelta(plate, control)
    if (!classifyBackdropProbeControl(plate, control)) {
      return { verdict: 'inconclusive', plateBlurDelta: null, controlDelta }
    }

    const blurOne = await captureProbeMode(glass, BACKDROP_PAINT_PROBE_BLUR)
    if (!blurOne) {
      return { verdict: 'inconclusive', plateBlurDelta: null, controlDelta }
    }
    const plateBlurDelta = backdropProbeHalvesDelta(plate, blurOne)
    const first = classifyBackdropProbeDelta(plate, blurOne)
    if (first !== 'flat') {
      return { verdict: first, plateBlurDelta, controlDelta }
    }

    // Flat in round one: a second, independent plate→blur round must agree.
    await delay(320)
    const plateTwo = await captureProbeMode(glass, BACKDROP_PAINT_PROBE_PLATE)
    if (!plateTwo) return { verdict: 'inconclusive', plateBlurDelta, controlDelta }
    const blurTwo = await captureProbeMode(glass, BACKDROP_PAINT_PROBE_BLUR)
    if (!blurTwo) return { verdict: 'inconclusive', plateBlurDelta, controlDelta }
    return {
      verdict: classifyBackdropProbeDelta(plateTwo, blurTwo),
      plateBlurDelta,
      controlDelta,
    }
  } catch {
    return NO_PROBE
  } finally {
    setBackdropPaintProbeMode(null)
  }
}

/** Verdict only; use probeHostBackdropPaintDetailed for deltas. */
export async function probeHostBackdropPaint(): Promise<BackdropProbeVerdict> {
  return (await probeHostBackdropPaintDetailed()).verdict
}

export type BackdropPaintReportSource = 'probe' | 'css-trust' | 'attempts-exhausted'

export type BackdropPaintReport = {
  paint: BackdropProbeVerdict
  source: BackdropPaintReportSource
  /** Chromium major of the WebView that produced this report. */
  webview: number | null
  brand: string | null
  model: string | null
  plateBlurDelta: number | null
  controlDelta: number | null
  /** Failed launches counted so far (0 after a conclusive result). */
  attempts: number
  ts: number
}

type BackdropPaintReportBody = Omit<BackdropPaintReport, 'webview' | 'ts'>

function writeBackdropPaintReport(body: BackdropPaintReportBody): void {
  const report: BackdropPaintReport = {
    ...body,
    webview: currentWebviewMajor(),
    ts: Date.now(),
  }
  const line = JSON.stringify(report)
  try {
    hostStorageSet(HOST_BACKDROP_PAINT_REPORT_KEY, line)
  } catch {
    /* storage full / private mode: the console line still lands in logcat */
  }
  console.info(`[sepzok-backdrop] ${line}`)
}

export function readHostBackdropPaintReport(): BackdropPaintReport | null {
  let raw: string | null
  try {
    raw = hostStorageGet(HOST_BACKDROP_PAINT_REPORT_KEY)
  } catch {
    return null
  }
  if (!raw) return null
  try {
    const row = JSON.parse(raw) as BackdropPaintReport | null
    return row && typeof row === 'object' ? row : null
  } catch {
    return null
  }
}

/** Failed-launch count for this WebView major. A different major starts at 0. */
function readFailedLaunches(): number {
  let raw: string | null
  try {
    raw = hostStorageGet(HOST_BACKDROP_PAINT_ATTEMPTS_KEY)
  } catch {
    return 0
  }
  if (!raw) return 0
  try {
    const row = JSON.parse(raw) as { webview?: unknown; n?: unknown } | null
    if (!row) return 0
    const webview = typeof row.webview === 'number' ? row.webview : null
    if (webview !== currentWebviewMajor()) return 0
    return typeof row.n === 'number' && Number.isInteger(row.n) && row.n > 0
      ? row.n
      : 0
  } catch {
    return 0
  }
}

function writeFailedLaunches(n: number): void {
  try {
    hostStorageSet(
      HOST_BACKDROP_PAINT_ATTEMPTS_KEY,
      JSON.stringify({ webview: currentWebviewMajor(), n }),
    )
  } catch {
    /* storage unavailable: the next launch probes again, counted from 0 */
  }
}

function clearFailedLaunches(): void {
  hostStorageRemove(HOST_BACKDROP_PAINT_ATTEMPTS_KEY)
}

/** Repeated inconclusive launches: record flat, stop probing this WebView major. */
function recordExhaustedAsFlat(
  base: Pick<BackdropPaintReportBody, 'brand' | 'model'>,
  last: BackdropProbeOutcome,
  failures: number,
): HostBackdropPaint {
  saveHostBackdropPaint('flat')
  clearFailedLaunches()
  writeBackdropPaintReport({
    paint: 'flat',
    source: 'attempts-exhausted',
    ...base,
    plateBlurDelta: last.plateBlurDelta,
    controlDelta: last.controlDelta,
    attempts: failures,
  })
  return 'flat'
}

/**
 * One launch of probing. Conclusive ok / flat is cached. Inconclusive is not
 * cached: this launch uses flat (the default) and counts as a failed launch.
 */
async function runLaunchProbe(
  native: AndroidBackdropPaintTrust,
): Promise<HostBackdropPaint> {
  const base = { brand: native.brand, model: native.model }
  const priorFailures = readFailedLaunches()
  if (priorFailures >= BACKDROP_PROBE_MAX_FAILED_LAUNCHES) {
    return recordExhaustedAsFlat(base, NO_PROBE, priorFailures)
  }
  let last: BackdropProbeOutcome = NO_PROBE
  for (let attempt = 0; attempt < PROBE_TARGET_RETRIES; attempt += 1) {
    last = await probeHostBackdropPaintDetailed()
    if (last.verdict !== 'inconclusive') {
      saveHostBackdropPaint(last.verdict)
      clearFailedLaunches()
      writeBackdropPaintReport({
        paint: last.verdict,
        source: 'probe',
        ...base,
        plateBlurDelta: last.plateBlurDelta,
        controlDelta: last.controlDelta,
        attempts: 0,
      })
      return last.verdict
    }
    if (attempt + 1 < PROBE_TARGET_RETRIES) {
      await delay(PROBE_TARGET_RETRY_MS)
    }
  }
  const failures = priorFailures + 1
  if (failures >= BACKDROP_PROBE_MAX_FAILED_LAUNCHES) {
    return recordExhaustedAsFlat(base, last, failures)
  }
  writeFailedLaunches(failures)
  applyHostBackdropPaint(DEFAULT_HOST_BACKDROP_PAINT)
  writeBackdropPaintReport({
    paint: 'inconclusive',
    source: 'probe',
    ...base,
    plateBlurDelta: last.plateBlurDelta,
    controlDelta: last.controlDelta,
    attempts: failures,
  })
  return DEFAULT_HOST_BACKDROP_PAINT
}

/**
 * Apply a valid cache for this WebView major; otherwise probe once per launch.
 * CSS-trusted hosts (iOS / Mac, native trust table) take the CSS.supports path
 * every launch. Concurrent callers share one in-flight probe.
 */
export async function ensureHostBackdropPaintProbed(): Promise<HostBackdropPaint> {
  const native = readAndroidBackdropPaintTrust()
  if (trustCssBackdropWithoutFixture() || native.css) {
    const paint: HostBackdropPaint = cssSupportsBackdropFilter() ? 'ok' : 'flat'
    saveHostBackdropPaint(paint)
    writeBackdropPaintReport({
      paint,
      source: 'css-trust',
      brand: native.brand,
      model: native.model,
      plateBlurDelta: null,
      controlDelta: null,
      attempts: readFailedLaunches(),
    })
    return paint
  }
  const cached = readCacheRecord()
  if (cached) {
    applyHostBackdropPaint(cached.paint)
    return cached.paint
  }
  if (probeInFlight) return probeInFlight
  probeInFlight = runLaunchProbe(native).finally(() => {
    probeInFlight = null
  })
  return probeInFlight
}

export function resetHostBackdropPaintForTests(): void {
  probeInFlight = null
  for (const key of [
    HOST_BACKDROP_PAINT_KEY,
    HOST_BACKDROP_PAINT_ATTEMPTS_KEY,
    HOST_BACKDROP_PAINT_REPORT_KEY,
  ]) {
    hostStorageRemove(key)
  }
  if (typeof document !== 'undefined') {
    delete document.documentElement.dataset.backdropPaint
    delete document.documentElement.dataset.backdropPaintProbe
  }
}
