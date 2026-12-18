import { useCallback, useEffect, useState } from 'react'
import { useT } from '../../../../src/lib/i18n/react'
import { callModuleCapability, submitMaterialCapture } from '../../../../src/lib/meshBridge.ts'
import type { PeerSpaceSurface } from '../../../../src/lib/mineBridge.ts'
import { recordAndSoftMessage } from '../../../../src/lib/diagnostics/userFacingError.ts'

type CommandDesc = { method: string; label: string }

type Descriptor = {
  pollMethod?: string
  pollMs?: number
  ensureMethod?: string
  askMethod?: string
  pendingMethod?: string
  resolveMethod?: string
  cancelMethod?: string
  commands?: CommandDesc[]
  frame?: {
    fromState?: string[]
    assetMethod?: string
  }
}

type PendingRow = {
  requestId: string
  turnId?: string
  tool?: string
  reason?: string
  kind?: string
  purpose?: string
}

type TurnRow = {
  role: 'user' | 'assistant' | 'status'
  text: string
}

type Props = {
  surface: PeerSpaceSurface
}

function readPath(obj: unknown, path: string[]): unknown {
  let cur: unknown = obj
  for (const key of path) {
    if (!cur || typeof cur !== 'object' || Array.isArray(cur)) return undefined
    cur = (cur as Record<string, unknown>)[key]
  }
  return cur
}

