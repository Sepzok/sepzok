import { useCallback, useEffect, useRef, useState } from 'react'
import { Field, TextArea, TextInput } from './Field'
import { Modal } from './Modal'
import {
  setHttpGatewaySetupPusher,
  type HttpGatewaySetupRequest,
  type HttpGatewaySetupResult,
} from '../lib/gateway/httpGatewaySetupHost.ts'
import type { HttpGatewayShareDraft } from '../lib/gateway/httpGatewayShare.ts'
import {
  isHttpGatewayShareId,
} from '../lib/gateway/httpGatewayShare.ts'
import { installHttpGatewayShare } from '../lib/gateway/installHttpGatewayShare.ts'
import { useT } from '../lib/i18n/react'
import { recordAndSoftMessage } from '../lib/diagnostics/userFacingError.ts'

type Pending = HttpGatewaySetupRequest & {
  resolve: (result: HttpGatewaySetupResult) => void
}

function authToForm(draft: HttpGatewayShareDraft): {
  bearer: string
  headersJson: string
} {
  if (draft.auth?.type === 'bearer') {
    return { bearer: draft.auth.token, headersJson: '' }
  }
  if (draft.auth?.type === 'headers') {
    return {
      bearer: '',
      headersJson: JSON.stringify(draft.auth.headers, null, 2),
    }
  }
  return { bearer: '', headersJson: '' }
}

export function StudioHttpGatewayModal() {
  const t = useT()
  const [pending, setPending] = useState<Pending | null>(null)
  const [connectionId, setConnectionId] = useState('')
  const [label, setLabel] = useState('')
  const [baseUrl, setBaseUrl] = useState('')
  const [bearer, setBearer] = useState('')
  const [headersJson, setHeadersJson] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pendingRef = useRef<Pending | null>(null)
  pendingRef.current = pending

  useEffect(() => {
    setHttpGatewaySetupPusher((state) => {
      const authForm = authToForm(state.draft)
      setConnectionId(state.draft.id || '')
      setLabel(state.draft.label || '')
      setBaseUrl(state.draft.baseUrl || '')
      setBearer(authForm.bearer)
      setHeadersJson(authForm.headersJson)
      setError('')
      setBusy(false)
      setPending((prev) => {
        if (prev && prev !== state) {
          prev.resolve({ saved: false, reason: 'cancel' })
        }
        return state
      })
    })
    return () => {
      setHttpGatewaySetupPusher(null)
      const open = pendingRef.current
      if (open) {
        open.resolve({ saved: false, reason: 'cancel' })
        pendingRef.current = null
      }
    }
  }, [])

  const finish = useCallback((result: HttpGatewaySetupResult) => {
    const current = pendingRef.current
    if (!current) return
    current.resolve(result)
    pendingRef.current = null
    setPending((prev) => (prev === current ? null : prev))
    setBusy(false)
    setError('')
  }, [])

  const onConfirm = useCallback(async () => {
    if (!pending) return
    const url = baseUrl.trim().replace(/\/$/, '')
    if (!/^https?:\/\//i.test(url)) {
      setError(t('prompts.httpGateway.err.baseUrl'))
      return
    }
    const id = connectionId.trim()
    if (id && !isHttpGatewayShareId(id)) {
      setError(t('prompts.httpGateway.err.id'))
      return
    }

    let auth: HttpGatewayShareDraft['auth']
    const headersTrim = headersJson.trim()
    if (headersTrim) {
      try {
        const parsed = JSON.parse(headersTrim) as unknown
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          setError(t('prompts.httpGateway.err.headers'))
          return
        }
        const headers: Record<string, string> = {}
        for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
          if (!k.trim()) continue
          headers[k] = String(v)
        }
        if (!Object.keys(headers).length) {
          setError(t('prompts.httpGateway.err.headers'))
          return
        }
        auth = { type: 'headers', headers }
      } catch {
        setError(t('prompts.httpGateway.err.headers'))
        return
      }
    } else if (bearer.trim()) {
      auth = { type: 'bearer', token: bearer.trim() }
    }

    setBusy(true)
    setError('')
    try {
      const draft: HttpGatewayShareDraft = {
        baseUrl: url,
        ...(id ? { id } : {}),
        ...(label.trim() ? { label: label.trim() } : {}),
        ...(auth ? { auth } : {}),
        ...(pending.draft.routes?.length
          ? { routes: pending.draft.routes }
          : {}),
        ...(pending.draft.agentIndexUrl
          ? {
              agentIndexUrl: pending.draft.agentIndexUrl,
              agentIndexPinned: pending.draft.agentIndexPinned,
            }
          : {}),
      }
      const { connectionId: savedId } = await installHttpGatewayShare(draft)
      finish({ saved: true, connectionId: savedId })
    } catch (err) {
      setError(recordAndSoftMessage(err, { tags: ['StudioHttpGatewayModal'] }))
      setBusy(false)
    }
  }, [
    pending,
    baseUrl,
    connectionId,
    label,
    bearer,
    headersJson,
    t,
    finish,
  ])

  if (!pending) return null

  return (
    <Modal
      className="decision-surface studio-http-gateway-modal"
      title={t('prompts.httpGateway.title')}
      confirmLabel={t('prompts.httpGateway.confirm')}
      busy={busy}
      confirmDisabled={busy}
      onCancel={() => finish({ saved: false, reason: 'cancel' })}
      onConfirm={() => void onConfirm()}
    >
      {pending.draft.hint ? (
        <p className="field-hint">
          {t('prompts.httpGateway.hint', { hint: pending.draft.hint })}
        </p>
      ) : null}
      <Field label={t('prompts.httpGateway.connectionId')}>
        <TextInput
          value={connectionId}
          onChange={(e) => setConnectionId(e.target.value)}
          autoComplete="off"
          disabled={busy}
        />
      </Field>
      <Field label={t('prompts.httpGateway.label')}>
        <TextInput
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          autoComplete="off"
          disabled={busy}
        />
      </Field>
      <Field label={t('prompts.httpGateway.baseUrl')}>
        <TextInput
          value={baseUrl}
          onChange={(e) => setBaseUrl(e.target.value)}
          autoComplete="off"
          disabled={busy}
        />
      </Field>
      <Field label={t('prompts.httpGateway.bearer')}>
        <TextInput
          type="password"
          value={bearer}
          onChange={(e) => setBearer(e.target.value)}
          autoComplete="off"
          disabled={busy}
        />
      </Field>
      <Field
        label={t('prompts.httpGateway.headers')}
        hint={t('prompts.httpGateway.headersHint')}
      >
        <TextArea
          value={headersJson}
          onChange={(e) => setHeadersJson(e.target.value)}
          rows={3}
          disabled={busy}
        />
      </Field>
      {error ? <p className="field-error">{error}</p> : null}
    </Modal>
  )
}
