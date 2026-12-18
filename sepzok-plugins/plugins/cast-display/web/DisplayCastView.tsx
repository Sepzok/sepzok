import { useEffect, useMemo, useRef, useState } from 'react'
import { isHostUiHot } from '../../../src/lib/hostUiLane.ts'
import { AppPickOverlay } from '../../../src/components/AppPickOverlay'
import { Field, TextInput } from '../../../src/components/Field'
import { SettingsActionRow } from '../../../src/components/SettingsActionRow'
import { SettingsGroup } from '../../../src/components/SettingsGroup'
import { SettingsGroupItem } from '../../../src/components/SettingsGroupItem'
import { SettingsSubPage } from '../../../src/components/SettingsSubPage'
import {
  createDisplayClient,
  createFetchDisplayRequest,
  type DisplayClient,
} from './displayCast/api.ts'
import {
  createLanDisplayRequest,
  resolveDisplayLanTransport,
  saveLanIncomingFile,
} from './displayCast/lan.ts'
import { normalizeDisplayCode } from './displayCast/codes.ts'
import {
  encodeDisplayLanCodeFromUrl,
  formatDisplayLanCode,
} from './displayCast/lanCode.ts'
import {
  beginDisplayCast,
  finishDisplayCast,
  type DisplayCastPath,
} from './displayCast/intent.ts'
import { recordAndKeepMessage } from '../../../src/lib/diagnostics/userFacingError.ts'
import { getCloudApiBase, getCloudSessionToken } from '../../../src/lib/cloud/index.ts'
import { buildDisplayPackageText } from './displayCast/storage.ts'
import {
  peekIncomingXferState,
  publishAppXfer,
  publishFileXfer,
  pullIncomingXfer,
} from './displayCast/sendXfer.ts'
import { XFER_MAX_BYTES } from './displayCast/xfer.ts'
import { getApp } from '../../../src/lib/db'
import { filterActiveApps } from '../../../src/lib/libraryOrg'
import { hostScanQr } from '../../../src/lib/runtime/hostQrScan.ts'
import { useT } from '../../../src/lib/i18n/react'
import type { PocketApp } from '../../../src/types'
import './DisplayCastView.css'
import { recordAndSoftMessage } from '../../../src/lib/diagnostics/userFacingError.ts'

type Step =
  | 'cloud-login'
  | 'cloud-scan'
  | 'lan-unavailable'
  | 'lan-wait-pc'
  | 'wait-approve'
  | 'hub'
  | 'pick-file'
  | 'casting'

type Props = {
  apps: PocketApp[]
  onBack: () => void
  onGoSettings: () => void
}

