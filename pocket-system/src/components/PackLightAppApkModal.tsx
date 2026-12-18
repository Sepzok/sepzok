import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from './Button'
import { Modal } from './Modal'
import { officialNetworkAllowed } from '../lib/cloud/officialNetwork.ts'
import { getApp } from '../lib/db'
import { recordAndSoftMessage } from '../lib/diagnostics/userFacingError'
import { useT } from '../lib/i18n/react'
import { revealAppOnLauncher } from '../lib/libraryOrg'
import { encodeJoinQrSvg } from '../lib/joinQr.ts'
import {
  classifyPlayerCapabilities,
  formatPlayerFitLabels,
  playerFitBlockedRequests,
  playerFitWorksRequests,
} from '../lib/player/capabilityFit.ts'
import {
  downloadPackedApk,
  installPackedApk,
  packLightAppApk,
  sharePackedApk,
  type PackApkResult,
} from '../lib/player/packApk.ts'
import type { PocketApp } from '../types'

export function PackLightAppApkModal({
  app,
  onClose,
  onError,
  onDelivered,
  onInstalled,
}: {
  app: PocketApp | null
  onClose: () => void
  onError: (message: string) => void
  onDelivered?: (app: PocketApp) => void
  onInstalled?: () => void
}) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<PackApkResult | null>(null)
  const [error, setError] = useState('')
  const [checkin, setCheckin] = useState(false)
  const [fitApp, setFitApp] = useState<PocketApp | null>(app)
  const appId = app?.id ?? ''
  const appName = app?.name ?? ''
  const fitSource = fitApp ?? app
  const fitReport = fitSource
    ? classifyPlayerCapabilities(fitSource)
    : { local: [], needsSetup: [], unavailable: [] }
  const cloudLogin = officialNetworkAllowed()
  const fitWorks = formatPlayerFitLabels(
    playerFitWorksRequests(fitReport, cloudLogin),
    t,
  )
  const fitNeedsSetup = formatPlayerFitLabels(fitReport.needsSetup, t)
  const fitBlocked = formatPlayerFitLabels(
    playerFitBlockedRequests(fitReport, cloudLogin),
    t,
  )
  const listSep = t('prompts.capabilityGrant.capSeparator')
  const onDeliveredRef = useRef(onDelivered)
  onDeliveredRef.current = onDelivered
  const onInstalledRef = useRef(onInstalled)
  onInstalledRef.current = onInstalled
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const desktop = Boolean(result?.downloadPath)
  const qrSvg = useMemo(
    () => (result?.installUrl ? encodeJoinQrSvg(result.installUrl) : ''),
    [result?.installUrl],
  )

  const launchInstall = (path: string) => {
    try {
      installPackedApk(path)
      setCheckin(true)
    } catch (err) {
      onError(recordAndSoftMessage(err, { kind: 'host', tags: ['pack-installer'] }))
    }
  }

  useEffect(() => {
    if (!appId) {
      setBusy(false)
      setResult(null)
      setError('')
      setCheckin(false)
      return
    }
    let cancelled = false
    setBusy(true)
    setResult(null)
    setError('')
    setCheckin(false)
    setFitApp(app)
    void (async () => {
      try {
        const full = await getApp(appId)
        if (!full) throw new Error(t('errors.home.appNotFound'))
        if (!cancelled) setFitApp(full)
        const packed = await packLightAppApk(full)
        const revealed = await revealAppOnLauncher(appId)
        if (revealed) onDeliveredRef.current?.(revealed)
        if (cancelled) return
        setResult(packed)
      } catch (err) {
        if (!cancelled) {
          setError(
            recordAndSoftMessage(err, { kind: 'host', tags: ['pack-installer'] }),
          )
        }
      } finally {
        if (!cancelled) setBusy(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [appId, t])

  if (!app) return null

  if (checkin && result && !desktop) {
    return (
      <Modal
        className="pack-installer-checkin-modal"
        title={t('library.apps.packApk.checkin.title')}
        confirmLabel={t('library.apps.packApk.checkin.done')}
        cancelLabel={t('library.apps.packApk.checkin.later')}
        actions={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                try {
                  sharePackedApk(result.path)
                } catch (err) {
                  onError(
                    recordAndSoftMessage(err, { kind: 'host', tags: ['pack-installer'] }),
                  )
                }
              }}
            >
              {t('library.apps.packApk.share')}
            </Button>
            <Button variant="ghost" onClick={() => launchInstall(result.path)}>
              {t('library.apps.packApk.checkin.retry')}
            </Button>
          </>
        }
        onCancel={() => onCloseRef.current()}
        onConfirm={() => {
          onInstalledRef.current?.()
          onCloseRef.current()
        }}
      >
        <p>{t('library.apps.packApk.checkin.body', { name: appName })}</p>
      </Modal>
    )
  }

  return (
    <Modal
      title={t('library.apps.packApk.title')}
      confirmLabel={
        desktop ? t('library.apps.packApk.save') : t('library.apps.packApk.share')
      }
      cancelLabel={t('chrome.common.cancel')}
      busy={busy}
      actions={
        result && !desktop ? (
          <Button variant="ghost" onClick={() => launchInstall(result.path)}>
            {t('library.apps.packApk.install')}
          </Button>
        ) : null
      }
      onCancel={() => {
        if (busy) return
        onClose()
      }}
      onConfirm={
        result
          ? () => {
              try {
                if (desktop && result.downloadPath) {
                  downloadPackedApk(result.downloadPath, result.fileName)
                  return
                }
                sharePackedApk(result.path)
              } catch (err) {
                onError(
                  recordAndSoftMessage(err, { kind: 'host', tags: ['pack-installer'] }),
                )
              }
            }
          : undefined
      }
    >
      {busy ? (
        <p>{t('library.apps.packApk.working')}</p>
      ) : error ? (
        <p>{error}</p>
      ) : desktop && result ? (
        <>
          <p>
            {result.installUrl
              ? t('library.apps.packApk.bodyDesktop', { name: appName })
              : t('library.apps.packApk.bodyDesktopSave', { name: appName })}
          </p>
          {qrSvg ? (
            <div
              className="nearby-qr-wrap"
              aria-label={t('library.apps.packApk.qrAria')}
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
          ) : null}
        </>
      ) : (
        <p>{t('library.apps.packApk.body', { name: appName })}</p>
      )}
      {fitWorks.length ? (
        <p>{t('library.apps.packApk.fit.works', { list: fitWorks.join(listSep) })}</p>
      ) : null}
      {fitNeedsSetup.length ? (
        <p>
          {t('library.apps.packApk.fit.needsSetup', {
            list: fitNeedsSetup.join(listSep),
          })}
        </p>
      ) : null}
      {fitBlocked.length ? (
        <p>
          {t('library.apps.packApk.fit.blocked', { list: fitBlocked.join(listSep) })}
        </p>
      ) : null}
    </Modal>
  )
}
