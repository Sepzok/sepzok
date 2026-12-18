import type { ComponentType, ReactNode } from 'react'
import { DrawShell, type DrawHost } from 'sepzok-draw/shell'
import 'sepzok-draw/styles'
import './draw.css'

export type DrawScreenChrome = {
  BackButton: ComponentType<{ onClick: () => void }>
  GrantButton: ComponentType<{ onClick: () => void; children: ReactNode }>
  Toast: ComponentType<{
    message: string
    tone?: 'error'
    onDismiss: () => void
  }>
}

export type DrawScreenProps = DrawScreenChrome & {
  host: DrawHost
  granted: boolean
  onBack: () => void
  onGrant: () => void
  pageTitle: string
  grantBody: string
  grantLabel: string
  toast: string
  toastError: string
  onDismissToast: () => void
  onDismissToastError: () => void
}

export function DrawScreen({
  host,
  granted,
  onBack,
  onGrant,
  pageTitle,
  grantBody,
  grantLabel,
  toast,
  toastError,
  onDismissToast,
  onDismissToastError,
  BackButton,
  GrantButton,
  Toast,
}: DrawScreenProps) {
  if (!granted) {
    return (
      <div className="page draw-grant">
        <header className="host-page-head host-page-head-back">
          <BackButton onClick={onBack} />
          <h1 className="host-page-title">{pageTitle}</h1>
        </header>
        <div className="draw-grant-body">
          <p>{grantBody}</p>
          <GrantButton onClick={onGrant}>{grantLabel}</GrantButton>
        </div>
      </div>
    )
  }
  return (
    <div className="draw-host">
      <Toast message={toast} onDismiss={onDismissToast} />
      <Toast message={toastError} tone="error" onDismiss={onDismissToastError} />
      <DrawShell host={host} />
    </div>
  )
}