export function DisplayCastView({ apps, onBack, onGoSettings }: Props) {
  const t = useT()
  const fail = (err: unknown, fallback = '') =>
    recordAndKeepMessage(err, fallback, { kind: 'host', tags: ['display-cast'] })
  const intent = useMemo(() => beginDisplayCast(), [])
  const [step, setStep] = useState<Step>(
    intent.path === 'cloud' || intent.code ? 'cloud-scan' : 'lan-wait-pc',
  )
  const discoverUrl = useMemo(() => {
    const base = getCloudApiBase()?.replace(/\/$/, '')
    return base ? `${base}/v1/display` : ''
  }, [])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [manualCode, setManualCode] = useState(intent.code || '')
  const [matchCode, setMatchCode] = useState('')
  const [lanUrl, setLanUrl] = useState('')
  const [lanCode, setLanCode] = useState('')
  const [deskCode, setDeskCode] = useState('')
  const [lanReady, setLanReady] = useState(false)
  const [appName, setAppName] = useState('')
  const [pickAppOpen, setPickAppOpen] = useState(false)
  const [netProgress, setNetProgress] = useState<{
    role: 'send' | 'receive'
    ratio: number
  } | null>(null)
  const clientRef = useRef<DisplayClient | null>(null)
  const sessionRef = useRef<{
    path: DisplayCastPath
    code: string
    requestId?: string
    claimToken?: string
  } | null>(null)
  const seedAppIdRef = useRef(intent.seedAppId || '')
  const stopLanRef = useRef<(() => void) | null>(null)
  const lanGenRef = useRef(0)
  const heartbeatRef = useRef<number | null>(null)
  const incomingRef = useRef<number | null>(null)
  const incomingBusyRef = useRef(false)
  const sendingRef = useRef(false)
  const pollRef = useRef<number | null>(null)

  const castable = useMemo(() => filterActiveApps(apps), [apps])

  function clearTimers() {
    if (pollRef.current != null) window.clearInterval(pollRef.current)
    if (heartbeatRef.current != null) window.clearInterval(heartbeatRef.current)
    if (incomingRef.current != null) window.clearInterval(incomingRef.current)
    pollRef.current = null
    heartbeatRef.current = null
    incomingRef.current = null
  }

  useEffect(() => {
    return () => {
      clearTimers()
      void stopLanRef.current?.()
    }
  }, [])

  useEffect(() => {
    if (intent.path === 'cloud' || intent.code) void startCloud(intent.code)
    else void startLan()
    // intent consumed once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function stopLan() {
    lanGenRef.current += 1
    if (pollRef.current != null) window.clearInterval(pollRef.current)
    pollRef.current = null
    void stopLanRef.current?.()
    stopLanRef.current = null
    setLanUrl('')
    setLanCode('')
    setDeskCode('')
    setLanReady(false)
  }

  async function startCloud(preset?: string) {
    setError('')
    stopLan()
    const apiBase = getCloudApiBase()
    const token = getCloudSessionToken()
    if (!apiBase || !token) {
      setStep('cloud-login')
      return
    }
    clientRef.current = createDisplayClient(apiBase)
    sessionRef.current = { path: 'cloud', code: '' }
    if (preset) {
      const code = normalizeDisplayCode(preset)
      if (code) {
        await submitRequest(code)
        return
      }
    }
    setStep('cloud-scan')
  }

  async function startLan() {
    const gen = ++lanGenRef.current
    setError('')
    setBusy(true)
    try {
      const transport = resolveDisplayLanTransport()
      const ok = await transport.isAvailable()
      if (gen !== lanGenRef.current) return
      if (!ok) {
        setStep('lan-unavailable')
        return
      }
      const started = await transport.start()
      if (gen !== lanGenRef.current) {
        void transport.stop()
        return
      }
      stopLanRef.current = () => {
        void transport.stop()
      }
      clientRef.current = createDisplayClient(
        started.loopbackUrl,
        transport.kind === 'native-bridge'
          ? createLanDisplayRequest()
          : createFetchDisplayRequest(started.loopbackUrl),
      )
      sessionRef.current = { path: 'lan', code: '' }
      setLanUrl(started.lanUrl)
      setLanCode(encodeDisplayLanCodeFromUrl(started.lanUrl) || '')
      setLanReady(true)
      setStep('lan-wait-pc')
      try {
        const first = await transport.status()
        if (gen === lanGenRef.current) setDeskCode(first.deskCode || '')
      } catch (err) {
        if (gen === lanGenRef.current) {
          setError(recordAndSoftMessage(err, { tags: ['DisplayCastView'] }))
        }
      }
      pollRef.current = window.setInterval(() => {
        void (async () => {
          if (isHostUiHot()) return
          if (gen !== lanGenRef.current || sessionRef.current?.path !== 'lan') return
          try {
            const st = await transport.status()
            if (gen !== lanGenRef.current || sessionRef.current?.path !== 'lan') return
            setLanReady(st.listening === true)
            if (st.lanUrl) {
              setLanUrl(st.lanUrl)
              setLanCode(encodeDisplayLanCodeFromUrl(st.lanUrl) || '')
            }
            setDeskCode(st.deskCode || '')
            if (st.roomCode && sessionRef.current && !sessionRef.current.code) {
              await submitRequest(st.roomCode)
            }
          } catch (err) {
            if (gen !== lanGenRef.current) return
            setError(recordAndSoftMessage(err, { tags: ['DisplayCastView'] }))
          }
        })()
      }, 1500)
    } catch (err) {
      if (gen !== lanGenRef.current) return
      setError(fail(err))
      setStep('lan-unavailable')
    } finally {
      setBusy(false)
    }
  }

  async function submitRequest(code: string) {
    const client = clientRef.current
    if (!client) return
    setBusy(true)
    setError('')
    try {
      const out = await client.request(code)
      sessionRef.current = {
        path: sessionRef.current?.path || 'cloud',
        code,
        requestId: out.requestId,
      }
      setMatchCode(out.matchCode)
      setStep('wait-approve')
      if (pollRef.current != null) window.clearInterval(pollRef.current)
      pollRef.current = window.setInterval(() => {
        if (isHostUiHot()) return
        void pollRequest()
      }, 1200)
    } catch (err) {
      setError(fail(err))
    } finally {
      setBusy(false)
    }
  }

  async function pollRequest() {
    const client = clientRef.current
    const sess = sessionRef.current
    if (!client || !sess?.requestId) return
    try {
      const st = await client.getRequest(sess.requestId)
      if (st.status === 'approved' && st.claimToken) {
        sess.claimToken = st.claimToken
        if (pollRef.current != null) window.clearInterval(pollRef.current)
        pollRef.current = null
        startHeartbeat()
        const seed = seedAppIdRef.current
          ? castable.find((app) => app.id === seedAppIdRef.current)
          : null
        if (seed) {
          if (sess.path === 'lan') await sendApp(seed)
          else await uploadApp(seed)
        } else if (sess.path === 'lan') {
          setStep('hub')
        } else {
          setStep('hub')
          setPickAppOpen(true)
        }
      } else if (st.status === 'denied' || st.status === 'expired') {
        if (pollRef.current != null) window.clearInterval(pollRef.current)
        pollRef.current = null
        setError(
          fail(
            st.status === 'denied'
              ? t('display.cast.denied')
              : t('display.cast.expired'),
          ),
        )
        sess.requestId = undefined
        if (sess.path === 'lan' && sess.code) {
          await submitRequest(sess.code)
        } else {
          sess.code = ''
          setStep('cloud-scan')
        }
      }
    } catch (err) {
      setError(recordAndSoftMessage(err, { tags: ['DisplayCastView'] }))
    }
  }

  function startHeartbeat() {
    if (heartbeatRef.current != null) window.clearInterval(heartbeatRef.current)
    heartbeatRef.current = window.setInterval(() => {
      if (isHostUiHot()) return
      const client = clientRef.current
      const sess = sessionRef.current
      if (!client || !sess?.claimToken || !sess.code) return
      void client.heartbeat(sess.code, sess.claimToken).catch(() => undefined)
    }, 20_000)
    if (incomingRef.current != null) window.clearInterval(incomingRef.current)
    incomingRef.current = window.setInterval(() => {
      if (isHostUiHot()) return
      const sess = sessionRef.current
      if (sess?.path === 'lan') void takeIncoming()
    }, 800)
    if (sessionRef.current?.path === 'lan') {
      void takeIncoming()
    }
  }

  async function takeIncoming() {
    const client = clientRef.current
    const sess = sessionRef.current
    if (!client || !sess?.claimToken || !sess.code || sess.path !== 'lan') return
    if (incomingBusyRef.current) return
    incomingBusyRef.current = true
    try {
      const { offer, watch } = await peekIncomingXferState(client, {
        code: sess.code,
        claimToken: sess.claimToken,
      })
      if (watch && !sendingRef.current) {
        setNetProgress({ role: 'receive', ratio: watch.ratio })
      } else if (!offer && !sendingRef.current) {
        setNetProgress(null)
      }
      if (!offer) return
      if (offer.kind === 'file') {
        const saved = saveLanIncomingFile()
        if (saved?.ok && saved.fileName) {
          if (!sendingRef.current) setNetProgress(null)
          setError(
            t('display.cast.fileReceivedAt', {
              name: saved.fileName,
              where:
                saved.where === 'pictures'
                  ? t('display.cast.wherePictures')
                  : t('display.cast.whereDownloads'),
            }),
          )
          return
        }
      }
      const incoming = await pullIncomingXfer(client, {
        code: sess.code,
        claimToken: sess.claimToken,
        onProgress: (progress) => {
          if (!sendingRef.current) {
            setNetProgress({ role: 'receive', ratio: progress.ratio })
          }
        },
      })
      if (!incoming) {
        if (!sendingRef.current) setNetProgress(null)
        return
      }
      if (!sendingRef.current) setNetProgress(null)
      const copy = new ArrayBuffer(incoming.bytes.byteLength)
      new Uint8Array(copy).set(incoming.bytes)
      const blob = new Blob([copy], { type: 'application/octet-stream' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = incoming.fileName
      link.click()
      URL.revokeObjectURL(url)
      await client.ackXfer({
        code: sess.code,
        uploadId: incoming.uploadId,
        claimToken: sess.claimToken,
      })
      setError(t('display.cast.fileReceived', { name: incoming.fileName }))
    } catch (err) {
      if (!sendingRef.current) setNetProgress(null)
      setError(recordAndSoftMessage(err, { tags: ['DisplayCastView'] }))
    } finally {
      incomingBusyRef.current = false
    }
  }

  async function sendApp(listed: PocketApp) {
    const app = await getApp(listed.id)
    if (!app) {
      setError(fail(t('errors.home.appNotFound')))
      return
    }
    const client = clientRef.current
    const sess = sessionRef.current
    if (!client || !sess?.claimToken || !sess.code) {
      setError(fail(t('display.cast.needApprove')))
      return
    }
    if (sess.path !== 'lan') {
      await uploadApp(app)
      return
    }
    setBusy(true)
    sendingRef.current = true
    setError('')
    setNetProgress({ role: 'send', ratio: 0 })
    try {
      await publishAppXfer(client, {
        code: sess.code,
        claimToken: sess.claimToken,
        app,
        kind: 'cast',
        onProgress: (progress) => setNetProgress({ role: 'send', ratio: progress.ratio }),
      })
      setAppName(app.name)
      setNetProgress(null)
      setStep('casting')
    } catch (err) {
      setError(fail(err))
      setNetProgress(null)
    } finally {
      sendingRef.current = false
      setBusy(false)
    }
  }

  async function sendPickedFile(file: File) {
    const client = clientRef.current
    const sess = sessionRef.current
    if (!client || !sess?.claimToken || !sess.code) {
      setError(fail(t('display.cast.needApprove')))
      return
    }
    setBusy(true)
    sendingRef.current = true
    setError('')
    setNetProgress({ role: 'send', ratio: 0 })
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      if (bytes.byteLength > XFER_MAX_BYTES) {
        throw new Error(t('display.cast.fileTooLarge'))
      }
      await publishFileXfer(client, {
        code: sess.code,
        claimToken: sess.claimToken,
        fileName: file.name,
        bytes,
        onProgress: (progress) => setNetProgress({ role: 'send', ratio: progress.ratio }),
      })
      setNetProgress(null)
      setError(t('display.cast.fileSent'))
      setStep('hub')
    } catch (err) {
      setError(fail(err))
      setNetProgress(null)
    } finally {
      sendingRef.current = false
      setBusy(false)
    }
  }

  async function uploadApp(listed: PocketApp) {
    const app = await getApp(listed.id)
    if (!app) {
      setError(fail(t('errors.home.appNotFound')))
      return
    }
    const client = clientRef.current
    const sess = sessionRef.current
    if (!client || !sess?.claimToken || !sess.code) {
      setError(fail(t('display.cast.needApprove')))
      return
    }
    setBusy(true)
    sendingRef.current = true
    setError('')
    setNetProgress({ role: 'send', ratio: 0 })
    try {
      const packageText = await buildDisplayPackageText(app)
      const out = await client.putPackage({
        code: sess.code,
        claimToken: sess.claimToken,
        packageText,
        appName: app.name,
        onProgress: (progress) => setNetProgress({ role: 'send', ratio: progress.ratio }),
      })
      setAppName(out.appName || app.name)
      setNetProgress(null)
      setStep('casting')
    } catch (err) {
      setError(fail(err))
      setNetProgress(null)
    } finally {
      sendingRef.current = false
      setBusy(false)
    }
  }

  async function endSession() {
    const client = clientRef.current
    const sess = sessionRef.current
    if (client && sess?.claimToken && sess.code) {
      try {
        await client.release(sess.code, sess.claimToken)
      } catch {
        /* still leave */
      }
    }
    clearTimers()
    void stopLanRef.current?.()
    stopLanRef.current = null
    clientRef.current = null
    const path = sess?.path
    sessionRef.current = null
    setMatchCode('')
    setLanUrl('')
    setLanCode('')
    setDeskCode('')
    setLanReady(false)
    setAppName('')
    sendingRef.current = false
    setNetProgress(null)
    if (path === 'cloud') {
      setStep('cloud-scan')
      return
    }
    void startLan()
  }

  async function scan() {
    setError('')
    try {
      const result = await hostScanQr()
      if (result.cancelled) return
      const code = normalizeDisplayCode(result.rawValue || '')
      if (!code) {
        setError(fail(t('display.cast.badCode')))
        return
      }
      await submitRequest(code)
    } catch (err) {
      setError(fail(err))
    }
  }

  return (
    <div
      className="page settings-page display-cast"
    >
      <SettingsSubPage
        title={t('display.cast.title')}
        onBack={() => {
          void endSession().then(() => {
            finishDisplayCast()
            onBack()
          })
        }}
      >
      <div className="settings-stack display-cast-body">
      {error ? <p className="display-cast-error">{error}</p> : null}

      {step === 'cloud-login' ? (
        <SettingsGroup footer={t('display.cast.needLogin')}>
          <SettingsActionRow
            title={t('display.cast.goSettings')}
            onClick={onGoSettings}
          />
          <SettingsActionRow
            title={t('display.cast.back')}
            onClick={() => void startLan()}
          />
        </SettingsGroup>
      ) : null}

      {step === 'cloud-scan' ? (
        <SettingsGroup
          title={t('display.cast.group.connect')}
          hint={t('display.cast.cloudLead')}
        >
          <SettingsActionRow
            title={t('display.cast.scan')}
            disabled={busy}
            onClick={() => void scan()}
          />
          <Field label={t('display.cast.codeLabel')}>
            <TextInput
              value={manualCode}
              onChange={(ev) => setManualCode(ev.target.value)}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
            />
          </Field>
          <SettingsActionRow
            title={t('display.cast.connect')}
            disabled={busy}
            onClick={() => {
              const code = normalizeDisplayCode(manualCode)
              if (!code) {
                setError(fail(t('display.cast.badCode')))
                return
              }
              void submitRequest(code)
            }}
          />
        </SettingsGroup>
      ) : null}

      {step === 'lan-unavailable' ? (
        <SettingsGroup footer={t('display.cast.lanUnavailable')}>
          <SettingsActionRow
            title={t('display.cast.goOnline')}
            disabled={busy}
            onClick={() => void startCloud()}
          />
          <SettingsActionRow title={t('display.cast.back')} onClick={onBack} />
        </SettingsGroup>
      ) : null}

      {step === 'lan-wait-pc' ? (
        <SettingsGroup
          title={t('display.cast.group.lan')}
          hint={t('display.cast.lanLead')}
          footer={lanReady ? t('display.cast.lanReady') : t('display.cast.lanNotReady')}
        >
          {lanReady && lanCode ? (
            <SettingsGroupItem>
              <p className="settings-pref-label">{t('display.cast.codeLabel')}</p>
              <p className="display-cast-match">{formatDisplayLanCode(lanCode)}</p>
            </SettingsGroupItem>
          ) : null}
          {lanReady && deskCode ? (
            <SettingsGroupItem>
              <p className="settings-pref-label">{t('display.cast.deskCode')}</p>
              <p className="display-cast-match" aria-label={t('display.cast.deskCode')}>
                {deskCode}
              </p>
            </SettingsGroupItem>
          ) : null}
          <SettingsActionRow
            title={t('display.cast.copyCode')}
            disabled={!lanReady || (!lanCode && !lanUrl)}
            onClick={() =>
              void navigator.clipboard?.writeText(lanCode || lanUrl)
            }
          />
          {lanUrl || discoverUrl ? (
            <details className="settings-disclosure display-cast-addresses">
              <summary>{t('display.cast.addresses')}</summary>
              {lanUrl ? <p className="display-cast-url">{lanUrl}</p> : null}
              {discoverUrl ? (
                <p className="display-cast-url">{discoverUrl}</p>
              ) : null}
              {lanUrl ? (
                <SettingsActionRow
                  title={t('display.cast.copyUrl')}
                  onClick={() => void navigator.clipboard?.writeText(lanUrl)}
                />
              ) : null}
            </details>
          ) : null}
          <SettingsActionRow
            title={t('display.cast.goOnline')}
            disabled={busy}
            onClick={() => void startCloud()}
          />
        </SettingsGroup>
      ) : null}

      {step === 'wait-approve' ? (
        <SettingsGroup footer={t('display.cast.waitApprove')}>
          <SettingsGroupItem>
            <p className="display-cast-match">{matchCode}</p>
          </SettingsGroupItem>
        </SettingsGroup>
      ) : null}

      {step === 'hub' ? (
        <>
          <SettingsGroup footer={t('display.cast.hubLead')}>
            <SettingsActionRow
              title={t('display.cast.actionCast')}
              disabled={busy}
              onClick={() => setPickAppOpen(true)}
            />
            <SettingsActionRow
              title={t('display.cast.actionFiles')}
              disabled={busy}
              onClick={() => setStep('pick-file')}
            />
          </SettingsGroup>
          <SettingsGroup>
            <SettingsActionRow
              title={t('display.cast.end')}
              danger
              disabled={busy}
              onClick={() => void endSession()}
            />
          </SettingsGroup>
        </>
      ) : null}

      {step === 'pick-file' ? (
        <>
          <input
            id="display-cast-file"
            className="display-cast-file-hidden"
            type="file"
            disabled={busy}
            onChange={(ev) => {
              const file = ev.target.files?.[0]
              if (file) void sendPickedFile(file)
            }}
          />
          <SettingsGroup footer={t('display.cast.pickFile')}>
            <SettingsActionRow
              title={t('display.cast.chooseFile')}
              disabled={busy}
              onClick={() => document.getElementById('display-cast-file')?.click()}
            />
            <SettingsActionRow
              title={t('display.cast.back')}
              onClick={() => setStep('hub')}
            />
          </SettingsGroup>
        </>
      ) : null}

      {pickAppOpen ? (
        <AppPickOverlay
          title={t('display.cast.actionCast')}
          apps={castable}
          emptyTitle={t('display.cast.emptyLibrary')}
          hint={t('display.cast.pickApp')}
          busy={busy}
          onPick={([app]) => {
            if (!app) return
            setPickAppOpen(false)
            void sendApp(app)
          }}
          onCancel={() => setPickAppOpen(false)}
        />
      ) : null}

      {netProgress != null ? (
        <div
          className="display-cast-progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(netProgress.ratio * 100)}
          aria-label={t(
            netProgress.role === 'receive'
              ? 'display.cast.receiving'
              : 'display.cast.sending',
            {
              percent: String(Math.round(netProgress.ratio * 100)),
            },
          )}
        >
          <p className="settings-section-preview">
            {t(
              netProgress.role === 'receive'
                ? 'display.cast.receiving'
                : 'display.cast.sending',
              {
                percent: String(Math.round(netProgress.ratio * 100)),
              },
            )}
          </p>
          <div className="display-cast-progress-track">
            <div
              className="display-cast-progress-fill"
              style={{ width: `${Math.round(netProgress.ratio * 100)}%` }}
            />
          </div>
        </div>
      ) : null}

      {step === 'casting' ? (
        <>
          <SettingsGroup footer={t('display.cast.casting', { name: appName })}>
            <SettingsActionRow
              title={t('display.cast.swap')}
              disabled={busy}
              onClick={() =>
                sessionRef.current?.path === 'lan'
                  ? setStep('hub')
                  : setPickAppOpen(true)
              }
            />
          </SettingsGroup>
          <SettingsGroup>
            <SettingsActionRow
              title={t('display.cast.end')}
              danger
              disabled={busy}
              onClick={() => void endSession()}
            />
          </SettingsGroup>
        </>
      ) : null}
      </div>
      </SettingsSubPage>
    </div>
  )
}
