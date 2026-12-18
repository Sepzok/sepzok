import { useEffect, useRef, useState } from 'react'
import {
  bindHostDialog,
  type HostDialogChoice,
  type HostDialogRequest,
} from '../lib/hostDialog.ts'
import { useT } from '../lib/i18n/react'
import { Button } from './Button'
import { Modal } from './Modal'

type Pending = HostDialogRequest & { resolve: (choice: HostDialogChoice) => void }

export function HostDialogHost() {
  const t = useT()
  const [pending, setPending] = useState<Pending | null>(null)
  const pendingRef = useRef<Pending | null>(null)

  useEffect(() => {
    bindHostDialog((next) => {
      pendingRef.current = next
      setPending(next)
    })
    return () => {
      bindHostDialog(null)
      const open = pendingRef.current
      pendingRef.current = null
      open?.resolve('cancel')
    }
  }, [])

  if (!pending) return null
  const current = pending
  const finish = (choice: HostDialogChoice) => {
    pendingRef.current = null
    setPending(null)
    current.resolve(choice)
  }
  return (
    <Modal
      className="decision-surface host-dialog-modal"
      title={current.title}
      confirmLabel={current.confirmLabel}
      cancelLabel={current.cancelLabel ?? t('chrome.common.cancel')}
      showCancel={!current.alert}
      danger={current.danger}
      actions={
        current.secondaryLabel ? (
          <Button variant="danger" onClick={() => finish('secondary')}>
            {current.secondaryLabel}
          </Button>
        ) : null
      }
      onConfirm={() => finish('confirm')}
      onCancel={() => finish('cancel')}
    >
      <p>{current.body}</p>
    </Modal>
  )
}
