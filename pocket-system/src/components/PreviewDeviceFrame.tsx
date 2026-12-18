import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import {
  PREVIEW_KEYBOARD,
  PREVIEW_SAFE_BOTTOM,
  PREVIEW_SAFE_TOP,
} from '../lib/previewDevice.ts'

interface Props {
  width: number
  height: number
  bezel: boolean
  /**
   * The phone chrome is drawn around this frame by the host. Pages inside still get the
   * device status-bar and home-indicator insets, as on a real phone.
   * Installed create preview does NOT use this component (`nativeIsolatePreview`);
   * matching insets live in StudioLivePreviewFrame.safeInsetsScript — see
   * previewWebNativeParity.ts (safe-insets).
   */
  framed?: boolean
  children: ReactNode
}

export function shouldShowDecorativePreviewKeyboard(): boolean {
  if (typeof document === 'undefined') return true
  const html = document.documentElement
  if (html.classList.contains('android-shell') || html.classList.contains('ios-shell')) {
    return false
  }
  if (
    typeof window !== 'undefined' &&
    window.matchMedia('(hover: none) and (pointer: coarse)').matches
  ) {
    return false
  }
  return true
}

export function PreviewDeviceChrome({ island }: { island: boolean }) {
  return (
    <>
      <div className="preview-device-chassis" aria-hidden="true" />
      <div className="preview-device-btns" aria-hidden="true">
        <span className="preview-device-btn is-silent" />
        <span className="preview-device-btn is-vol-up" />
        <span className="preview-device-btn is-vol-down" />
        <span className="preview-device-btn is-power" />
      </div>
      {island ? (
        <>
          <div className="preview-device-island" aria-hidden="true">
            <span className="preview-device-island-lens" />
          </div>
          <div className="preview-device-home" aria-hidden="true" />
        </>
      ) : null}
    </>
  )
}

export function PreviewDeviceFrame({
  width,
  height,
  bezel,
  framed = false,
  children,
}: Props) {
  const [keyboardOpen, setKeyboardOpen] = useState(false)
  const decorativeKeyboard = shouldShowDecorativePreviewKeyboard()
  const showKeyboardChrome = keyboardOpen && decorativeKeyboard

  useEffect(() => {
    const onMsg = (event: MessageEvent) => {
      const data = event.data as { source?: string; type?: string; open?: boolean }
      if (data?.source !== 'sepzok-preview' || data.type !== 'focus-input') return
      if (data.open === true) {
        if (shouldShowDecorativePreviewKeyboard()) setKeyboardOpen(true)
      } else {
        setKeyboardOpen(false)
      }
    }
    window.addEventListener('message', onMsg)
    return () => window.removeEventListener('message', onMsg)
  }, [])

  useEffect(() => {
    const root = document.documentElement
    let wasHostKeyboardOpen = root.classList.contains('keyboard-open')
    const obs = new MutationObserver(() => {
      const hostKeyboardOpen = root.classList.contains('keyboard-open')
      if (wasHostKeyboardOpen && !hostKeyboardOpen) {
        setKeyboardOpen(false)
      }
      wasHostKeyboardOpen = hostKeyboardOpen
    })
    obs.observe(root, { attributes: true, attributeFilter: ['class'] })
    return () => obs.disconnect()
  }, [])

  const keyboard = showKeyboardChrome ? PREVIEW_KEYBOARD : 0
  const phone = bezel || framed

  return (
    <div
      className={`preview-device${bezel ? ' is-bezel' : ' is-plain'}`}
      {...(phone
        ? {
            'data-preview-device': '',
            'data-preview-pointer': 'coarse',
          }
        : {})}
      style={
        {
          width,
          height,
          ...(phone
            ? {
                '--preview-safe-t': `${PREVIEW_SAFE_TOP}px`,
                '--preview-safe-b': `${PREVIEW_SAFE_BOTTOM}px`,
                '--preview-keyboard-inset': `${keyboard}px`,
              }
            : {}),
        } as CSSProperties
      }
    >
      {bezel ? <PreviewDeviceChrome island /> : null}
      <div className="preview-device-stage">{children}</div>
      {showKeyboardChrome ? (
        <div className="preview-device-keyboard" aria-hidden="true" />
      ) : null}
    </div>
  )
}