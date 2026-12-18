/**
 * Host screenshot → follow-up prompt (WeChat / Alipay / Chrome pattern).
 * Native Android 14+ emits `sepzap-screenshot` after a system screenshot.
 *
 * Light-app surfaces route to Studio (edit this app). Studio itself
 * does not prompt — the composer is already open. Host chrome
 * (settings / library / …) does not prompt — official feedback is
 * settings-only so app bugs are not sent to Sepzok by accident.
 */

import type { AppView } from '../../types'
import { captureDomPixelSize } from './repairImageFit.ts'
import type { UserFeedbackPackCategory } from './userFeedback.ts'
import type { FeedbackDiagnosticSurface } from './feedbackDiagnosticSurface.ts'
import type { FeedbackLocateIntent } from './feedbackLocatePack.ts'
import type { FeedbackJournalIssue } from './journalFeedback.ts'

export const SCREENSHOT_FEEDBACK_EVENT = 'sepzap-screenshot'
export const SCREENSHOT_CHIP_DISMISS_MS = 8000
export const SCREENSHOT_DEBOUNCE_MS = 800

export type UserFeedbackOpenSource =
  | 'settings'
  | 'screenshot'
  | 'capture'
  | 'session'
  | 'journal'

/** Starting values for the feedback form; the user can still edit them before sending. */
export interface UserFeedbackPrefill {
  category: UserFeedbackPackCategory
  message: string
  /** Category chips to offer. Defaults to the general three (遇到问题 / 建议 / 其他). */
  chipCategories?: readonly UserFeedbackPackCategory[]
  /** Short line shown under the chips, e.g. the handling time for reports. */
  notice?: string
}

export interface OpenUserFeedbackOpts {
  source: UserFeedbackOpenSource
  screenshotDataUrl?: string | null
  sessionId?: string
  /** Current light app; locks session attach to this app without a manual picker. */
  appId?: string
  prefill?: UserFeedbackPrefill
  journalIssues?: readonly FeedbackJournalIssue[]
  diagnosticSurface?: FeedbackDiagnosticSurface
  diagnosticIntent?: FeedbackLocateIntent
}

export interface ScreenshotTakenDetail {
  dataUrl: string | null
}

export type ScreenshotChipRoute =
  | { kind: 'none' }
  | { kind: 'studio'; appId: string }
  | { kind: 'studio-attach'; appId: string }

type OpenHandler = (opts: OpenUserFeedbackOpts) => void
type RouteGetter = () => ScreenshotChipRoute
type StudioAttachHandler = (dataUrl: string | null) => void

let openHandler: OpenHandler | null = null
let routeGetter: RouteGetter | null = null
let studioAttachHandler: StudioAttachHandler | null = null
let lastScreenshotAt = 0

export function resolveScreenshotChipRoute(input: {
  view: AppView
  runOrStudioAppId: string | null
  homeAppId: string | null
}): ScreenshotChipRoute {
  const { view, runOrStudioAppId, homeAppId } = input
  if (view === 'studio') {
    return { kind: 'none' }
  }
  if (view === 'run' && runOrStudioAppId) {
    return { kind: 'studio', appId: runOrStudioAppId }
  }
  if ((view === 'home' || view === 'scene') && homeAppId) {
    return { kind: 'studio', appId: homeAppId }
  }
  return { kind: 'none' }
}

export function bindScreenshotChipRoute(getter: RouteGetter): () => void {
  routeGetter = getter
  return () => {
    if (routeGetter === getter) routeGetter = null
  }
}

export function peekScreenshotChipRoute(): ScreenshotChipRoute {
  return routeGetter?.() ?? { kind: 'none' }
}

export function bindStudioScreenshotAttach(
  handler: StudioAttachHandler,
): () => void {
  studioAttachHandler = handler
  return () => {
    if (studioAttachHandler === handler) studioAttachHandler = null
  }
}

/** @returns false when Studio is not mounted to receive the shot. */
export function requestStudioScreenshotAttach(
  dataUrl: string | null,
): boolean {
  if (!studioAttachHandler) return false
  studioAttachHandler(dataUrl)
  return true
}

export function bindUserFeedbackHost(handler: OpenHandler): () => void {
  openHandler = handler
  return () => {
    if (openHandler === handler) openHandler = null
  }
}

export function requestOpenUserFeedback(opts: OpenUserFeedbackOpts): void {
  openHandler?.(opts)
}

/** Auto-capture only when the user asked to shoot the current screen. */
export function shouldCaptureOnOpen(source: UserFeedbackOpenSource): boolean {
  return source === 'capture'
}

