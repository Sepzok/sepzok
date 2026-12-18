import { useCallback, useEffect, useState } from 'react'
import { recordAndSoftMessage } from '../lib/diagnostics/userFacingError'
import { listApps, getApp } from '../lib/db'
import { isHostUiHot } from '../lib/hostUiLane.ts'
import { useT } from '../lib/i18n/react'
import {
  listKeyboardEligibleApps,
  mergeKeyboardSettingsRows,
  selectKeyboardApp,
} from '../lib/speech/acceptKeyboard.ts'
import {
  canUseSpeechImeHost,
  openSpeechImeSettings,
  readSpeechImeStatus,
  setCurrentSpeechImeKeyboard,
  SPEECH_IME_BUILTIN_ID,
  SPEECH_IME_QWERTY_ID,
  showSpeechImePicker,
  syncSpeechImePrefs,
  unclaimSpeechImeKeyboard,
  unavailableSpeechImeSnapshot,
  type SpeechImeSnapshot,
} from '../lib/speech/speechBridge.generated.ts'
import type { PocketApp } from '../types.ts'
import { SettingsActionRow } from './SettingsActionRow'
import { SettingsChoiceRow } from './SettingsChoiceRow'
import { SettingsGroup } from './SettingsGroup'
import { SettingsGroupItem } from './SettingsGroupItem'
import { SettingsPendingRow } from './SettingsPendingRow'
import { SettingsToggleRow } from './SettingsToggleRow'

function readKeyboardSnapshot(): { snap: SpeechImeSnapshot; hydrated: boolean } {
  if (!canUseSpeechImeHost()) {
    return { snap: unavailableSpeechImeSnapshot(), hydrated: false }
  }
  try {
    return { snap: readSpeechImeStatus(), hydrated: true }
  } catch {
    return { snap: unavailableSpeechImeSnapshot(), hydrated: false }
  }
}

