import { useCallback, useEffect, useState } from 'react'
import { HostStartPanel } from '../../../shared/HostStartPanel.tsx'
import { isHostDown } from '../../../shared/sepzokHostGate.mjs'
import {
  ensureSpaceService,
  fetchCodeBySpace,
  fetchServiceBySpace,
  getSaasHostBase,
  startServiceBySpace,
  stopServiceBySpace,
  type ServiceRow,
} from './api.ts'
import { encodeCodeQrSvg } from './codeQr.ts'
import { LanPick } from './LanPick.tsx'

/** Fleet list space — not a bindable ordinary space node. */
const EXCLUDED = new Set(['sepzok:saas'])
export const NODE_HOME_VIEW_ID = 'sepzok-node-home'

type TFn = (key: string) => string

type Props = {
  projectId: string
  title?: string
  sessionView?: {
    setDefaultViewForProject?: (
      projectId: string,
      viewId: string,
    ) => { ok: true } | { ok: false; error: string }
  }
  switchView?: (viewId: string) => void
  /** Product default true; lab docs set false so bind status stays visible. */
  openHomeOnEnable?: boolean
  t: TFn
}

function defaultHttpsOrigin(projectId: string): string {
  const slug = String(projectId || 'node')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32) || 'node'
  return `https://${slug}.local.sepzok.dev`
}

