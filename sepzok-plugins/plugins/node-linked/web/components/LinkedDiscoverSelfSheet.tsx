import { useMemo, useRef, useState } from 'react'
import { SettingsActionRow } from '../../../../src/components/SettingsActionRow'
import { useT } from '../../../../src/lib/i18n/react'
import { buildLocalMineDevicePairText, ensureLocalMineDevice, getMineDevice, loadMineDevicesStore } from '../../../../src/lib/mineBridge.ts'
import { pickFriendlyDeviceName } from '../../../../src/lib/replicaBridge.ts'
import { encodeJoinQrSvg } from '../../../../src/lib/joinQr.ts'
import { useLinkedSheetScrollOverflow } from '../../../../src/lib/ui/useLinkedSheetScrollOverflow.ts'

type Props = {
  onClose: () => void
  /** Nearby short code shown as this device's id. */
  shortCode?: string
  /** Live replica origin / anonymous id so the QR can reach this host. */
  replicaOrigin?: string
  anonymousId?: string
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
}

/**
 * 「发现我 / 让对方扫我」：本机短码 + 二维码 + 复制。
 * 蓝牙/局域网与露出由宿主在 sheet 打开期间自动处理，本页不放开关。
 */
export function LinkedDiscoverSelfSheet({
  onClose,
  shortCode = '',
  replicaOrigin,
  anonymousId,
  onMessage,
  onError,
}: Props) {
  const t = useT()
  const scrollRef = useRef<HTMLDivElement | null>(null)
  useLinkedSheetScrollOverflow(scrollRef)
  const [localId] = useState(() => {
    ensureLocalMineDevice()
    return loadMineDevicesStore().localDeviceId
  })
  const localName = useMemo(() => {
    const local = getMineDevice(localId)
    return (
      pickFriendlyDeviceName({
        candidates: [local?.name],
        rejectIds: [localId, local?.anonymousId, local?.origin],
        skipShortCode: true,
        fallback: t('chrome.discover.thisDevice'),
      }) || t('chrome.discover.thisDevice')
    )
  }, [localId, t])

  const pairText = useMemo(() => {
    if (!localId) return ''
    try {
      const local = getMineDevice(localId)
      return buildLocalMineDevicePairText({
        deviceId: localId,
        suggestedName: localName,
        origin: (replicaOrigin || local?.origin || '').trim() || undefined,
        anonymousId:
          (anonymousId || local?.anonymousId || '').trim() || undefined,
      })
    } catch {
      return ''
    }
  }, [anonymousId, localId, localName, replicaOrigin])

  const qrSvg = useMemo(
    () => (pairText ? encodeJoinQrSvg(pairText) : ''),
    [pairText],
  )

  const displayCode = (shortCode || '').trim() || '----'

  return (
    <div
      className="linked-home-sheet"
      data-testid="linked-discover-self-sheet"
      role="dialog"
      aria-label={t('chrome.home.discoverSelf')}
    >
      <button
        type="button"
        className="linked-home-sheet-backdrop"
        aria-label={t('chrome.common.close')}
        onClick={onClose}
      />
      <div className="linked-home-sheet-panel linked-home-sheet-panel--discover">
        <div className="linked-home-sheet-head">
          <h2 className="linked-home-sheet-title">
            {t('chrome.home.discoverSelf')}
          </h2>
          <button
            type="button"
            className="linked-home-sheet-close"
            data-testid="linked-discover-self-close"
            onClick={onClose}
          >
            {t('chrome.common.close')}
          </button>
        </div>
        <div className="linked-home-sheet-body">
          <div
            className="linked-home-sheet-scroll"
            data-testid="linked-discover-self-scroll"
            ref={scrollRef}
          >
            <div className="linked-home-sheet-scroll-inner">
              <p
                className="linked-home-sheet-open-hint"
                data-testid="linked-discover-self-open-hint"
              >
                {t('chrome.home.connectSheetOpenHint')}
              </p>
              <section
                className="linked-home-sheet-local-main"
                aria-label={t('library.runStore.thisDevice')}
              >
                <p className="linked-home-sheet-local-label">
                  {t('library.runStore.thisDevice')}
                </p>
                <p
                  className="linked-home-sheet-local-code"
                  data-testid="linked-discover-self-id"
                >
                  {displayCode}
                </p>
              </section>
              <section
                className="linked-home-sheet-block linked-home-sheet-block--qr"
                aria-label={t('chrome.home.discoverSelfHint')}
              >
                {qrSvg ? (
                  <div
                    className="mine-devices-pair-qr linked-discover-self-qr"
                    data-testid="linked-discover-self-qr"
                    title={t('chrome.home.discoverSelfHint')}
                    // eslint-disable-next-line react/no-danger -- host-generated QR SVG
                    dangerouslySetInnerHTML={{ __html: qrSvg }}
                  />
                ) : null}
              </section>
              <section className="linked-home-sheet-block linked-home-sheet-block--start">
                <SettingsActionRow
                  testId="linked-discover-self-copy"
                  title={t('settings.mineDevices.pairCopy')}
                  onClick={async () => {
                    if (!pairText) return
                    try {
                      await navigator.clipboard.writeText(pairText)
                      onMessage?.(t('settings.mineDevices.pairCopied'))
                    } catch (err) {
                      onError?.(
                        err instanceof Error ? err.message : String(err),
                      )
                    }
                  }}
                />
              </section>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
