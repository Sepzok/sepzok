import jsQR from 'jsqr'
import { readClipboardText } from '../clipboardHost.ts'
import { t } from '../i18n/runtime.ts'
import { SCAN_MAX_EDGE } from './hostCameraGeometry.ts'
import {
  canLiveHostCamera,
  grabVideoFrame,
  hostCameraLockReason,
  openHostCameraStream,
  openHostViewfinder,
  releaseHostCamera,
  stopMediaStream,
  tryAcquireHostCamera,
} from './hostCameraSession.ts'

export type HostQrScanResult = {
  rawValue?: string
  cancelled?: boolean
}

/** Trim pasted connection text; empty → null (do not finish scan). */
export function normalizePasteScanText(raw: unknown): string | null {
  const text = String(raw ?? '').trim()
  return text || null
}

export type QrImageData = {
  data: Uint8ClampedArray
  width: number
  height: number
}

type BarcodeDetectorLike = {
  detect: (source: CanvasImageSource) => Promise<Array<{ rawValue?: string }>>
}

type BarcodeDetectorCtor = new (opts: { formats: string[] }) => BarcodeDetectorLike

function barcodeDetectorCtor(): BarcodeDetectorCtor | null {
  const ctor = (globalThis as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector
  return typeof ctor === 'function' ? ctor : null
}

export function canLiveScanQr(): boolean {
  return canLiveHostCamera()
}

/** Live preview when the WebView has getUserMedia; otherwise host camera/album decode. */
export function canHostScanQr(): boolean {
  return canLiveScanQr() || typeof document !== 'undefined'
}

export function decodeQrImageData(imageData: QrImageData): string | null {
  if (!imageData?.data || imageData.width < 1 || imageData.height < 1) return null
  const code = jsQR(imageData.data, imageData.width, imageData.height, {
    inversionAttempts: 'attemptBoth',
  })
  const value = code?.data?.trim()
  return value || null
}

let scanLock: Promise<HostQrScanResult> | null = null

export async function hostScanQr(): Promise<HostQrScanResult> {
  if (scanLock) return scanLock
  if (hostCameraLockReason() && hostCameraLockReason() !== 'scan') {
    throw new Error(t('chrome.media.scan.busy'))
  }
  scanLock = runHostScanQr().finally(() => {
    scanLock = null
  })
  return scanLock
}

const SCAN_PICK_INPUT_ID = 'pocket-host-scan-pick'

function hostScanPickInput(): HTMLInputElement {
  let el = document.getElementById(SCAN_PICK_INPUT_ID) as HTMLInputElement | null
  if (!el) {
    el = document.createElement('input')
    el.id = SCAN_PICK_INPUT_ID
    el.type = 'file'
    el.tabIndex = -1
    el.setAttribute('aria-hidden', 'true')
    el.style.cssText =
      'position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);border:0;opacity:0'
    document.body.appendChild(el)
  }
  return el
}

export async function decodeQrDataUrl(dataUrl: string): Promise<string | null> {
  if (typeof document === 'undefined' || !dataUrl) return null
  const img = new Image()
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve()
    img.onerror = () => reject(new Error('image'))
    img.src = dataUrl
  })
  const vw = img.naturalWidth || img.width
  const vh = img.naturalHeight || img.height
  if (!vw || !vh) return null
  const scale = Math.min(1, SCAN_MAX_EDGE / Math.max(vw, vh))
  const width = Math.max(1, Math.round(vw * scale))
  const height = Math.max(1, Math.round(vh * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.drawImage(img, 0, 0, width, height)
  return decodeQrImageData(ctx.getImageData(0, 0, width, height))
}

function overlayButtonCss(): string {
  return (
    'appearance:none;border:1px solid var(--color-border);' +
    'background:var(--color-bg-elevated);color:var(--color-text);min-height:44px;' +
    'min-width:72px;padding:8px 14px;border-radius:12px;font:inherit;'
  )
}

type ScanAlternateHost = {
  setHint: (text: string) => void
  isSettled: () => boolean
  finish: (result: HostQrScanResult) => void
  fail: (err: Error) => void
  /** Live scan: pause frame decode while the paste panel is open. */
  onPasteModeChange?: (open: boolean) => void
}

/**
 * Album + paste controls for host QR scan (live viewfinder and pick sheet).
 * Cancelled album / empty paste keep the scan open.
 */
export function mountScanAlternateActions(
  parent: HTMLElement,
  host: ScanAlternateHost,
  opts: { edgeInset?: boolean } = {},
): { root: HTMLElement } {
  const root = document.createElement('div')
  root.dataset.zaogetScanAlternates = '1'
  const edge = opts.edgeInset === false ? '0' : '0 16px 12px'
  root.style.cssText =
    `display:flex;flex-direction:column;gap:10px;margin:${edge};`

  const row = document.createElement('div')
  row.style.cssText =
    'display:flex;flex-wrap:wrap;gap:10px;align-items:stretch;'

  const albumBtn = document.createElement('button')
  albumBtn.type = 'button'
  albumBtn.textContent = t('chrome.media.scan.pickAlbum')
  albumBtn.style.cssText = overlayButtonCss() + 'flex:1;'

  const pasteBtn = document.createElement('button')
  pasteBtn.type = 'button'
  pasteBtn.textContent = t('chrome.media.scan.pasteText')
  pasteBtn.style.cssText = overlayButtonCss() + 'flex:1;'

  row.append(albumBtn, pasteBtn)

  const pastePanel = document.createElement('div')
  pastePanel.hidden = true
  pastePanel.style.cssText = 'display:flex;flex-direction:column;gap:10px;'

  const pasteField = document.createElement('textarea')
  pasteField.rows = 4
  pasteField.setAttribute('aria-label', t('chrome.media.scan.pasteHint'))
  pasteField.placeholder = t('chrome.media.scan.pasteHint')
  pasteField.style.cssText =
    'width:100%;box-sizing:border-box;min-height:96px;padding:12px 14px;' +
    'border-radius:12px;border:1px solid var(--color-border);' +
    'background:var(--color-bg-elevated);color:var(--color-text);font:inherit;' +
    'resize:vertical;'

  const pasteActions = document.createElement('div')
  pasteActions.style.cssText =
    'display:flex;flex-wrap:wrap;gap:10px;align-items:stretch;'

  const useBtn = document.createElement('button')
  useBtn.type = 'button'
  useBtn.textContent = t('chrome.media.scan.pasteUse')
  useBtn.style.cssText = overlayButtonCss() + 'flex:1;'

  const backBtn = document.createElement('button')
  backBtn.type = 'button'
  backBtn.textContent = t('chrome.media.scan.pasteBack')
  backBtn.style.cssText = overlayButtonCss() + 'flex:1;'

  pasteActions.append(useBtn, backBtn)
  pastePanel.append(pasteField, pasteActions)
  root.append(row, pastePanel)
  parent.appendChild(root)

  const showPaste = () => {
    row.hidden = true
    pastePanel.hidden = false
    host.setHint(t('chrome.media.scan.pasteHint'))
    host.onPasteModeChange?.(true)
    pasteField.focus()
    void (async () => {
      try {
        const clip = await readClipboardText()
        const prefill = normalizePasteScanText(clip.text)
        if (prefill && !pasteField.value.trim()) {
          pasteField.value = prefill
        }
      } catch {
        /* user can still type / long-press paste */
      }
    })()
  }

  const hidePaste = () => {
    pastePanel.hidden = true
    row.hidden = false
    host.setHint(t('chrome.media.scan.hint'))
    host.onPasteModeChange?.(false)
  }

  albumBtn.addEventListener('click', () => {
    void (async () => {
      if (host.isSettled()) return
      host.setHint(t('chrome.media.scan.hint'))
      try {
        const { pickImageFiles } = await import('../pickImageFiles.ts')
        const images = await pickImageFiles({
          mode: 'album',
          inputEl: hostScanPickInput(),
          maxCount: 1,
          purpose: 'display',
          requestPermission: false,
        })
        if (host.isSettled()) return
        if (!images[0]?.dataUrl) {
          // Cancelled picker — keep scan open.
          return
        }
        const value = await decodeQrDataUrl(images[0].dataUrl)
        if (host.isSettled()) return
        if (value) {
          host.finish({ rawValue: value })
          return
        }
        host.setHint(t('chrome.media.scan.noCode'))
      } catch (err) {
        if (host.isSettled()) return
        host.fail(err instanceof Error ? err : new Error(String(err)))
      }
    })()
  })

  pasteBtn.addEventListener('click', () => {
    if (host.isSettled()) return
    showPaste()
  })

  backBtn.addEventListener('click', () => {
    if (host.isSettled()) return
    hidePaste()
  })

  useBtn.addEventListener('click', () => {
    if (host.isSettled()) return
    const value = normalizePasteScanText(pasteField.value)
    if (!value) {
      host.setHint(t('chrome.media.scan.pasteEmpty'))
      return
    }
    host.finish({ rawValue: value })
  })

  return { root }
}

async function runPickHostScanQr(): Promise<HostQrScanResult> {
  if (typeof document === 'undefined') {
    throw new Error(t('chrome.media.scan.unavailable'))
  }
  return new Promise<HostQrScanResult>((resolve, reject) => {
    let settled = false
    const overlay = document.createElement('div')
    overlay.setAttribute('role', 'dialog')
    overlay.setAttribute('aria-modal', 'true')
    overlay.style.cssText =
      'position:fixed;inset:0;z-index:80;display:flex;flex-direction:column;' +
      'background:var(--color-bg);color:var(--color-text);font-family:system-ui,sans-serif;'
    const head = document.createElement('div')
    head.style.cssText =
      'display:grid;grid-template-columns:1fr auto;align-items:flex-start;' +
      'gap:12px;padding:calc(14px + var(--safe-top,0px)) 16px 12px;'
    const title = document.createElement('p')
    title.style.cssText = 'margin:0;font-size:17px;font-weight:650;line-height:1.3;'
    title.textContent = t('chrome.media.scan.title')
    const closeBtn = document.createElement('button')
    closeBtn.type = 'button'
    closeBtn.textContent = t('chrome.media.scan.close')
    closeBtn.style.cssText = overlayButtonCss() + 'align-self:flex-start;'
    head.append(title, closeBtn)
    const hint = document.createElement('p')
    hint.style.cssText =
      'margin:0 16px 16px;font-size:14px;color:var(--color-text-muted);'
    hint.textContent = t('chrome.media.scan.hint')
    const actions = document.createElement('div')
    actions.style.cssText =
      'display:flex;flex-direction:column;gap:10px;margin:0 16px;' +
      'padding-bottom:calc(16px + env(safe-area-inset-bottom,0px));'
    const cameraBtn = document.createElement('button')
    cameraBtn.type = 'button'
    cameraBtn.textContent = t('chrome.media.scan.pickCamera')
    cameraBtn.style.cssText = overlayButtonCss()
    actions.append(cameraBtn)
    overlay.append(head, hint, actions)
    document.body.appendChild(overlay)

    const finish = (result: HostQrScanResult) => {
      if (settled) return
      settled = true
      overlay.remove()
      resolve(result)
    }
    const fail = (err: Error) => {
      if (settled) return
      settled = true
      overlay.remove()
      reject(err)
    }

    mountScanAlternateActions(
      actions,
      {
        setHint: (text) => {
          hint.textContent = text
        },
        isSettled: () => settled,
        finish,
        fail,
      },
      { edgeInset: false },
    )

    closeBtn.addEventListener('click', () => finish({ cancelled: true }))

    cameraBtn.addEventListener('click', () => {
      void (async () => {
        hint.textContent = t('chrome.media.scan.hint')
        try {
          const { pickImageFiles } = await import('../pickImageFiles.ts')
          const images = await pickImageFiles({
            mode: 'camera',
            inputEl: hostScanPickInput(),
            maxCount: 1,
            purpose: 'display',
            requestPermission: true,
          })
          if (settled) return
          if (!images[0]?.dataUrl) {
            // Cancelled camera capture — keep sheet open.
            return
          }
          const value = await decodeQrDataUrl(images[0].dataUrl)
          if (settled) return
          if (value) {
            finish({ rawValue: value })
            return
          }
          hint.textContent = t('chrome.media.scan.noCode')
        } catch (err) {
          fail(err instanceof Error ? err : new Error(String(err)))
        }
      })()
    })
  })
}

async function runHostScanQr(): Promise<HostQrScanResult> {
  if (canLiveScanQr()) {
    try {
      return await runLiveHostScanQr()
    } catch {
      /* camera denied or play failed — offer pick */
    }
  }
  if (typeof document === 'undefined') {
    throw new Error(t('chrome.media.scan.unavailable'))
  }
  return runPickHostScanQr()
}

async function runLiveHostScanQr(): Promise<HostQrScanResult> {
  if (!tryAcquireHostCamera('scan')) {
    throw new Error(t('chrome.media.scan.busy'))
  }
  let stream: MediaStream | null = null
  try {
    stream = await openHostCameraStream('environment')
  } catch (err) {
    releaseHostCamera('scan')
    throw err
  }

  const Detector = barcodeDetectorCtor()
  const run = new Promise<HostQrScanResult>((resolve, reject) => {
    let settled = false
    let raf = 0
    const canvas = document.createElement('canvas')
    const detector = Detector ? new Detector({ formats: ['qr_code'] }) : null
    const view = openHostViewfinder({
      title: t('chrome.media.scan.title'),
      hint: t('chrome.media.scan.hint'),
      stream,
      onClose: () => finish({ cancelled: true }),
    })
    const frame = document.createElement('div')
    frame.setAttribute('aria-hidden', 'true')
    frame.style.cssText =
      'position:absolute;inset:18%;border:2px solid color-mix(in srgb, var(--color-accent) 85%, white);' +
      'border-radius:16px;box-shadow:0 0 0 1px color-mix(in srgb, var(--color-accent) 40%, transparent);'
    view.videoWrap.append(frame)

    const finish = (result: HostQrScanResult) => {
      if (settled) return
      settled = true
      if (raf) cancelAnimationFrame(raf)
      stopMediaStream(stream)
      view.video.srcObject = null
      view.close()
      releaseHostCamera('scan')
      resolve(result)
    }

    const fail = (err: Error) => {
      if (settled) return
      settled = true
      if (raf) cancelAnimationFrame(raf)
      stopMediaStream(stream)
      view.video.srcObject = null
      view.close()
      releaseHostCamera('scan')
      reject(err)
    }

    // Album / paste sit above the hint; cancel keeps the live viewfinder open.
    let pauseDecode = false
    const slot = document.createElement('div')
    view.overlay.insertBefore(slot, view.hint)
    mountScanAlternateActions(slot, {
      setHint: (text) => {
        view.hint.textContent = text
      },
      isSettled: () => settled,
      finish,
      fail,
      onPasteModeChange: (open) => {
        pauseDecode = open
      },
    })

    const loop = () => {
      if (settled) return
      if (pauseDecode) {
        raf = requestAnimationFrame(loop)
        return
      }
      if (view.video.readyState < 2) {
        raf = requestAnimationFrame(loop)
        return
      }
      void (async () => {
        if (detector) {
          try {
            const codes = await detector.detect(view.video)
            const value = codes[0]?.rawValue?.trim()
            if (value) {
              finish({ rawValue: value })
              return
            }
            if (!settled) raf = requestAnimationFrame(loop)
            return
          } catch {
            /* native detector failed this frame; try jsQR */
          }
        }
        try {
          const frameData = grabVideoFrame(view.video, canvas, SCAN_MAX_EDGE)
          const value = frameData ? decodeQrImageData(frameData) : null
          if (value) {
            finish({ rawValue: value })
            return
          }
        } catch {
          /* keep aiming */
        }
        if (!settled) raf = requestAnimationFrame(loop)
      })()
    }

    void view.video.play().then(
      () => {
        raf = requestAnimationFrame(loop)
      },
      () => {
        fail(new Error(t('chrome.media.scan.cameraDenied')))
      },
    )
  })
  return run
}