export function KeyboardSettingsSection({
  onOpenSpeech,
}: {
  onOpenSpeech?: () => void
}) {
  const t = useT()
  const available = canUseSpeechImeHost()
  const [boot] = useState(readKeyboardSnapshot)
  const [snap, setSnap] = useState(boot.snap)
  const [eligible, setEligible] = useState<PocketApp[] | null>(null)
  const [error, setError] = useState('')
  const [hydrated, setHydrated] = useState(boot.hydrated)

  const refresh = useCallback(() => {
    if (!canUseSpeechImeHost()) return
    try {
      setSnap(readSpeechImeStatus())
      setError('')
      setHydrated(true)
    } catch (err) {
      if (!hydrated) {
        setError(recordAndSoftMessage(err, { tags: ['KeyboardSettingsSection'] }))
      }
    }
    void listApps()
      .then((apps) => setEligible(listKeyboardEligibleApps(apps)))
      .catch(() => {
        // Keep the last eligible list; claimed rows still come from snap.
      })
  }, [hydrated, t])

  useEffect(() => {
    refresh()
    if (!available) return
    const id = window.setInterval(() => {
      if (isHostUiHot()) return
      refresh()
    }, 2000)
    return () => window.clearInterval(id)
  }, [available, refresh])

  if (!available) {
    return (
      <div className="settings-stack">
        <SettingsGroup title={t('settings.keyboard.title')} footer={t('settings.keyboard.hint')}>
          <SettingsGroupItem>
            <div className="settings-status-block">
              <p className="settings-section-preview">{t('settings.keyboard.androidOnly')}</p>
            </div>
          </SettingsGroupItem>
        </SettingsGroup>
      </div>
    )
  }

  const needsSpeech =
    !snap.asrReady || !snap.engineInstalled || !snap.micGranted
  const status = !snap.asrReady
    ? t('settings.keyboard.needPack')
    : !snap.engineInstalled
      ? t('settings.keyboard.needEngine')
      : !snap.micGranted
        ? t('settings.keyboard.needMic')
        : snap.current
          ? t('settings.keyboard.statusCurrent')
          : snap.enabled
            ? t('settings.keyboard.statusEnabled')
            : t('settings.keyboard.statusOff')

  const appRows = mergeKeyboardSettingsRows({
    claimed: snap.keyboardApps,
    eligible: (eligible ?? []).map((app) => ({ id: app.id, name: app.name })),
  })
  const claimedRows = appRows.filter((row) => row.claimed)
  const extraRows = appRows.filter((row) => !row.claimed)

  return (
    <div className="settings-stack">
      <SettingsGroup title={t('settings.keyboard.title')} footer={t('settings.keyboard.hint')}>
        <SettingsGroupItem>
          <div className="settings-status-block">
            <p className="settings-section-preview">{status}</p>
            {snap.title ? (
              <p className="settings-section-preview">
                {t('settings.keyboard.customTitle', { title: snap.title })}
              </p>
            ) : null}
            {error ? <p className="settings-error">{error}</p> : null}
          </div>
        </SettingsGroupItem>
        <SettingsActionRow
          title={t('settings.keyboard.openSystem')}
          onClick={() => {
            try {
              openSpeechImeSettings()
            } catch (err) {
              setError(recordAndSoftMessage(err, { tags: ['KeyboardSettingsSection'] }))
            }
          }}
        />
        {snap.enabled && !snap.current ? (
          <SettingsActionRow
            title={t('settings.keyboard.chooseCurrent')}
            onClick={() => {
              try {
                showSpeechImePicker()
              } catch (err) {
                setError(recordAndSoftMessage(err, { tags: ['KeyboardSettingsSection'] }))
              }
            }}
          />
        ) : null}
        {needsSpeech && onOpenSpeech ? (
          <SettingsActionRow
            title={t('settings.keyboard.openSpeech')}
            onClick={onOpenSpeech}
          />
        ) : null}
      </SettingsGroup>
      <SettingsGroup title={t('settings.keyboard.apps.title')}>
        {(
          [
            {
              id: SPEECH_IME_BUILTIN_ID,
              title: t('settings.keyboard.apps.builtin'),
              preview: t('settings.keyboard.apps.builtinPreview'),
            },
            {
              id: SPEECH_IME_QWERTY_ID,
              title: t('settings.keyboard.apps.qwerty'),
              preview: t('settings.keyboard.apps.qwertyPreview'),
            },
          ] as const
        ).map((host) => {
          const selected = snap.currentKeyboardAppId === host.id
          return (
            <SettingsChoiceRow
              key={host.id || 'builtin'}
              title={host.title}
              preview={host.preview}
              selected={selected}
              disabled={selected}
              onClick={() => {
                if (selected) return
                try {
                  setSnap(setCurrentSpeechImeKeyboard(host.id))
                  setError('')
                } catch (err) {
                  setError(recordAndSoftMessage(err, { tags: ['KeyboardSettingsSection'] }))
                }
              }}
            />
          )
        })}
        {claimedRows.map((row) => (
          <SettingsChoiceRow
            key={row.appId}
            title={row.title || row.appId}
            preview={row.appId}
            selected={row.appId === snap.currentKeyboardAppId}
            disabled={row.appId === snap.currentKeyboardAppId}
            onClick={() => {
              if (row.appId === snap.currentKeyboardAppId) return
              void (async () => {
                try {
                  const live = await getApp(row.appId)
                  if (live) setSnap(selectKeyboardApp(live))
                  else setSnap(setCurrentSpeechImeKeyboard(row.appId))
                  setError('')
                } catch (err) {
                  setError(
                    err instanceof Error
                      ? err.message
                      : t('settings.keyboard.failed'),
                  )
                }
              })()
            }}
          />
        ))}
      </SettingsGroup>
      <SettingsGroup
        title={t('settings.keyboard.pad.title')}
        footer={t('settings.keyboard.pad.hint')}
      >
        <SettingsToggleRow
          title={t('settings.keyboard.secretPad')}
          hint={t('settings.keyboard.secretPadHint')}
          checked={snap.secretPad}
          onChange={(on) => {
            try {
              setSnap(syncSpeechImePrefs({ secretPad: on }))
              setError('')
            } catch (err) {
              setError(recordAndSoftMessage(err, { tags: ['KeyboardSettingsSection'] }))
            }
          }}
        />
        <SettingsToggleRow
          title={t('settings.keyboard.keySound')}
          checked={snap.keySound}
          onChange={(on) => {
            try {
              setSnap(syncSpeechImePrefs({ keySound: on }))
              setError('')
            } catch (err) {
              setError(recordAndSoftMessage(err, { tags: ['KeyboardSettingsSection'] }))
            }
          }}
        />
        <SettingsToggleRow
          title={t('settings.keyboard.keyHaptics')}
          checked={snap.keyHaptics}
          onChange={(on) => {
            try {
              setSnap(syncSpeechImePrefs({ keyHaptics: on }))
              setError('')
            } catch (err) {
              setError(recordAndSoftMessage(err, { tags: ['KeyboardSettingsSection'] }))
            }
          }}
        />
      </SettingsGroup>
      {claimedRows.length > 0 ? (
        <SettingsGroup>
          {claimedRows.map((row) => (
            <SettingsActionRow
              key={row.appId}
              title={t('settings.keyboard.apps.remove')}
              preview={row.title || row.appId}
              danger
              onClick={() => {
                try {
                  setSnap(unclaimSpeechImeKeyboard(row.appId))
                  setError('')
                } catch (err) {
                  setError(
                    err instanceof Error
                      ? err.message
                      : t('settings.keyboard.failed'),
                  )
                }
              }}
            />
          ))}
        </SettingsGroup>
      ) : null}
      {eligible == null || extraRows.length > 0 || claimedRows.length === 0 ? (
        <SettingsGroup>
          {eligible == null ? (
            <SettingsPendingRow />
          ) : extraRows.length > 0 ? (
            extraRows.map((row) => (
              <SettingsChoiceRow
                key={row.appId}
                title={row.title || row.appId}
                preview={row.appId}
                selected={row.appId === snap.currentKeyboardAppId}
                disabled={row.appId === snap.currentKeyboardAppId}
                onClick={() => {
                  if (row.appId === snap.currentKeyboardAppId) return
                  void (async () => {
                    try {
                      const live = await getApp(row.appId)
                      if (live) setSnap(selectKeyboardApp(live))
                      else setSnap(setCurrentSpeechImeKeyboard(row.appId))
                      setError('')
                    } catch (err) {
                      setError(
                        err instanceof Error
                          ? err.message
                          : t('settings.keyboard.failed'),
                      )
                    }
                  })()
                }}
              />
            ))
          ) : (
            <SettingsGroupItem>
              <div className="settings-status-block">
                <p className="settings-section-preview">{t('settings.keyboard.apps.none')}</p>
              </div>
            </SettingsGroupItem>
          )}
        </SettingsGroup>
      ) : null}
    </div>
  )
}