/** Installed apps must not clone #root into an SVG data URL (WebView OOM). */
export function shouldUseDomCaptureFallback(): boolean {
  if (typeof window === 'undefined') return false
  return !window.SepzokAndroid && !window.SepzokIos && !window.SepzokMac
}

export function parseScreenshotTakenDetail(raw: unknown): ScreenshotTakenDetail {
  if (!raw || typeof raw !== 'object') return { dataUrl: null }
  const dataUrl = (raw as { dataUrl?: unknown }).dataUrl
  if (typeof dataUrl !== 'string') return { dataUrl: null }
  const trimmed = dataUrl.trim()
  if (!trimmed.startsWith('data:image/')) return { dataUrl: null }
  return { dataUrl: trimmed }
}

export function shouldAcceptScreenshotEvent(now = Date.now()): boolean {
  if (now - lastScreenshotAt < SCREENSHOT_DEBOUNCE_MS) return false
  lastScreenshotAt = now
  return true
}

export function resetScreenshotDebounce(): void {
  lastScreenshotAt = 0
}

function hostBridgeToken(): string {
  return typeof window !== 'undefined'
    ? window.__sepzokHostBridgeToken?.trim() || ''
    : ''
}

/**
 * Native capture of the installed-app WebView.
 * Must call as a member (Android / iOS bridge — do not extract the function).
 */
export function captureVisibleFromNative(): string | null {
  if (typeof window === 'undefined') return null
  const token = hostBridgeToken()
  if (!token) return null
  const android = window.SepzokAndroid
  const ios = window.SepzokIos
  const mac = window.SepzokMac
  let raw: string | null = null
  try {
    if (android && typeof android.captureVisible === 'function') {
      raw = android.captureVisible(token)
    } else if (ios && typeof ios.captureVisible === 'function') {
      raw = ios.captureVisible(token)
    } else if (mac && typeof mac.captureVisible === 'function') {
      raw = mac.captureVisible(token)
    }
  } catch {
    return null
  }
  if (!raw || typeof raw !== 'string') return null
  try {
    const parsed = JSON.parse(raw) as {
      ok?: boolean
      dataUrl?: unknown
      mime?: unknown
      b64?: unknown
    }
    if (!parsed?.ok) return null
    if (typeof parsed.dataUrl === 'string') {
      const url = parsed.dataUrl.trim()
      return url.startsWith('data:image/') ? url : null
    }
    if (typeof parsed.b64 === 'string' && parsed.b64) {
      const mime =
        typeof parsed.mime === 'string' && parsed.mime.startsWith('image/')
          ? parsed.mime
          : 'image/jpeg'
      return `data:${mime};base64,${parsed.b64}`
    }
    return null
  } catch {
    return null
  }
}

/**
 * DOM fallback when native capture is unavailable.
 * Hides feedback chrome so the chip / modal are not in the picture.
 */
export async function captureHostDom(): Promise<string | null> {
  if (typeof document === 'undefined') return null
  const root = document.getElementById('root') || document.body
  if (!root) return null
  const hidden: Array<{ el: HTMLElement; prev: string }> = []
  document.querySelectorAll<HTMLElement>('[data-pocket-feedback-chrome]').forEach((el) => {
    hidden.push({ el, prev: el.style.visibility })
    el.style.visibility = 'hidden'
  })
  try {
    const { width: w, height: h } = captureDomPixelSize(window)
    const clone = root.cloneNode(true) as HTMLElement
    clone.querySelectorAll('[data-pocket-feedback-chrome]').forEach((n) => n.remove())
    const xhtml = new XMLSerializer().serializeToString(clone)
    if (xhtml.length > 200_000) return null
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">` +
      `<foreignObject width="100%" height="100%" requiredExtensions="http://www.w3.org/1999/xhtml">` +
      xhtml +
      `</foreignObject></svg>`
    const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
    return await new Promise((resolve) => {
      const img = new Image()
      img.onload = () => {
        try {
          const c = document.createElement('canvas')
          c.width = w
          c.height = h
          const ctx = c.getContext('2d')
          if (!ctx) {
            resolve(null)
            return
          }
          ctx.fillStyle = '#ffffff'
          ctx.fillRect(0, 0, w, h)
          ctx.drawImage(img, 0, 0, w, h)
          resolve(c.toDataURL('image/jpeg', 0.72))
        } catch {
          resolve(null)
        }
      }
      img.onerror = () => resolve(null)
      img.src = url
    })
  } catch {
    return null
  } finally {
    for (const row of hidden) row.el.style.visibility = row.prev
  }
}

export async function captureCurrentScreen(): Promise<string | null> {
  const native = captureVisibleFromNative()
  if (native) return native
  if (!shouldUseDomCaptureFallback()) return null
  return captureHostDom()
}

