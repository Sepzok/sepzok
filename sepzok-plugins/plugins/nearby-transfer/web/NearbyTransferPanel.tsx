import { useEffect, useMemo, useRef, useState } from 'react'
import type { PocketApp } from '../../../src/types'
import { AppPickOverlay } from '../../../src/components/AppPickOverlay'
import { Button } from '../../../src/components/Button'
import { Field, TextInput } from '../../../src/components/Field'
import { Modal } from '../../../src/components/Modal'
import { SettingsActionRow } from '../../../src/components/SettingsActionRow'
import { SettingsGroup } from '../../../src/components/SettingsGroup'
import { installOrUpdateFromPackage } from '../../../src/lib/appsDedupe'
import { formatUserImportResultMessage } from '../../../src/lib/packageImportPolicy'
import {
  copyToClipboard,
  parsePackage,
} from '../../../src/lib/exportImport'
import { useT } from '../../../src/lib/i18n/react'
import { encodeJoinQrSvg } from '../../../src/lib/joinQr.ts'
import {
  cancelNearbyTransfer,
  fulfillNearbyPick,
  isNearbyTransferAvailable,
  joinNearbyReceive,
  listNearbyPeers,
  offerNearbyToPeer,
  pickNearbyApp,
  pickNearbyFiles,
  resolvePackageTransferTransport,
  respondNearbyOffer,
  startNearbyPick,
  startNearbyPresence,
  startNearbySend,
  startNearbySendFiles,
  stopNearbyPresence,
  subscribePackageTransferEvents,
  waitForAppPicked,
  waitForReceiveComplete,
  waitForSendComplete,
} from './packageTransfer/session'
import type {
  IncomingOfferPayload,
  NearbyPeer,
  NearbyPickApp,
  NearbyPickSource,
} from '../../../src/lib/transferTypes.ts'
import {
  catalogAppsFromList,
  peekJoinKind,
} from './packageTransfer/pickProtocol'
import { consumeNearbyReceiveIntent } from './packageTransfer/intent'
import { canHostScanQr, hostScanQr } from '../../../src/lib/runtime/hostQrScan'
import { recordAndSoftMessage } from '../../../src/lib/diagnostics/userFacingError.ts'

interface Props {
  apps: PocketApp[]
  onInstalled: () => Promise<void> | void
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
}

