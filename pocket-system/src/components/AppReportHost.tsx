import { useEffect, useState } from 'react'
import { AppReportModal } from './AppReportModal'
import { HostToast } from './HostToast'
import {
  bindAppReportHost,
  type AppReportDraft,
  type AppReportSurface,
} from '../lib/diagnostics/appReport.ts'
import type { PocketApp } from '../types.ts'

type OpenState = {
  app: PocketApp
  surface: AppReportSurface
  draft?: AppReportDraft
}

export function AppReportHost({
  onGoLogin,
  onDone,
}: {
  onGoLogin: () => void
  onDone?: (message: string) => void
}) {
  const [open, setOpen] = useState<OpenState | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  useEffect(
    () =>
      bindAppReportHost((opts) => {
        setOpen(opts)
      }),
    [],
  )

  return (
    <>
      {open ? (
        <AppReportModal
          app={open.app}
          surface={open.surface}
          draft={open.draft}
          onClose={() => setOpen(null)}
          onDone={(message) => {
            setToast(message)
            onDone?.(message)
          }}
          onGoLogin={() => {
            setOpen(null)
            onGoLogin()
          }}
        />
      ) : null}
      {toast ? (
        <HostToast
          message={toast}
          tone="ok"
          onDismiss={() => setToast(null)}
        />
      ) : null}
    </>
  )
}
