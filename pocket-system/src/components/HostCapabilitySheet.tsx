import { offersOfficialLogin } from '../lib/firstRun/aiGuidance.ts'
import { isByokShippingAllowed } from '../lib/cloud/byokUi.ts'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useT } from '../lib/i18n/react'
import { onDeviceEnginesOn, playerBootOn } from '../lib/capability/query.ts'
import { speechSetupOffer } from '../lib/cloud/preferOfficialCloud.ts'
import { formatOnDeviceModelMb } from '../lib/llm/ondevice/catalog.ts'
import {
  canUseOnDeviceLlm,
  listOnDeviceModelsFromNative,
  readOnDeviceRecommend,
} from '../lib/llm/ondevice/infer.ts'
import {
  loadOnDeviceLlmPrefs,
  ONDEVICE_LLM_CHANGE_EVENT,
} from '../lib/llm/ondevice/prefs.ts'
import {
  liveIntlLocaleHoldInput,
  shouldShowIntlSetup,
} from '../lib/intlSetup/gate.ts'
import {
  readInjectedDistribution,
  subscribeInjectedDistribution,
} from '../lib/intlSetup/watch.ts'
import {
  readLegalPromptVisible,
  subscribeLegalPromptVisible,
} from '../lib/legal/legalPromptVisibility.ts'
import {
  bindHostCapabilitySheet,
  closeHostCapabilitySheet,
  type CapabilitySheetFocus,
} from '../lib/ondevice/capabilitySheet.ts'
import {
  resolveDefaultOnDeviceStack,
} from '../lib/ondevice/defaultStack.ts'
import { canUseOnDeviceSetup } from '../lib/ondevice/setupState.ts'
import {
  formatModuleListDownloadLabel,
  moduleListDownloadStatus,
} from '../lib/ondevice/moduleListStatus.ts'
import { ensureOnDeviceMemoryManager } from '../lib/ondevice/memoryManager.ts'
import {
  bindHostSetupQueueNative,
  getHostSetupQueue,
  type SetupQueueJob,
  type SetupQueueSnapshot,
} from '../lib/ondevice/setupQueue.ts'
import { formatSpeechPackMb } from '../lib/speech/speechBridge.generated.ts'
import {
  loadSpeechOnDevicePrefs,
  SPEECH_ONDEVICE_CHANGE_EVENT,
} from '../lib/speech/speechBridge.generated.ts'
import { Button } from './Button'
import { Modal } from './Modal'
import { QuotaTopUpSheet } from './QuotaTopUpSheet'
import {
  PreferOfficialCloudChoice,
  preferCloudGateConfirmLabel,
} from './online-settings/PreferOfficialCloudChoice'
import { subscribePreferOfficialCloud } from '../lib/cloud/preferOfficialCloud.ts'
import { domesticPayAvailable } from '../lib/billing/domesticPay.ts'
import { openSubscribe } from '../lib/billing/subscribeEntry.ts'

