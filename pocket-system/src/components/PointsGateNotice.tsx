import { aiGuidance } from '../lib/firstRun/aiGuidance.ts'
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { createPortal } from 'react-dom'
import { Button } from './Button'
import { QuotaTopUpSheet } from './QuotaTopUpSheet'
import { useT } from '../lib/i18n/react'
import { formatPointCount } from '../lib/formatPointCount.ts'
import { refreshPointsGate } from '../lib/cloud/pointsGate.ts'
import type { PointsGateSnapshot } from '../lib/cloud/pointsGate.ts'
import {
  dismissPointsGateNotice,
  isPointsGateNoticeDismissed,
  readPointsGateNoticeDismissSnapshot,
  subscribePointsGateNoticeDismiss,
} from '../lib/cloud/pointsGateNoticeDismiss.ts'
import {
  allocPointsGateNoticeLayerId,
  clearPointsGateNoticeLayer,
  getPointsGateNoticePortalRoot,
  isPointsGateNoticeLayerActive,
  readPointsGateNoticeLayerSnapshot,
  setPointsGateNoticeLayerVisible,
  subscribePointsGateNoticeLayer,
} from '../lib/cloud/pointsGateNoticeLayer.ts'
import { readLastOfficialCreateSpend } from '../lib/studio/createQuotaRisk.ts'
import '../styles/points-gate-notice.css'

type Props = {
  snapshot?: PointsGateSnapshot
  /** HTTP 402 / quota soft error copy — same fixed card, local dismiss only. */
  message?: string
  appId: string | null
  onGoSettings?: (section: string) => void
  className?: string
}

function primaryActionLabel(
  action: PointsGateSnapshot['action'],
  t: (key: string) => string,
): string {
  if (action === 'getPoints') return t('studio.points.open')
  if (action === 'login') return t('studio.points.login')
  if (action === 'downloadLocalModel') return t('pointsGate.action.downloadLocalModel')
  return ''
}

function gateBody(
  snapshot: PointsGateSnapshot,
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  if (snapshot.state === 'loggedOut') {
    return t('pointsGate.loggedOut.body')
  }
  if (snapshot.state === 'exhausted') {
    if (snapshot.lastSpend != null) {
      return t('pointsGate.exhausted.bodyWithLast', {
        last: formatPointCount(snapshot.lastSpend),
      })
    }
    return t('pointsGate.exhausted.body')
  }
  if (snapshot.state === 'low' && snapshot.remaining != null) {
    const remaining = formatPointCount(snapshot.remaining)
    if (snapshot.lastSpend != null) {
      return t('pointsGate.low.bodyWithLast', {
        remaining,
        last: formatPointCount(snapshot.lastSpend),
      })
    }
    return t('pointsGate.low.body', { remaining })
  }
  return ''
}

