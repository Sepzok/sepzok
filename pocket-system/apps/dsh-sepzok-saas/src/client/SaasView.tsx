import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { HostStartPanel } from '../../../shared/HostStartPanel.tsx'
import { isHostDown } from '../../../shared/sepzokHostGate.mjs'
import {
  createService,
  fetchCode,
  getSaasHostBase,
  listServices,
  startService,
  stopService,
  type ServiceRow,
} from './api.ts'
import { encodeCodeQrSvg } from './codeQr.ts'
import { LanPick } from './LanPick.tsx'

type TFn = (key: string) => string

const NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export function SaasView({ t }: { t: TFn }) {
  const [rows, setRows] = useState<ServiceRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [hostDown, setHostDown] = useState(false)
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [origin, setOrigin] = useState('')
  const [formError, setFormError] = useState('')
  const [toast, setToast] = useState('')
  const [lastCode, setLastCode] = useState('')
  const [busy, setBusy] = useState('')
  const [lanHost, setLanHost] = useState('')

  const refresh = useCallback(async () => {
    setError('')
    try {
      const list = await listServices()
      setRows(list)
      setHostDown(false)
    } catch (e) {
      if (isHostDown(e)) {
        setHostDown(true)
        setError('')
      } else {
        setHostDown(false)
        setError(e instanceof Error ? e.message : t('error.load'))
      }
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    void refresh()
  }, [refresh])

  async function onCreate(ev: FormEvent) {
    ev.preventDefault()
    setFormError('')
    if (!NAME_RE.test(name.trim())) {
      setFormError(t('form.nameHint'))
      return
    }
    setBusy('create')
    try {
      await createService(name.trim(), origin.trim())
      setCreating(false)
      setName('')
      setOrigin('')
      await refresh()
    } catch (e) {
      if (isHostDown(e)) {
        setHostDown(true)
        setFormError('')
      } else {
        setFormError(e instanceof Error ? e.message : String(e))
      }
    } finally {
      setBusy('')
    }
  }

  async function onStart(rowName: string) {
    setBusy(`start:${rowName}`)
    setError('')
    try {
      await startService(rowName, lanHost || undefined)
      await refresh()
    } catch (e) {
      if (isHostDown(e)) {
        setHostDown(true)
        setError('')
      } else {
        setError(e instanceof Error ? e.message : String(e))
        await refresh()
      }
    } finally {
      setBusy('')
    }
  }

  async function onStop(rowName: string) {
    setBusy(`stop:${rowName}`)
    setError('')
    try {
      await stopService(rowName)
      await refresh()
    } catch (e) {
      if (isHostDown(e)) {
        setHostDown(true)
        setError('')
      } else {
        setError(e instanceof Error ? e.message : String(e))
        await refresh()
      }
    } finally {
      setBusy('')
    }
  }

  async function onCode(rowName: string) {
    setBusy(`code:${rowName}`)
    setError('')
    try {
      const code = await fetchCode(rowName)
      setLastCode(code)
      let copied = false
      try {
        await navigator.clipboard.writeText(code)
        copied = true
      } catch {
        /* preview still shows the code when clipboard is denied */
      }
      if (copied) {
        setToast(t('codeCopied'))
        setTimeout(() => setToast(''), 4000)
      }
    } catch (e) {
      if (isHostDown(e)) {
        setHostDown(true)
        setError('')
      } else {
        setError(e instanceof Error ? e.message : String(e))
      }
    } finally {
      setBusy('')
    }
  }

  function statusLabel(row: ServiceRow) {
    if (row.status === 'running') return t('status.running')
    if (row.status === 'start_failed') return t('status.failed')
    return t('status.stopped')
  }

  const codeQrSvg = useMemo(
    () => (lastCode ? encodeCodeQrSvg(lastCode) : ''),
    [lastCode],
  )

  if (hostDown) {
    return (
      <div className="sepzok-saas-root" data-testid="sepzok-saas-view">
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
      </div>
    )
  }

  return (
    <div className="sepzok-saas-root" data-testid="sepzok-saas-view">
      <div className="sepzok-saas-toolbar">
        {!creating ? (
          <button
            type="button"
            className="sepzok-saas-btn sepzok-saas-btn-primary"
            data-testid="sepzok-saas-create"
            onClick={() => setCreating(true)}
          >
            {t('create')}
          </button>
        ) : null}
        {toast ? (
          <span className="sepzok-saas-toast" data-testid="sepzok-saas-toast">
            {toast}
          </span>
        ) : null}
      </div>
      {lastCode ? (
        <div
          className="sepzok-saas-code-panel"
          data-testid="sepzok-saas-code-panel"
        >
          {codeQrSvg ? (
            <div
              className="sepzok-saas-code-qr"
              data-testid="sepzok-saas-code-qr"
              role="img"
              aria-label={t('code')}
              dangerouslySetInnerHTML={{ __html: codeQrSvg }}
            />
          ) : null}
          <pre
            className="sepzok-saas-code-preview"
            data-testid="sepzok-saas-code-preview"
          >
            {lastCode}
          </pre>
        </div>
      ) : null}

      {creating ? (
        <form
          className="sepzok-saas-form"
          data-testid="sepzok-saas-form"
          onSubmit={onCreate}
        >
          <label>
            {t('form.name')}
            <input
              data-testid="sepzok-saas-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          <label>
            {t('form.origin')}
            <input
              data-testid="sepzok-saas-origin"
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              placeholder="https://"
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          {formError ? (
            <div
              className="sepzok-saas-form-error"
              data-testid="sepzok-saas-form-error"
            >
              {formError}
            </div>
          ) : null}
          <div className="sepzok-saas-form-actions">
            <button
              type="submit"
              className="sepzok-saas-btn sepzok-saas-btn-primary"
              data-testid="sepzok-saas-submit"
              disabled={busy === 'create'}
            >
              {t('form.submit')}
            </button>
            <button
              type="button"
              className="sepzok-saas-btn"
              data-testid="sepzok-saas-cancel"
              onClick={() => {
                setCreating(false)
                setFormError('')
              }}
            >
              {t('form.cancel')}
            </button>
          </div>
        </form>
      ) : null}

      {error ? (
        <div className="sepzok-saas-form-error" data-testid="sepzok-saas-error">
          {error}
        </div>
      ) : null}

      {!loading && rows.length === 0 && !creating ? (
        <div className="sepzok-saas-empty" data-testid="sepzok-saas-empty">
          <div>{t('empty')}</div>
          <div style={{ marginTop: 12 }}>
            <button
              type="button"
              className="sepzok-saas-btn sepzok-saas-btn-primary"
              data-testid="sepzok-saas-create-empty"
              onClick={() => setCreating(true)}
            >
              {t('create')}
            </button>
          </div>
        </div>
      ) : null}

      {rows.length > 0 ? (
        <>
        <LanPick value={lanHost} onPick={setLanHost} t={t} />
        <ul className="sepzok-saas-list" data-testid="sepzok-saas-list">
          {rows.map((row) => {
            const running = row.status === 'running'
            const failedAlive = row.status === 'start_failed' && row.pidAlive
            return (
              <li
                key={row.name}
                className="sepzok-saas-row"
                data-testid={`sepzok-saas-row-${row.name}`}
                data-status={row.status}
              >
                <div className="sepzok-saas-row-main">
                  <div className="sepzok-saas-row-name">{row.name}</div>
                  <div
                    className="sepzok-saas-row-status"
                    data-testid={`sepzok-saas-status-${row.name}`}
                  >
                    {statusLabel(row)}
                  </div>
                </div>
                <div className="sepzok-saas-row-actions">
                  {running ? (
                    <>
                      <button
                        type="button"
                        className="sepzok-saas-btn"
                        data-testid={`sepzok-saas-stop-${row.name}`}
                        disabled={busy === `stop:${row.name}`}
                        onClick={() => void onStop(row.name)}
                      >
                        {t('stop')}
                      </button>
                      <button
                        type="button"
                        className="sepzok-saas-btn"
                        data-testid={`sepzok-saas-code-${row.name}`}
                        disabled={busy === `code:${row.name}`}
                        onClick={() => void onCode(row.name)}
                      >
                        {t('code')}
                      </button>
                    </>
                  ) : failedAlive ? (
                    <button
                      type="button"
                      className="sepzok-saas-btn"
                      data-testid={`sepzok-saas-stop-${row.name}`}
                      disabled={busy === `stop:${row.name}`}
                      onClick={() => void onStop(row.name)}
                    >
                      {t('stop')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="sepzok-saas-btn sepzok-saas-btn-primary"
                      data-testid={`sepzok-saas-start-${row.name}`}
                      disabled={busy === `start:${row.name}`}
                      onClick={() => void onStart(row.name)}
                    >
                      {t('start')}
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
        </>
      ) : null}
    </div>
  )
}