export function HostCapabilitySheet({
  suppressed = false,
  onLogin,
  onOpenSettings,
  onOpenByok,
  onOpenMine,
  onOpenAccount,
}: {
  /** Settings / account already open — do not cover the sign-in form. */
  suppressed?: boolean
  onLogin: () => void
  onOpenSettings: () => void
  onOpenByok?: () => void
  onOpenMine?: () => void
  onOpenAccount?: () => void
}) {
  const goLogin = () => {
    ;(onOpenAccount || onLogin)()
  }
  const t = useT()
  const [open, setOpen] = useState(false)
  const [focus, setFocus] = useState<CapabilitySheetFocus>('asr')
  const [pointsOpen, setPointsOpen] = useState(false)
  const subscribeDirect = domesticPayAvailable()
  const [localReady, setLocalReady] = useState(
    () => onDeviceEnginesOn() && !playerBootOn() && canUseOnDeviceSetup(),
  )
  const localOk = localReady
  const recommend = useMemo(
    () =>
      canUseOnDeviceLlm()
        ? readOnDeviceRecommend()
        : { recommendedIds: [], totalRamMb: 0, abi: '', availMb: 0, available: false },
    [localReady],
  )
  const stack = useMemo(
    () =>
      resolveDefaultOnDeviceStack({
        abi: recommend.abi,
        totalRamMb: recommend.totalRamMb,
      }),
    [recommend],
  )
  const [installedSpeech, setInstalledSpeech] = useState(
    () => loadSpeechOnDevicePrefs().installedPackIds,
  )
  const [installedSlm, setInstalledSlm] = useState(
    () => loadOnDeviceLlmPrefs().installedModelIds,
  )
  const [snap, setSnap] = useState<SetupQueueSnapshot>(() => getHostSetupQueue().snapshot())
  const [routeTick, setRouteTick] = useState(0)
  // Do not stack under the privacy gate or the intl language card.
  const legalUp = useSyncExternalStore(
    subscribeLegalPromptVisible,
    readLegalPromptVisible,
    () => false,
  )
  // Re-read locale hold when the host injects distribution (language card appears).
  const distribution = useSyncExternalStore(
    subscribeInjectedDistribution,
    readInjectedDistribution,
    () => null,
  )
  void distribution
  const intlSetupUp = shouldShowIntlSetup(liveIntlLocaleHoldInput())
  const firstRunGateUp = legalUp || intlSetupUp || suppressed
  const firstRunGateUpRef = useRef(firstRunGateUp)
  firstRunGateUpRef.current = firstRunGateUp

  useEffect(() => {
    bindHostCapabilitySheet((next, nextFocus) => {
      if (next && firstRunGateUpRef.current) return
      setOpen(next)
      if (next) setFocus(nextFocus)
    })
    return () => bindHostCapabilitySheet(null)
  }, [])

  useEffect(() => {
    if (firstRunGateUp && open) setOpen(false)
  }, [firstRunGateUp, open])

  useEffect(() => {
    const refreshReady = () =>
      setLocalReady(
        onDeviceEnginesOn() && !playerBootOn() && canUseOnDeviceSetup(),
      )
    window.addEventListener(SPEECH_ONDEVICE_CHANGE_EVENT, refreshReady)
    window.addEventListener(ONDEVICE_LLM_CHANGE_EVENT, refreshReady)
    return () => {
      window.removeEventListener(SPEECH_ONDEVICE_CHANGE_EVENT, refreshReady)
      window.removeEventListener(ONDEVICE_LLM_CHANGE_EVENT, refreshReady)
    }
  }, [])

  useEffect(
    () =>
      subscribePreferOfficialCloud(() => {
        setRouteTick((n) => n + 1)
      }),
    [],
  )

  useEffect(() => {
    if (!open) return
    const stopMem = ensureOnDeviceMemoryManager()
    const unbind = bindHostSetupQueueNative()
    const unsub = getHostSetupQueue().subscribe((next) => {
      setSnap(next)
      setInstalledSpeech(loadSpeechOnDevicePrefs().installedPackIds)
      const native = listOnDeviceModelsFromNative()
      setInstalledSlm(native.length ? native : loadOnDeviceLlmPrefs().installedModelIds)
    })
    return () => {
      unsub()
      unbind()
      stopMem()
    }
  }, [open])

  if (!open || !stack) return null

  const rowJob = (kind: CapabilitySheetFocus): SetupQueueJob | null => {
    if (kind === 'asr') return { kind: 'speech', id: stack.asrId }
    if (kind === 'tts') return { kind: 'speech', id: stack.ttsId }
    if (!stack.slmId) return null
    return { kind: 'slm', id: stack.slmId }
  }

  const rowReady = (kind: CapabilitySheetFocus): boolean => {
    if (kind === 'asr') return installedSpeech.includes(stack.asrId)
    if (kind === 'tts') return installedSpeech.includes(stack.ttsId)
    return Boolean(stack.slmId && installedSlm.includes(stack.slmId))
  }

  const rowStatus = (kind: CapabilitySheetFocus): string => {
    const job = rowJob(kind)
    if (!job) return t('chrome.ondeviceSetup.itemDone')
    const row = snap.items.find((item) => item.id === job.id)
    if (row?.phase === 'error') return t('chrome.capabilitySheet.retry')
    if (rowReady(kind) && row?.phase !== 'loading') {
      return t('chrome.ondeviceSetup.itemDone')
    }
    const label = formatModuleListDownloadLabel(
      job.id,
      moduleListDownloadStatus(job.id, snap),
      {
        engine: t('chrome.ondeviceSetup.engineDownloading'),
        enginePct: (pct) =>
          t('chrome.ondeviceSetup.engineDownloadingPct', { pct: String(pct) }),
        model: t('chrome.ondeviceSetup.modelDownloading'),
        modelPct: (pct) =>
          t('chrome.ondeviceSetup.modelDownloadingPct', { pct: String(pct) }),
        waiting: t('chrome.ondeviceSetup.itemWaiting'),
        loading: t('chrome.ondeviceSetup.itemLoading'),
      },
    )
    if (label) return label
    if (!row) return t('chrome.capabilitySheet.enable')
    return t('chrome.ondeviceSetup.itemDone')
  }

  const enableRow = (kind: CapabilitySheetFocus) => {
    const job = rowJob(kind)
    if (!job || rowReady(kind)) return
    getHostSetupQueue().enqueue([job])
  }

  const slmMb = stack.slm ? formatOnDeviceModelMb(stack.slm.sizeBytes) : 0
  const offer = speechSetupOffer(localOk)

  const dismiss = () => {
    closeHostCapabilitySheet()
    setOpen(false)
  }

  if (offer === 'download') {
    return (
      <Modal
        className="decision-surface"
        title={t('chrome.capabilitySheet.titleDownload')}
        confirmLabel={t('chrome.capabilitySheet.close')}
        showCancel={false}
        lockCancelWhileBusy={false}
        onConfirm={dismiss}
        onCancel={dismiss}
        footerStart={
          <Button
            variant="ghost"
            onClick={() => {
              dismiss()
              onOpenSettings()
            }}
          >
            {t('chrome.capabilitySheet.openSettings')}
          </Button>
        }
      >
        <p>{t('chrome.capabilitySheet.bodyDownload')}</p>
        <ul className="setup-stack">
          {(
            [
              {
                kind: 'asr' as const,
                title: t('chrome.ondeviceSetup.asr'),
                detail: t('chrome.ondeviceSetup.sizeMb', {
                  mb: String(formatSpeechPackMb(stack.asr.bytes)),
                }),
              },
              {
                kind: 'tts' as const,
                title: t('chrome.ondeviceSetup.tts'),
                detail: t('chrome.ondeviceSetup.sizeMb', {
                  mb: String(formatSpeechPackMb(stack.tts.bytes)),
                }),
              },
              {
                kind: 'chat' as const,
                title: t('chrome.capabilitySheet.chat'),
                detail: stack.slm
                  ? `${t(stack.slm.titleKey)} · ${t('chrome.ondeviceSetup.sizeMb', { mb: String(slmMb) })}`
                  : '',
              },
            ] as const
          ).map((row) => (
            <li
              key={row.kind}
              className="setup-stack-item"
              data-focus={focus === row.kind ? '1' : '0'}
            >
              <div>
                <h3>{row.title}</h3>
                {row.detail ? <p>{row.detail}</p> : null}
              </div>
              <Button
                variant={rowReady(row.kind) ? 'ghost' : 'primary'}
                disabled={rowReady(row.kind)}
                onClick={() => enableRow(row.kind)}
              >
                {rowStatus(row.kind)}
              </Button>
            </li>
          ))}
        </ul>
        <p className="setup-stack-note">{t('chrome.capabilitySheet.changeModel')}</p>
      </Modal>
    )
  }

  // Route choice: do not force official login when own / mine is the pick.
  void routeTick
  if (!offersOfficialLogin() && !isByokShippingAllowed()) {
    return (
      <Modal title={t('chrome.capabilitySheet.title')} className="decision-surface"
        confirmLabel={t('chrome.capabilitySheet.close')} showCancel={false}
        onConfirm={dismiss} onCancel={dismiss}>
        <p>{t('chrome.channelGuide.unavailable')}</p>
      </Modal>
    )
  }
  const gate = preferCloudGateConfirmLabel(t)
  return (
    <Modal
      className="decision-surface"
      title={t('chrome.capabilitySheet.title')}
      confirmLabel={gate.label}
      cancelLabel={t('chrome.capabilitySheet.close')}
      lockCancelWhileBusy={false}
      onConfirm={() => {
        if (gate.kind === 'login') {
          dismiss()
          goLogin()
          return
        }
        if (gate.kind === 'byok') {
          dismiss()
          ;(onOpenByok || onOpenSettings)()
          return
        }
        dismiss()
      }}
      onCancel={dismiss}
    >
      <p>{t(offersOfficialLogin() ? 'settings.online.preferCloud.gateBody' : 'chrome.channelGuide.byokHelp')}</p>
      <PreferOfficialCloudChoice
        actions={{
          onLogin: () => {
            dismiss()
            goLogin()
          },
          onOpenPoints: () => setPointsOpen(true),
          onSubscribe: subscribeDirect
            ? () => {
                void openSubscribe()
              }
            : undefined,
          onOpenAccount: () => {
            dismiss()
            goLogin()
          },
          onOpenByok: () => {
            dismiss()
            ;(onOpenByok || onOpenSettings)()
          },
          onOpenMine: () => {
            dismiss()
            ;(onOpenMine || onOpenSettings)()
          },
          onOpenOnDevice: () => {
            dismiss()
            onOpenSettings()
          },
        }}
      />
      {pointsOpen ? (
        <QuotaTopUpSheet
          appId={null}
          lastSpend={null}
          onGoSettings={() => {
            setPointsOpen(false)
            dismiss()
            ;(onOpenAccount || onLogin)()
          }}
          onClose={() => setPointsOpen(false)}
        />
      ) : null}
    </Modal>
  )
}
