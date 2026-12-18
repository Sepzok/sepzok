import { useCallback, useEffect, useState } from 'react'
import { Button } from './Button'
import { Notice } from './Notice'
import { Modal } from './Modal'
import { isGatewayPaired } from '../lib/gateway/client'
import {
  grantActionNeedsGateway,
  loadHostGrantSnapshot,
  revokeHostGrantsForPrincipal,
  upsertHostGrant,
} from '../lib/capability/hostGrants.ts'
import { capabilityLane, resolveGrantTargets } from '../lib/gateway/grantsCovered'
import {
  officialConnectionIdsEqual,
  rewriteOfficialConnectionId,
} from '../lib/capability/officialConnectionIds.ts'
import { declaredRequestedCapabilities } from '../lib/hostCapabilityDeclaration.ts'
import type { GatewayConnectionInfo, GatewayGrant } from '../lib/gateway/types'
import { recordAndKeepMessage } from '../lib/diagnostics/userFacingError.ts'
import { useT } from '../lib/i18n/react'
import type { MessageParams } from '../lib/i18n/types'
import {
  capabilityPlainLabel,
  capabilityRequestLabel,
  currentSpeechGrantModes,
} from '../lib/studio/capabilityLabels'
import {
  capabilitiesForAppConnection,
  nextGrantAfterToggle,
} from '../lib/library/permissionsHub.ts'
import type { CapabilityRequest, PocketApp } from '../types'

interface Props {
  app: PocketApp
  onClose: () => void
  onGoSettings: () => void
}

type TFn = (key: string, params?: MessageParams) => string

type CapRow = {
  key: string
  group: string
  cap: string
  connectionId: string
  available: boolean
  granted: boolean
}

function buildRows(
  requests: CapabilityRequest[],
  connections: GatewayConnectionInfo[],
  grants: GatewayGrant[],
  appId: string,
  t: TFn,
): CapRow[] {
  const principal = `app:${appId}`
  const rows: CapRow[] = []
  for (const req of requests) {
    const group = capabilityRequestLabel(req, t)
    let targets: string[] = []
    try {
      targets = resolveGrantTargets(req, connections)
    } catch {
      const raw = rewriteOfficialConnectionId(req.connectionId?.trim())
      targets = raw ? [raw] : []
    }
    if (!targets.length) {
      for (const cap of req.capabilities || []) {
        rows.push({
          key: `missing|${group}|${cap}`,
          group,
          cap,
          connectionId: '',
          available: false,
          granted: false,
        })
      }
      continue
    }
    for (const connectionId of targets) {
      const conn = connections.find((c) =>
        officialConnectionIdsEqual(c.id, connectionId),
      )
      const available =
        capabilityLane(connectionId) === 'light-app' ||
        Boolean(conn && conn.enabled !== false)
      const grant = grants.find(
        (g) =>
          g.principal === principal &&
          officialConnectionIdsEqual(g.connectionId, connectionId) &&
          g.enabled !== false,
      )
      const grantedSet = new Set(grant?.capabilities || [])
      for (const cap of req.capabilities || []) {
        rows.push({
          key: `${connectionId}|${cap}`,
          group,
          cap,
          connectionId,
          available,
          granted: grantedSet.has(cap),
        })
      }
    }
  }
  return rows
}

export function StudioAppCapabilitiesModal({
  app,
  onClose,
  onGoSettings,
}: Props) {
  const t = useT()
  const requests = declaredRequestedCapabilities(app)
  const paired = isGatewayPaired()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [rows, setRows] = useState<CapRow[]>([])

  const reload = useCallback(async () => {
    const snap = await loadHostGrantSnapshot()
    setRows(
      buildRows(
        requests || [],
        snap.connections,
        snap.grants,
        app.id,
        t,
      ),
    )
  }, [app.id, requests, t])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      setError('')
      try {
        await reload()
      } catch (err) {
        if (!cancelled) {
          setError(
            recordAndKeepMessage(err, '', { kind: 'host', tags: ['studio', 'capabilities'] }),
          )
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [reload])

  const toggleRow = async (row: CapRow, on: boolean) => {
    if (!row.connectionId) return
    if (grantActionNeedsGateway(row.connectionId) && !paired) return
    setBusy(true)
    setError('')
    try {
      const snap = await loadHostGrantSnapshot()
      const payload = nextGrantAfterToggle({
        appId: app.id,
        connectionId: row.connectionId,
        capability: row.cap,
        on,
        currentCapabilities: capabilitiesForAppConnection(
          snap.grants,
          app.id,
          row.connectionId,
        ),
      })
      await upsertHostGrant(payload)
      await reload()
    } catch (err) {
      setError(
        recordAndKeepMessage(err, '', { kind: 'host', tags: ['studio', 'capabilities'] }),
      )
    } finally {
      setBusy(false)
    }
  }

  const revokeAll = async () => {
    setBusy(true)
    setError('')
    try {
      await revokeHostGrantsForPrincipal(`app:${app.id}`)
      await reload()
    } catch (err) {
      setError(
        recordAndKeepMessage(err, '', { kind: 'host', tags: ['studio', 'capabilities'] }),
      )
    } finally {
      setBusy(false)
    }
  }

  const speechModes = currentSpeechGrantModes()
  const showUnpairedHint =
    !paired &&
    (requests || []).some((req) =>
      grantActionNeedsGateway(req.connectionId || ''),
    )

  return (
    <Modal
      title={t('studio.caps.title')}
      cancelLabel={t('studio.caps.close')}
      busy={busy}
      onCancel={onClose}
      footerStart={
        <Button variant="ghost" onClick={onGoSettings} disabled={busy}>
          {t('studio.caps.goSettings')}
        </Button>
      }
    >
      {!requests?.length ? (
        <p className="field-hint">{t('studio.caps.empty')}</p>
      ) : (
        <div className="studio-caps-list">
          {!showUnpairedHint ? null : (
            <p className="field-hint">{t('studio.caps.unpaired')}</p>
          )}
          {rows.map((row) => {
            const needsGateway = grantActionNeedsGateway(row.connectionId)
            const connReady =
              Boolean(row.connectionId) &&
              row.available &&
              (!needsGateway || paired)
            return (
              <div key={row.key} className="studio-caps-row">
                <div className="studio-caps-text">
                  <strong>{capabilityPlainLabel(row.cap, t, speechModes)}</strong>
                  <span className="field-hint">{row.group}</span>
                </div>
                <Button
                  size="sm"
                  variant={row.granted ? 'primary' : 'ghost'}
                  disabled={busy || !connReady}
                  onClick={() => void toggleRow(row, !row.granted)}
                >
                  {connReady
                    ? row.granted
                      ? t('studio.caps.granted')
                      : t('studio.caps.denied')
                    : t('studio.caps.missingConn')}
                </Button>
              </div>
            )
          })}
        </div>
      )}
      {requests?.length ? (
        <div className="studio-caps-revoke">
          <Button
            variant="danger"
            size="sm"
            disabled={busy}
            onClick={() => void revokeAll()}
          >
            {t('studio.caps.revokeAll')}
          </Button>
        </div>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </Modal>
  )
}