export function NearbyTransferPanel({
  apps,
  onInstalled,
  onMessage,
  onError,
}: Props) {
  const t = useT()
  const [available, setAvailable] = useState<boolean | null>(null)
  const [devHost, setDevHost] = useState(false)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [joinText, setJoinText] = useState('')
  const [peers, setPeers] = useState<NearbyPeer[]>([])
  const [incoming, setIncoming] = useState<IncomingOfferPayload | null>(null)
  const [pickCatalog, setPickCatalog] = useState<NearbyPickApp[] | null>(null)
  const [sendPickOpen, setSendPickOpen] = useState(false)
  const [sendModal, setSendModal] = useState<{
    joinText: string
    appName: string
    picking?: boolean
  } | null>(null)
  const [receiveOpen, setReceiveOpen] = useState(false)
  const [pendingInstall, setPendingInstall] = useState<{
    packageText: string
    fileName: string
  } | null>(null)
  const onErrorRef = useRef(onError)
  onErrorRef.current = onError
  const sendPickingRef = useRef(false)
  const beginReceiveWithTextRef = useRef<(text: string) => Promise<void>>(
    async () => {},
  )

  useEffect(() => {
    let cancelled = false
    const transport = resolvePackageTransferTransport()
    void isNearbyTransferAvailable(transport).then((ok) => {
      if (!cancelled) {
        setAvailable(ok)
        setDevHost(ok && transport.kind === 'dev-host')
      }
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (available !== true) return
    let cancelled = false
    void startNearbyPresence()
      .then(() => listNearbyPeers())
      .then((result) => {
        if (!cancelled) setPeers(result.peers ?? [])
      })
      .catch((err) => {
        if (!cancelled) {
          onErrorRef.current?.(recordAndSoftMessage(err, { tags: ['NearbyTransferPanel'] }))
        }
      })
    return () => {
      cancelled = true
      void stopNearbyPresence()
    }
  }, [available])

  useEffect(() => {
    return subscribePackageTransferEvents((ev) => {
      if (ev.event === 'peerFound') {
        setPeers((prev) => {
          const rest = prev.filter((p) => p.peerId !== ev.payload.peerId)
          return [...rest, ev.payload]
        })
      } else if (ev.event === 'peerLost') {
        setPeers((prev) => prev.filter((p) => p.peerId !== ev.payload.peerId))
      } else if (ev.event === 'incomingOffer') {
        setIncoming(ev.payload)
      } else if (ev.event === 'transferProgress') {
        const pct =
          ev.payload.totalBytes > 0
            ? Math.round((100 * ev.payload.bytes) / ev.payload.totalBytes)
            : 0
        setProgress(
          t(
            ev.payload.role === 'sender'
              ? 'settings.nearby.progress.sending'
              : 'settings.nearby.progress.receiving',
            {
              pct,
              bytes: ev.payload.bytes,
              total: ev.payload.totalBytes,
            },
          ),
        )
      } else if (ev.event === 'peerJoined') {
        setProgress(
          sendPickingRef.current
            ? t('settings.nearby.progress.waitingPick')
            : t('settings.nearby.progress.peerJoined'),
        )
      } else if (ev.event === 'catalog' && ev.payload.apps.length) {
        setPickCatalog(ev.payload.apps)
      }
    })
  }, [t])

  useEffect(() => {
    if (available !== true) return
    const seeded = consumeNearbyReceiveIntent()
    if (!seeded) return
    void beginReceiveWithTextRef.current(seeded)
  }, [available])

  const sendQrSvg = useMemo(
    () => (sendModal ? encodeJoinQrSvg(sendModal.joinText) : ''),
    [sendModal],
  )

  if (available === false) {
    return (
      <div className="settings-stack share-panel-body">
        <SettingsGroup footer={t('settings.nearby.unavailable')} />
      </div>
    )
  }

  if (available === null) {
    return (
      <div className="settings-stack share-panel-body">
        <SettingsGroup footer={t('settings.nearby.detecting')} />
      </div>
    )
  }

  const businessApps = apps.filter((a) => a.role !== 'home')

  const failTransfer = async (err: unknown) => {
    sendPickingRef.current = false
    setSendModal(null)
    setSendPickOpen(false)
    setPickCatalog(null)
    setProgress('')
    onError?.(recordAndSoftMessage(err, { tags: ['NearbyTransferPanel'] }))
    try {
      await cancelNearbyTransfer()
    } catch {
      /* ignore */
    }
  }

  const applyReceived = (
    received: Awaited<ReturnType<typeof waitForReceiveComplete>>,
  ) => {
    if (received.kind === 'file') {
      onMessage?.(
        t('settings.nearby.msg.fileSaved', { name: received.fileName }),
      )
      return
    }
    setPendingInstall({
      packageText: received.packageText,
      fileName: received.fileName,
    })
  }

  const openPickCatalog = (appsList: NearbyPickApp[]) => {
    setReceiveOpen(false)
    setJoinText('')
    setPickCatalog(appsList)
    setProgress(t('settings.nearby.progress.chooseApp'))
  }

  const beginLetThemChoose = async () => {
    setBusy(true)
    sendPickingRef.current = true
    setProgress(t('settings.nearby.progress.creating'))
    onError?.('')
    try {
      const picked = waitForAppPicked()
      const result = await startNearbyPick(apps)
      setSendModal({
        joinText: result.joinText,
        appName: t('settings.nearby.send.pickTitle'),
        picking: true,
      })
      setProgress(t('settings.nearby.progress.waitingPeer'))
      const pickedId = await picked
      const listed = catalogAppsFromList(apps).some((row) => row.id === pickedId)
      const app = apps.find((row) => row.id === pickedId)
      if (!listed || !app || app.role === 'home') {
        throw new Error(t('errors.transfer.pickUnknown'))
      }
      setProgress(t('settings.nearby.progress.sending', { pct: 0, bytes: 0, total: 0 }))
      const sent = waitForSendComplete()
      await fulfillNearbyPick(app)
      await sent
      sendPickingRef.current = false
      setSendModal(null)
      setProgress('')
      onMessage?.(t('settings.nearby.msg.pickSent'))
    } catch (err) {
      await failTransfer(err)
    } finally {
      sendPickingRef.current = false
      setBusy(false)
    }
  }

  const beginSend = async (app: PocketApp) => {
    setBusy(true)
    setProgress(t('settings.nearby.progress.creating'))
    onError?.('')
    try {
      const result = await startNearbySend(app)
      setSendModal({ joinText: result.joinText, appName: app.name })
      setProgress(t('settings.nearby.progress.waitingPeer'))
      await waitForSendComplete()
      setSendModal(null)
      setProgress('')
      onMessage?.(t('settings.nearby.msg.sent', { name: app.name }))
    } catch (err) {
      await failTransfer(err)
    } finally {
      setBusy(false)
    }
  }

  const beginSendFiles = async (source: NearbyPickSource) => {
    onError?.('')
    let items: Awaited<ReturnType<typeof pickNearbyFiles>>
    try {
      items = await pickNearbyFiles(source)
    } catch (err) {
      onError?.(recordAndSoftMessage(err, { tags: ['NearbyTransferPanel'] }))
      return
    }
    if (!items.length) return
    setBusy(true)
    setProgress(t('settings.nearby.progress.creating'))
    try {
      const result = await startNearbySendFiles(items)
      const label =
        items.length === 1
          ? items[0]!.fileName
          : t('settings.nearby.send.files')
      setSendModal({ joinText: result.joinText, appName: label })
      setProgress(t('settings.nearby.progress.waitingPeer'))
      await waitForSendComplete()
      setSendModal(null)
      setProgress('')
      onMessage?.(t('settings.nearby.msg.filesSent'))
    } catch (err) {
      await failTransfer(err)
    } finally {
      setBusy(false)
    }
  }

  const beginReceiveWithText = async (text: string) => {
    setBusy(true)
    setProgress(t('settings.nearby.progress.joining'))
    onError?.('')
    try {
      const pending =
        peekJoinKind(text) === 'pick' ? null : waitForReceiveComplete()
      const joined = await joinNearbyReceive(text)
      if (joined.kind === 'pick' || joined.apps.length > 0) {
        openPickCatalog(joined.apps)
        return
      }
      setProgress(t('settings.nearby.progress.receivingFile'))
      const received = pending ? await pending : await waitForReceiveComplete()
      setReceiveOpen(false)
      setJoinText('')
      setProgress('')
      applyReceived(received)
    } catch (err) {
      await failTransfer(err)
    } finally {
      setBusy(false)
    }
  }
  beginReceiveWithTextRef.current = beginReceiveWithText

  const beginScanReceive = async () => {
    onError?.('')
    try {
      const scanned = await hostScanQr()
      if (scanned.cancelled || !scanned.rawValue) return
      setJoinText(scanned.rawValue)
      await beginReceiveWithText(scanned.rawValue)
    } catch (err) {
      onError?.(recordAndSoftMessage(err, { tags: ['NearbyTransferPanel'] }))
    }
  }

  const offerTo = async (peer: NearbyPeer) => {
    if (!sendModal) {
      onError?.(t('settings.nearby.peers.pickFirst'))
      return
    }
    setProgress(t('settings.nearby.progress.offering'))
    onError?.('')
    try {
      await offerNearbyToPeer(peer.peerId)
    } catch (err) {
      onError?.(recordAndSoftMessage(err, { tags: ['NearbyTransferPanel'] }))
    }
  }

  const acceptIncoming = async () => {
    if (!incoming) return
    setBusy(true)
    onError?.('')
    try {
      const pending =
        incoming.kind === 'pick' ? null : waitForReceiveComplete()
      const accepted = await respondNearbyOffer({
        transferId: incoming.transferId,
        accept: true,
      })
      setIncoming(null)
      if (accepted.kind === 'pick' || accepted.apps.length > 0) {
        openPickCatalog(accepted.apps)
        return
      }
      setProgress(t('settings.nearby.progress.receivingFile'))
      const received = pending
        ? await pending
        : await waitForReceiveComplete()
      setProgress('')
      applyReceived(received)
    } catch (err) {
      await failTransfer(err)
    } finally {
      setBusy(false)
    }
  }

  const declineIncoming = async () => {
    if (!incoming) return
    try {
      await respondNearbyOffer({
        transferId: incoming.transferId,
        accept: false,
      })
    } catch (err) {
      onError?.(recordAndSoftMessage(err, { tags: ['NearbyTransferPanel'] }))
    } finally {
      setIncoming(null)
    }
  }

  const confirmPick = async (id: string) => {
    setBusy(true)
    onError?.('')
    try {
      await pickNearbyApp(id)
      setPickCatalog(null)
      setProgress(t('settings.nearby.progress.receivingFile'))
      const received = await waitForReceiveComplete()
      setProgress('')
      applyReceived(received)
    } catch (err) {
      await failTransfer(err)
    } finally {
      setBusy(false)
    }
  }

  const confirmInstall = async () => {
    if (!pendingInstall) return
    setBusy(true)
    try {
      const pkg = parsePackage(pendingInstall.packageText)
      const { app, skipped } = await installOrUpdateFromPackage(pkg)
      await onInstalled()
      setPendingInstall(null)
      onMessage?.(formatUserImportResultMessage(app.name, skipped))
    } catch (err) {
      onError?.(recordAndSoftMessage(err, { tags: ['NearbyTransferPanel'] }))
    } finally {
      setBusy(false)
    }
  }

  const peerList = (canOffer: boolean) => (
    <SettingsGroup
      title={t('settings.nearby.peers.title')}
      footer={
        peers.length === 0 ? t('settings.nearby.peers.empty') : undefined
      }
    >
      {peers.map((peer) => (
        <SettingsActionRow
          key={peer.peerId}
          title={t('settings.nearby.peers.offer', { name: peer.name })}
          disabled={!canOffer}
          onClick={() => void offerTo(peer)}
        />
      ))}
    </SettingsGroup>
  )

  return (
    <div className="settings-stack share-panel-body">
      <SettingsGroup
        title={t('settings.nearby.send')}
        hint={
          <>
            {t(devHost ? 'settings.nearby.hintDev' : 'settings.nearby.hint')}
            {t('settings.nearby.unverifiedHint')}
          </>
        }
        footer={
          progress || businessApps.length === 0 ? (
            <>
              {businessApps.length === 0 ? (
                <p>
                  {t(devHost ? 'settings.nearby.noAppsDev' : 'settings.nearby.noApps')}
                </p>
              ) : null}
              {progress ? <p>{progress}</p> : null}
            </>
          ) : undefined
        }
      >
        <SettingsActionRow
          title={t('settings.nearby.send.album')}
          disabled={busy}
          onClick={() => void beginSendFiles('album')}
        />
        <SettingsActionRow
          title={t('settings.nearby.send.files')}
          disabled={busy}
          onClick={() => void beginSendFiles('files')}
        />
        <SettingsActionRow
          title={t('settings.nearby.send.app')}
          disabled={busy || businessApps.length === 0}
          onClick={() => {
            setSendPickOpen(true)
            onError?.('')
          }}
        />
        <SettingsActionRow
          title={t('settings.nearby.send.letThemChoose')}
          disabled={busy || businessApps.length === 0}
          onClick={() => void beginLetThemChoose()}
        />
      </SettingsGroup>
      <SettingsGroup>
        <SettingsActionRow
          title={t('settings.nearby.receive')}
          disabled={busy}
          onClick={() => {
            setReceiveOpen(true)
            onError?.('')
          }}
        />
      </SettingsGroup>

      {devHost ? null : peerList(!busy)}

      {sendModal ? (
        <Modal
          title={t('settings.nearby.send.title', { name: sendModal.appName })}
          busy={busy}
          lockCancelWhileBusy={false}
          confirmLabel={t('settings.nearby.send.copyJoin')}
          cancelLabel={t('settings.nearby.send.cancel')}
          onCancel={() => {
            sendPickingRef.current = false
            void cancelNearbyTransfer().finally(() => {
              setSendModal(null)
              setBusy(false)
              setProgress('')
            })
          }}
          onConfirm={() =>
            void copyToClipboard(sendModal.joinText).then(() =>
              onMessage?.(t('settings.nearby.msg.copiedJoin')),
            )
          }
        >
          <p>
            {t(
              sendModal.picking
                ? 'settings.nearby.send.pickBody'
                : devHost
                  ? 'settings.nearby.send.bodyDev'
                  : 'settings.nearby.send.body',
            )}
          </p>
          {sendQrSvg ? (
            <div
              className="nearby-qr-wrap"
              aria-label={t('settings.nearby.send.qrAria')}
              dangerouslySetInnerHTML={{ __html: sendQrSvg }}
            />
          ) : null}
          {devHost ? null : peerList(true)}
          <Field label={t('settings.nearby.joinLabel')}>
            <TextInput
              value={sendModal.joinText}
              readOnly
              aria-label={t('settings.nearby.joinAria')}
            />
          </Field>
          {progress ? <p>{progress}</p> : null}
        </Modal>
      ) : null}

      {receiveOpen ? (
        <Modal
          title={t('settings.nearby.receive.title')}
          busy={busy}
          confirmLabel={t('settings.nearby.receive.start')}
          onCancel={() => {
            if (busy) {
              void cancelNearbyTransfer()
            }
            setReceiveOpen(false)
          }}
          onConfirm={() => void beginReceiveWithText(joinText)}
          actions={
            canHostScanQr() ? (
              <Button
                size="sm"
                disabled={busy}
                onClick={() => void beginScanReceive()}
              >
                {t('settings.nearby.receive.scan')}
              </Button>
            ) : null
          }
        >
          <p className="settings-section-preview">
            {t('settings.nearby.receive.hint')}
          </p>
          <Field label={t('settings.nearby.joinLabel')}>
            <TextInput
              value={joinText}
              onChange={(e) => setJoinText(e.target.value)}
              placeholder={t('settings.nearby.receive.placeholder')}
              autoFocus
              aria-label={t('settings.nearby.joinAria')}
            />
          </Field>
          {progress ? <p>{progress}</p> : null}
        </Modal>
      ) : null}

      {incoming ? (
        <Modal
          title={t('settings.nearby.offer.title', {
            name: incoming.senderName,
          })}
          busy={busy}
          confirmLabel={t('settings.nearby.offer.accept')}
          cancelLabel={t('settings.nearby.offer.decline')}
          onCancel={() => void declineIncoming()}
          onConfirm={() => void acceptIncoming()}
        >
          <p>
            {incoming.kind === 'pick'
              ? t('settings.nearby.offer.bodyPick', {
                  name: incoming.senderName,
                })
              : t('settings.nearby.offer.body', {
                  name: incoming.senderName,
                  kind:
                    incoming.kind === 'pocket-app'
                      ? t('settings.nearby.offer.kind.app')
                      : t('settings.nearby.offer.kind.file'),
                })}
          </p>
        </Modal>
      ) : null}

      {sendPickOpen ? (
        <AppPickOverlay
          title={t('settings.nearby.send.app')}
          apps={businessApps}
          emptyTitle={t('settings.nearby.noApps')}
          onPick={([app]) => {
            if (!app) return
            setSendPickOpen(false)
            void beginSend(app)
          }}
          onCancel={() => setSendPickOpen(false)}
        />
      ) : null}

      {pickCatalog ? (
        <AppPickOverlay
          title={t('settings.nearby.pick.theirApps')}
          apps={pickCatalog.map((app) => ({
            id: app.id,
            name: app.name,
            subtitle: app.version,
          }))}
          emptyTitle={t('settings.nearby.pick.empty')}
          hint={t('settings.nearby.pick.choose')}
          busy={busy}
          lockCancelWhileBusy={false}
          cancelLabel={t('settings.nearby.send.cancel')}
          onPick={([app]) => {
            if (!app) return
            void confirmPick(app.id)
          }}
          onCancel={() => {
            void cancelNearbyTransfer().finally(() => {
              setPickCatalog(null)
              setBusy(false)
              setProgress('')
            })
          }}
        />
      ) : null}

      {pendingInstall ? (
        <Modal
          title={t('settings.nearby.install.title')}
          busy={busy}
          confirmLabel={t('settings.nearby.install.confirm')}
          onCancel={() => setPendingInstall(null)}
          onConfirm={() => void confirmInstall()}
        >
          <p>
            {t('settings.nearby.install.body', {
              fileName: pendingInstall.fileName,
            })}
            {t('settings.nearby.unverifiedHint')}
          </p>
        </Modal>
      ) : null}
    </div>
  )
}