export function PeerRemoteSurfaceView({ surface }: Props) {
  const t = useT()
  const slot = String(surface.slot || '').trim()
  const spaceId = String(surface.spaceId || '').trim()
  const [desc, setDesc] = useState<Descriptor | null>(null)
  const [frameSrc, setFrameSrc] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState('')
  const [turns, setTurns] = useState<TurnRow[]>([])
  const [activeTurnId, setActiveTurnId] = useState('')
  const [pendings, setPendings] = useState<PendingRow[]>([])
  const [files, setFiles] = useState<string[]>([])
  const [assetText, setAssetText] = useState('')

  const rpc = useCallback(
    (method: string, body: Record<string, unknown> = {}) => {
      return callModuleCapability({
        peerOrigin: surface.peerOrigin,
        slot,
        method,
        body,
      })
    },
    [slot, surface.peerOrigin],
  )

  useEffect(() => {
    if (!slot) {
      setError(t('chrome.home.peerRemoteNoSlot'))
      return
    }
    let cancelled = false
    ;(async () => {
      setError('')
      const ensureMethod = 'ensure'
      let d: Awaited<ReturnType<typeof rpc>>
      try {
        if (spaceId) {
          await rpc(ensureMethod, { spaceId })
        }
        d = await rpc('descriptor')
      } catch (err) {
        if (!cancelled) {
          setError(recordAndSoftMessage(err, { tags: ['PeerRemoteSurfaceView'] }))
          setDesc(null)
        }
        return
      }
      if (cancelled) return
      if (!d.ok) {
        setError(
          String(d.body.error || t('chrome.home.peerRemoteUnavailable')),
        )
        setDesc(null)
        return
      }
      setDesc(d.body as Descriptor)
    })()
    return () => {
      cancelled = true
    }
  }, [rpc, slot, spaceId, t])

  useEffect(() => {
    if (!desc || !slot) return
    const pollMethod = String(desc.pollMethod || 'state')
    const pollMs = Math.max(800, Number(desc.pollMs) || 1500)
    let cancelled = false

    const tick = async () => {
      const body: Record<string, unknown> = {}
      if (spaceId) body.spaceId = spaceId
      if (activeTurnId) body.turnId = activeTurnId
      const env = await rpc(pollMethod, body)
      if (cancelled) return
      if (!env.ok) {
        setError(
          String(env.body.error || t('chrome.home.peerRemoteUnavailable')),
        )
        return
      }
      setError('')

      const turn = env.body.turn as
        | { id?: string; status?: string; text?: string; error?: string }
        | null
        | undefined
      if (turn && typeof turn === 'object') {
        if (turn.status === 'done' && turn.text) {
          setTurns((prev) => {
            const last = prev[prev.length - 1]
            if (last?.role === 'assistant' && last.text === turn.text) return prev
            // Replace trailing status with assistant
            const base =
              last?.role === 'status' ? prev.slice(0, -1) : prev
            return [...base, { role: 'assistant', text: String(turn.text) }]
          })
          setBusy(false)
        } else if (turn.status === 'error') {
          setError(String(turn.error || t('chrome.home.peerRemoteCmdFailed')))
          setBusy(false)
        } else if (turn.status === 'running' || turn.status === 'pending') {
          setBusy(true)
        }
      }

      const pendingList = Array.isArray(env.body.pendings)
        ? (env.body.pendings as PendingRow[])
        : []
      setPendings(pendingList)
      const fileList = Array.isArray(env.body.files)
        ? (env.body.files as unknown[]).map((name) => String(name))
        : Array.isArray(
              (env.body.turn as { files?: unknown[] } | undefined)?.files,
            )
          ? (
              (env.body.turn as { files: unknown[] }).files
            ).map((name) => String(name))
          : []
      setFiles(fileList)

      if (desc.pendingMethod && activeTurnId) {
        const p = await rpc(String(desc.pendingMethod), {
          spaceId,
          turnId: activeTurnId,
        })
        if (p.ok && Array.isArray(p.body.pendings)) {
          setPendings(p.body.pendings as PendingRow[])
        }
      }

      const framePath = desc.frame?.fromState
      if (framePath && framePath.length > 0) {
        const previewUrl = readPath(env.body, framePath)
        const url = String(previewUrl || '').trim()
        if (url.startsWith('data:')) {
          setFrameSrc(url)
        } else if (url.includes('pathname=')) {
          try {
            const u = new URL(url, 'http://127.0.0.1')
            const pathname = u.searchParams.get('pathname') || ''
            if (pathname) {
              const asset = await rpc(String(desc.frame?.assetMethod || 'asset'), {
                pathname,
              })
              if (asset.ok && typeof asset.body.base64 === 'string') {
                const ct = String(asset.body.contentType || 'image/png')
                setFrameSrc(`data:${ct};base64,${asset.body.base64}`)
              }
            }
          } catch {
            /* ignore */
          }
        } else if (url.startsWith('http')) {
          setFrameSrc(url)
        }
      }
    }

    // Overlap guard: a slow peer must not stack polls.
    let inflight = false
    const safeTick = () => {
      if (inflight || cancelled) return
      inflight = true
      tick()
        .catch((err: unknown) => {
          if (!cancelled) {
            setError(recordAndSoftMessage(err, { tags: ['PeerRemoteSurfaceView'] }))
          }
        })
        .finally(() => {
          inflight = false
        })
    }
    safeTick()
    const id = window.setInterval(safeTick, pollMs)
    return () => {
      cancelled = true
      window.clearInterval(id)
    }
  }, [activeTurnId, desc, rpc, slot, spaceId, t])

  const runCommand = async (method: string) => {
    setBusy(true)
    setError('')
    try {
      const env = await rpc(method, spaceId ? { spaceId } : {})
      if (!env.ok) {
        setError(String(env.body.error || t('chrome.home.peerRemoteCmdFailed')))
      }
    } catch (err) {
      setError(recordAndSoftMessage(err, { tags: ['PeerRemoteSurfaceView'] }))
    } finally {
      setBusy(false)
    }
  }

  const sendAsk = async () => {
    const askMethod = String(desc?.askMethod || '').trim()
    if (!askMethod || !draft.trim()) return
    const text = draft.trim()
    setDraft('')
    setBusy(true)
    setError('')
    setTurns((prev) => [
      ...prev,
      { role: 'user', text },
      { role: 'status', text: t('chrome.home.peerRemoteWorking') },
    ])
    let env: Awaited<ReturnType<typeof rpc>>
    try {
      env = await rpc(askMethod, {
        ...(spaceId ? { spaceId } : {}),
        text,
        prompt: text,
      })
    } catch (err) {
      setBusy(false)
      setError(recordAndSoftMessage(err, { tags: ['PeerRemoteSurfaceView'] }))
      setTurns((prev) => prev.filter((row) => row.role !== 'status'))
      return
    }
    if (!env.ok) {
      setBusy(false)
      setError(String(env.body.error || t('chrome.home.peerRemoteCmdFailed')))
      setTurns((prev) => prev.filter((row) => row.role !== 'status'))
      return
    }
    const turnId = String(env.body.turnId || '').trim()
    if (turnId) setActiveTurnId(turnId)
  }

  const resolvePending = async (
    requestId: string,
    outcome: 'allowed-once' | 'rejected',
  ) => {
    const method = String(desc?.resolveMethod || 'resolve').trim()
    setBusy(true)
    let env: Awaited<ReturnType<typeof rpc>>
    try {
      env = await rpc(method, {
        requestId,
        outcome,
        decision: outcome === 'allowed-once' ? 'accept' : 'reject',
        ...(spaceId ? { spaceId } : {}),
        ...(activeTurnId ? { turnId: activeTurnId } : {}),
      })
    } catch (err) {
      setError(recordAndSoftMessage(err, { tags: ['PeerRemoteSurfaceView'] }))
      setBusy(false)
      return
    }
    if (!env.ok) {
      setError(String(env.body.error || t('chrome.home.peerRemoteCmdFailed')))
      setBusy(false)
      return
    }
    setPendings((prev) => prev.filter((p) => p.requestId !== requestId))
  }

  const commands = Array.isArray(desc?.commands) ? desc!.commands! : []
  const hasAsk = Boolean(desc?.askMethod)
  const showEmptyHint =
    desc && commands.length === 0 && !hasAsk && !error && turns.length === 0

  return (
    <div
      className="peer-remote-surface"
      data-testid="peer-remote-surface"
      data-slot={slot}
    >
      {error ? (
        <p className="peer-remote-surface-error" data-testid="peer-remote-error">
          {error}
        </p>
      ) : null}
      {frameSrc ? (
        <img
          className="peer-remote-surface-frame"
          data-testid="peer-remote-frame"
          alt=""
          src={frameSrc}
        />
      ) : null}

      {turns.length > 0 ? (
        <div
          className="peer-remote-surface-turns"
          data-testid="peer-remote-turns"
        >
          {turns.map((row, i) => (
            <div
              key={`${row.role}-${i}`}
              className={`peer-remote-turn peer-remote-turn-${row.role}`}
              data-testid={`peer-remote-turn-${row.role}`}
            >
              {row.text}
            </div>
          ))}
        </div>
      ) : null}

      {files.length > 0 ? (
        <div className="peer-remote-surface-pending" data-testid="peer-remote-files">
          <p className="peer-remote-pending-reason">{t('chrome.home.peerRemoteChanges')}</p>
          {files.map((name) => (
            <button
              key={name}
              type="button"
              className="peer-remote-surface-btn"
              data-testid="peer-remote-file"
              onClick={() => {
                void rpc('asset', {
                  spaceId,
                  pathname: name,
                }).then((env) => {
                  if (!env.ok) {
                    setError(String(env.body.error || t('chrome.home.peerRemoteCmdFailed')))
                    return
                  }
                  const text = typeof env.body.text === 'string' ? env.body.text : ''
                  setAssetText(text || String(env.body.contentType || ''))
                })
              }}
            >
              {name}
            </button>
          ))}
          {assetText ? (
            <pre className="peer-remote-pending-reason" data-testid="peer-remote-asset">
              {assetText}
            </pre>
          ) : null}
        </div>
      ) : null}

      {pendings.length > 0 ? (
        <div
          className="peer-remote-surface-pending"
          data-testid="peer-remote-pending"
        >
          {pendings.map((p) => (
            <div
              key={p.requestId}
              className="peer-remote-pending-row"
              data-testid="peer-remote-pending-row"
              data-kind={p.kind || 'approval'}
            >
              <p className="peer-remote-pending-reason">
                {String(p.purpose || p.reason || p.tool || t('chrome.home.peerRemoteNeedApproval'))}
              </p>
              <div className="peer-remote-pending-actions">
                {p.kind === 'material' ? (
                  <>
                    <button
                      type="button"
                      className="peer-remote-surface-btn peer-remote-surface-btn-primary"
                      data-testid="peer-remote-material-photo"
                      onClick={() => {
                        void submitMaterialCapture({
                          origin: surface.peerOrigin,
                          requestId: p.requestId,
                          turnId: p.turnId,
                          purpose: p.purpose || p.reason,
                          slot: 'device.camera',
                        }).then((res) => {
                          if (!res.ok && res.error !== 'denied') {
                            setError(t('chrome.home.peerRemoteCmdFailed'))
                          }
                        })
                      }}
                    >
                      {t('chrome.home.peerRemotePhoto')}
                    </button>
                    <button
                      type="button"
                      className="peer-remote-surface-btn"
                      data-testid="peer-remote-material-mic"
                      onClick={() => {
                        void submitMaterialCapture({
                          origin: surface.peerOrigin,
                          requestId: p.requestId,
                          turnId: p.turnId,
                          purpose: p.purpose || p.reason,
                          slot: 'speech.mic',
                        }).then((res) => {
                          if (!res.ok && res.error === 'record_failed') {
                            setError(t('chrome.home.materialRecordFailed'))
                          } else if (!res.ok && res.error !== 'denied') {
                            setError(t('chrome.home.peerRemoteCmdFailed'))
                          }
                        })
                      }}
                    >
                      {t('chrome.home.peerRemoteRecord')}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="peer-remote-surface-btn peer-remote-surface-btn-primary"
                    data-testid="peer-remote-pending-accept"
                    onClick={() => resolvePending(p.requestId, 'allowed-once')}
                  >
                    {t('chrome.home.peerRemoteAccept')}
                  </button>
                )}
                <button
                  type="button"
                  className="peer-remote-surface-btn"
                  data-testid="peer-remote-pending-reject"
                  onClick={() => resolvePending(p.requestId, 'rejected')}
                >
                  {t('chrome.home.peerRemoteReject')}
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <div className="peer-remote-surface-actions">
        {commands.map((cmd) => {
          const method = String(cmd.method || '').trim()
          const label = String(cmd.label || method).trim()
          if (!method) return null
          return (
            <button
              key={method}
              type="button"
              className="peer-remote-surface-btn"
              data-testid={`peer-remote-cmd-${method}`}
              disabled={busy || !slot}
              onClick={() => runCommand(method)}
            >
              {label}
            </button>
          )
        })}
      </div>

      {hasAsk ? (
        <div
          className="peer-remote-surface-composer"
          data-testid="peer-remote-composer"
        >
          <textarea
            className="peer-remote-composer-input"
            data-testid="peer-remote-ask-input"
            rows={2}
            value={draft}
            disabled={busy && pendings.length === 0}
            placeholder={t('chrome.home.peerRemoteAskPlaceholder')}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                sendAsk()
              }
            }}
          />
          <button
            type="button"
            className="peer-remote-surface-btn peer-remote-surface-btn-primary"
            data-testid="peer-remote-ask-send"
            disabled={busy || !draft.trim() || !slot}
            onClick={sendAsk}
          >
            {t('chrome.home.peerRemoteSend')}
          </button>
        </div>
      ) : null}

      {!desc && !error ? (
        <p className="peer-remote-surface-hint">
          {t('chrome.home.peerRemoteLoading')}
        </p>
      ) : null}
      {showEmptyHint ? (
        <p
          className="peer-remote-surface-hint"
          data-testid="peer-remote-empty-desc"
        >
          {t('chrome.home.peerRemoteNoCommands')}
        </p>
      ) : null}
    </div>
  )
}
