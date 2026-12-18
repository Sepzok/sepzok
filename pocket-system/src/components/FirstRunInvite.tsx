import { observeOverlayLayout, overlayViewport } from '../lib/ui/observeHostLayout.ts'
import { useEffect, useState } from 'react'
import { useT } from '../lib/i18n/react'
import type { FirstRunInvitation } from '../lib/firstRun/invitation.ts'
import '../styles/first-run-invite.css'

const PLUS_CREATE_SELECTOR = '[data-guide-target="quick-create"]'

const CHIP_LABEL: Record<string, string> = {
  self: 'chrome.firstRun.chip.self',
  play: 'chrome.firstRun.chip.play',
  say: 'chrome.firstRun.chip.say',
  voice: 'chrome.firstRun.speechIo.voice',
  text: 'chrome.firstRun.speechIo.text',
  download: 'chrome.firstRun.ondevice.download',
  later: 'chrome.firstRun.ondevice.later',
}

export function FirstRunInvite({
  invitation,
  onChip,
  onDismiss,
}: {
  invitation: FirstRunInvitation
  onChip: (id: string) => void
  onDismiss: () => void
}) {
  const t = useT()
  const [anchor, setAnchor] = useState<{ left: number; bottom: number; maxHeight: number } | null>(
    null,
  )
  const text = t(invitation.textKey)

  useEffect(() => {
    const read = () => {
      const create = document.querySelector<HTMLElement>(PLUS_CREATE_SELECTOR)
      const viewport = overlayViewport()
      const r = create?.getBoundingClientRect()
      const half = Math.min(160, viewport.width / 2 - 16)
      const center = r ? r.left + r.width / 2 : viewport.width / 2
      const bottom = viewport.top + viewport.height
      const preferred = r ? r.top - 12 : bottom - 88
      const edge = Math.min(bottom - 8, Math.max(viewport.top + 200, preferred))
      setAnchor({
        left: Math.max(half + 8, Math.min(center, viewport.width - half - 8)),
        bottom: window.innerHeight - edge,
        maxHeight: edge - viewport.top - 8,
      })
    }
    read()
    return observeOverlayLayout(read)
  }, [])

  if (!anchor) return null

  return (
    <div
      className="first-run-invite"
      style={anchor}
      role="dialog"
      aria-label={text}
    >
      <p className="first-run-invite-text">{text}</p>
      <div className="host-action-bar first-run-invite-chips">
        {invitation.chipIds.map((id) => (
          <button
            key={id}
            type="button"
            className="first-run-invite-chip"
            onClick={() => onChip(id)}
          >
            {t(CHIP_LABEL[id] ?? id)}
          </button>
        ))}
      </div>
      <button
        type="button"
        className="host-action-dismiss first-run-invite-dismiss"
        onClick={onDismiss}
      >
        {t('chrome.firstRun.skip')}
      </button>
    </div>
  )
}