export function SpaceNodeSection({
  projectId,
  title,
  sessionView,
  switchView,
  openHomeOnEnable = true,
  t,
}: Props) {
  const [row, setRow] = useState<ServiceRow | null>(null)
  const [error, setError] = useState('')
  const [hostDown, setHostDown] = useState(false)
  const [busy, setBusy] = useState('')
  const [origin, setOrigin] = useState(() => defaultHttpsOrigin(projectId))
  const [code, setCode] = useState('')
  const [lanHost, setLanHost] = useState('')
  const [toast, setToast] = useState('')

  const excluded = EXCLUDED.has(projectId)
  const refresh = useCallback(async () => {
    if (excluded) return
    setError('')
    try {
      const svc = await fetchServiceBySpace(projectId)
      setRow(svc)
      setHostDown(false)
      if (svc?.httpsOrigin) setOrigin(svc.httpsOrigin)
    } catch (e) {
      if (isHostDown(e)) {
        setHostDown(true)
        setError('')
      } else {
        setHostDown(false)
        setError(e instanceof Error ? e.message : t('node.error'))
      }
    }
  }, [excluded, projectId, t])

  useEffect(() => {
    void refresh()
  }, [refresh])

  if (excluded) return null

  async function onEnable() {
    setBusy('enable')
    setError('')
    try {
      const body = await ensureSpaceService(projectId, origin.trim(), title)
      const svc = body.service as ServiceRow
      setRow({
        name: svc.name,
        httpsOrigin: svc.httpsOrigin,
        spaceId: projectId,
        status: 'stopped',
        statusLabel: t('status.stopped'),
      })
      const def = sessionView?.setDefaultViewForProject?.(projectId, NODE_HOME_VIEW_ID)
      if (def && def.ok === false) {
        setError(def.error)
      }
      await startServiceBySpace(projectId, lanHost || undefined)
      await refresh()
      if (openHomeOnEnable !== false) switchView?.(NODE_HOME_VIEW_ID)
    } catch (e) {
      if (isHostDown(e)) {
        setHostDown(true)
        setError('')
      } else {
        setError(e instanceof Error ? e.message : t('node.error'))
      }
    } finally {
      setBusy('')
    }
  }

  async function onStart() {
    setBusy('start')
    setError('')
    try {
      await startServiceBySpace(projectId, lanHost || undefined)
      await refresh()
    } catch (e) {
      if (isHostDown(e)) {
        setHostDown(true)
        setError('')
      } else {
        setError(e instanceof Error ? e.message : t('node.error'))
      }
    } finally {
      setBusy('')
    }
  }

  async function onStop() {
    setBusy('stop')
    setError('')
    try {
      await stopServiceBySpace(projectId)
      setCode('')
      await refresh()
    } catch (e) {
      if (isHostDown(e)) {
        setHostDown(true)
        setError('')
      } else {
        setError(e instanceof Error ? e.message : t('node.error'))
      }
    } finally {
      setBusy('')
    }
  }

  async function onCode() {
    setBusy('code')
    setError('')
    try {
      const next = await fetchCodeBySpace(projectId)
      setCode(next)
      try {
        await navigator.clipboard.writeText(next)
        setToast(t('codeCopied'))
        window.setTimeout(() => setToast(''), 2000)
      } catch {
        /* ignore */
      }
    } catch (e) {
      if (isHostDown(e)) {
        setHostDown(true)
        setError('')
      } else {
        setError(e instanceof Error ? e.message : t('node.error'))
      }
    } finally {
      setBusy('')
    }
  }

  const running = row?.status === 'running'
  const qr = code ? encodeCodeQrSvg(code) : ''

  function statusLabelFor(status: string | undefined): string {
    if (status === 'running') return t('status.running')
    if (status === 'start_failed') return t('status.failed')
    if (status === 'stopped') return t('status.stopped')
    return status || ''
  }

  return (
    <section
      className="sepzok-saas-space-node"
      data-testid="sepzok-space-node-section"
      data-space={projectId}
    >
      <div className="sepzok-saas-space-node-head">
        <h3 className="sepzok-saas-space-node-title">{t('node.section')}</h3>
      </div>
      {hostDown ? (
        <HostStartPanel
          status={t('host.down')}
          startLabel={t('host.start')}
          failLabel={t('host.startFailed')}
          hostBase={getSaasHostBase()}
          onStarted={() => {
            setHostDown(false)
            void refresh()
          }}
        />
      ) : null}
      {error && !hostDown ? (
        <p className="sepzok-saas-error" role="alert" data-testid="sepzok-space-node-error">
          {error}
        </p>
      ) : null}
      {!hostDown && !row ? (
        <div className="sepzok-saas-space-node-enable">
          <label className="sepzok-saas-label">
            {t('form.origin')}
            <input
              className="sepzok-saas-input"
              data-testid="sepzok-space-node-origin"
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              placeholder="https://"
            />
          </label>
          <LanPick value={lanHost} onPick={setLanHost} t={t} />
          <button
            type="button"
            className="sepzok-saas-btn sepzok-saas-btn-primary"
            data-testid="sepzok-space-node-enable"
            disabled={Boolean(busy) || !origin.trim().startsWith('https://')}
            onClick={() => void onEnable()}
          >
            {t('node.enable')}
          </button>
        </div>
      ) : null}
      {!hostDown && row ? (
        <div className="sepzok-saas-space-node-body">
          <p className="sepzok-saas-space-node-meta" data-testid="sepzok-space-node-status">
            {row.name} · {statusLabelFor(row.status)}
          </p>
          <div className="sepzok-saas-toolbar">
            {running ? (
              <button
                type="button"
                className="sepzok-saas-btn"
                data-testid="sepzok-space-node-stop"
                disabled={Boolean(busy)}
                onClick={() => void onStop()}
              >
                {t('stop')}
              </button>
            ) : (
              <>
              <LanPick value={lanHost} onPick={setLanHost} t={t} />
              <button
                type="button"
                className="sepzok-saas-btn sepzok-saas-btn-primary"
                data-testid="sepzok-space-node-start"
                disabled={Boolean(busy)}
                onClick={() => void onStart()}
              >
                {t('start')}
              </button>
              </>
            )}
            <button
              type="button"
              className="sepzok-saas-btn"
              data-testid="sepzok-space-node-code"
              disabled={Boolean(busy) || !running}
              onClick={() => void onCode()}
            >
              {t('code')}
            </button>
            <button
              type="button"
              className="sepzok-saas-btn"
              data-testid="sepzok-space-node-open-home"
              onClick={() => switchView?.(NODE_HOME_VIEW_ID)}
            >
              {t('node.openHome')}
            </button>
          </div>
          {code ? (
            <div
              className="sepzok-saas-code-panel"
              data-testid="sepzok-space-node-code-panel"
            >
              {qr ? (
                <div
                  className="sepzok-saas-code-qr"
                  data-testid="sepzok-space-node-code-qr"
                  dangerouslySetInnerHTML={{ __html: qr }}
                />
              ) : null}
              <pre
                className="sepzok-saas-code-preview"
                data-testid="sepzok-space-node-code-preview"
              >
                {code}
              </pre>
            </div>
          ) : null}
          {toast ? (
            <p className="sepzok-saas-toast" data-testid="sepzok-space-node-toast">
              {toast}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
