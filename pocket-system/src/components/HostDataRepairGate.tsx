import { useEffect, useRef, useSyncExternalStore } from 'react'
import { useT } from '../lib/i18n/react'
import {
  ensureHostDataRepairQueue,
  getHostDataRepairUiState,
  retryHostDataRepair,
  setHostDataRepairOnRepaired,
  subscribeHostDataRepairUi,
} from '../lib/hostDataRepairs/controller.ts'
import { Button } from './Button'
import { HostModalBackdrop } from './HostModalBackdrop'
import '../styles/host-data-repair.css'

type Props = {
  enabled?: boolean
  onRepaired?: () => void | Promise<void>
}

export function HostDataRepairGate({ enabled = true, onRepaired }: Props) {
  const t = useT()
  const onRepairedRef = useRef(onRepaired)
  onRepairedRef.current = onRepaired
  const active = useSyncExternalStore(
    subscribeHostDataRepairUi,
    getHostDataRepairUiState,
    getHostDataRepairUiState,
  )

  useEffect(() => {
    if (!enabled) return
    setHostDataRepairOnRepaired(() => onRepairedRef.current?.())
    void ensureHostDataRepairQueue()
  }, [enabled])

  if (!enabled || !active) return null

  const { progress, error } = active
  const ratio =
    progress.total > 0
      ? Math.min(1, Math.max(0, progress.current / progress.total))
      : 0
  const percent = Math.round(ratio * 100)

  return (
    <HostModalBackdrop onDismiss={() => {}} label="host-data-repair">
      <div
        className="modal decision-surface host-data-repair-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t('chrome.hostDataRepair.title')}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="modal-header">
          <h2>{t('chrome.hostDataRepair.title')}</h2>
        </header>
        <div className="modal-body host-data-repair-body">
          {error ? (
            <p className="host-data-repair-status">
              {t('chrome.hostDataRepair.failed')}
            </p>
          ) : (
            <>
              <p className="host-data-repair-status">
                {t('chrome.hostDataRepair.body')}
              </p>
              {progress.appName ? (
                <p className="host-data-repair-app">{progress.appName}</p>
              ) : null}
              {progress.total > 0 ? (
                <p className="host-data-repair-count">
                  {t('chrome.hostDataRepair.progress', {
                    current: String(progress.current),
                    total: String(progress.total),
                  })}
                </p>
              ) : null}
              <div
                className="host-data-repair-track"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
              >
                <div
                  className="host-data-repair-fill"
                  style={{ width: `${percent}%` }}
                />
              </div>
            </>
          )}
        </div>
        {error ? (
          <div className="modal-actions">
            <div className="modal-actions-end">
              <Button
                variant="primary"
                onClick={() => {
                  void retryHostDataRepair()
                }}
              >
                {t('chrome.hostDataRepair.retry')}
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </HostModalBackdrop>
  )
}
