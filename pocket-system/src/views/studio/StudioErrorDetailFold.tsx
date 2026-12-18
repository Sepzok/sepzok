import { useState, type MouseEvent } from 'react'
import { Button } from '../../components/Button'
import { writeClipboardText } from '../../lib/clipboardHost.ts'
import { useT } from '../../lib/i18n/react'
import { formatStudioErrorCopy } from '../../lib/studio/studioFailHint.ts'

export function StudioErrorDetailFold({
  soft,
  detail,
  leadKey = 'studio.createIm.errorDetail',
  onSendOfficial,
}: {
  soft: string
  detail: string
  leadKey?: 'studio.createIm.errorDetail' | 'studio.createIm.planUpdateDetail'
  onSendOfficial?: () => void
}) {
  const tr = useT()
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)

  const onCopy = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation()
    void writeClipboardText(formatStudioErrorCopy(soft, detail)).then(
      () => {
        setCopied(true)
        window.setTimeout(() => setCopied(false), 1600)
      },
      () => {
        setCopied(false)
        setCopyFailed(true)
        window.setTimeout(() => setCopyFailed(false), 1600)
      },
    )
  }

  return (
    <div className="studio-im-error-fold">
      <div className="studio-im-process-head">
        <button
          type="button"
          className="studio-im-process-summary"
          aria-expanded={open}
          onClick={() => setOpen((cur) => !cur)}
        >
          <span className="studio-im-process-lead">{tr(leadKey)}</span>
        </button>
        <div className="studio-im-error-actions">
          <Button variant="ghost" size="sm" type="button" onClick={onCopy}>
            {copied
              ? tr('chrome.inviteHandoff.copied')
              : copyFailed
                ? tr('chat.bubble.copyFailed')
                : tr('chrome.common.copy')}
          </Button>
          {onSendOfficial ? (
            <Button
              variant="ghost"
              size="sm"
              type="button"
              onClick={(event) => {
                event.stopPropagation()
                onSendOfficial()
              }}
            >
              {tr('studio.createIm.sendOfficial')}
            </Button>
          ) : null}
        </div>
      </div>
      {open ? <pre className="studio-im-error-detail">{detail}</pre> : null}
    </div>
  )
}