export function PointsGateNotice({
  snapshot,
  message,
  appId,
  onGoSettings,
}: Props) {
  const t = useT()
  const layerIdRef = useRef<number | null>(null)
  if (layerIdRef.current == null) {
    layerIdRef.current = allocPointsGateNoticeLayerId()
  }
  const layerId = layerIdRef.current

  const [topUpOpen, setTopUpOpen] = useState(false)
  const [messageDismissed, setMessageDismissed] = useState(false)

  const isErrorMessage = message != null && message.length > 0
  const gateSnapshot = snapshot ?? null

  useEffect(() => {
    setMessageDismissed(false)
  }, [message])

  useSyncExternalStore(
    subscribePointsGateNoticeDismiss,
    readPointsGateNoticeDismissSnapshot,
    readPointsGateNoticeDismissSnapshot,
  )

  useSyncExternalStore(
    subscribePointsGateNoticeLayer,
    readPointsGateNoticeLayerSnapshot,
    readPointsGateNoticeLayerSnapshot,
  )

  const gateDismissed =
    gateSnapshot != null && isPointsGateNoticeDismissed(gateSnapshot)

  const gateHidden =
    gateSnapshot == null ||
    gateSnapshot.state === 'ok' ||
    gateSnapshot.state === 'unknown' ||
    gateDismissed

  const wantsLayer = isErrorMessage
    ? !messageDismissed
    : !gateHidden

  const dedupeKey = isErrorMessage
    ? `error:${message}`
    : gateSnapshot
      ? `gate:${gateSnapshot.state}:${gateSnapshot.action}`
      : 'none'

  useEffect(() => {
    setPointsGateNoticeLayerVisible(layerId, dedupeKey, wantsLayer)
    return () => clearPointsGateNoticeLayer(layerId)
  }, [layerId, dedupeKey, wantsLayer])

  const isActive = isPointsGateNoticeLayerActive(layerId)

  if (!isErrorMessage && gateHidden && !topUpOpen) return null

  const guide = !isErrorMessage && gateSnapshot?.state === 'loggedOut' ? aiGuidance() : null
  const body = guide && guide.page !== 'online-account'
    ? t(guide.body)
    : isErrorMessage ? message : gateSnapshot ? gateBody(gateSnapshot, t) : ''
  if (!body && !topUpOpen) return null

  const action: PointsGateSnapshot['action'] = isErrorMessage
    ? 'getPoints'
    : gateSnapshot?.action ?? 'none'

  const stateAttr = isErrorMessage
    ? 'quota_error'
    : gateSnapshot?.state ?? 'unknown'

  const lastSpend =
    gateSnapshot?.lastSpend ??
    (isErrorMessage ? readLastOfficialCreateSpend() : null)

  const primaryLabel = guide ? t(guide.action) : primaryActionLabel(action, t)
  const showPrimary = action !== 'none' && primaryLabel.length > 0

  const onPrimary = () => {
    if (guide) {
      onGoSettings?.(guide.page)
      return
    }
    if (action === 'getPoints') {
      setTopUpOpen(true)
      return
    }
    if (action === 'login') {
      onGoSettings?.('online-account')
      return
    }
    if (action === 'downloadLocalModel') {
      onGoSettings?.('ai-ondevice')
    }
  }

  const onClose = () => {
    if (isErrorMessage) {
      setMessageDismissed(true)
      return
    }
    if (gateSnapshot) dismissPointsGateNotice(gateSnapshot)
  }

  const topUpSheet = topUpOpen ? (
    <QuotaTopUpSheet
      appId={appId}
      lastSpend={lastSpend}
      onGoSettings={(section) => {
        setTopUpOpen(false)
        onGoSettings?.(section)
      }}
      onClose={() => {
        setTopUpOpen(false)
        void refreshPointsGate()
      }}
    />
  ) : null

  if (!wantsLayer && !topUpOpen) return null

  const showCard = wantsLayer && isActive && !topUpOpen

  const card = showCard ? (
    <div
      className="points-gate-notice"
      role="status"
      data-testid="points-gate-notice"
      data-points-gate-state={stateAttr}
    >
      <div className="points-gate-notice-header">
        <p className="points-gate-notice-body">{body}</p>
        <button
          type="button"
          className="points-gate-notice-close"
          data-testid="points-gate-close"
          aria-label={t('chrome.common.close')}
          onClick={onClose}
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <div className="points-gate-notice-actions">
        {showPrimary ? (
          <Button
            variant="primary"
            className="points-gate-notice-primary"
            data-testid="points-gate-primary"
            onClick={onPrimary}
          >
            {primaryLabel}
          </Button>
        ) : null}
      </div>
    </div>
  ) : null

  const portalRoot = getPointsGateNoticePortalRoot()
  const portal =
    card && portalRoot ? createPortal(card, portalRoot) : null

  if (!portal && !topUpSheet) return null

  return (
    <>
      {portal}
      {topUpSheet}
    </>
  )
}