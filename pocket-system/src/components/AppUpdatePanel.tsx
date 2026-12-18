import { useEffect, useReducer, useState } from 'react'
import { recordAndSoftMessage } from '../lib/diagnostics/userFacingError'
import { Button } from './Button'
import { Field, TextInput } from './Field'
import { SettingsActionRow } from './SettingsActionRow'
import { SettingsGroup } from './SettingsGroup'
import { SettingsNavRow } from './SettingsNavRow'
import { SettingsPendingRow } from './SettingsPendingRow'
import { SettingsToggleRow } from './SettingsToggleRow'
import { useT } from '../lib/i18n/react'
import { channelConfig } from '../lib/capability/query.ts'
import { requestHostConfirm } from '../lib/hostDialog.ts'
import { updateSourceUserEditable } from '../lib/settings/developerGate.ts'
import {
  developerModeOn,
  subscribeDeveloperMode,
} from '../lib/settings/developerMode.ts'
import {
  checkAppUpdate,
  clearUpdateBadge,
  getLocalShellVersion,
  hasAppUpdateBridge,
  loadAutoCheckState,
  loadAppUpdateManifestUrl,
  requestShellInstallPermission,
  saveAppUpdateManifestUrl,
  seedAppUpdateManifestUrlOnce,
  setAutoCheckEnabled,
  showAppUpdatePrompt,
  validateManifestUrl,
  AppUpdateError,
  type ShellLocalVersion,
  type AppUpdateCheckResult,
} from '../lib/appUpdate/index.ts'

export type AppUpdateSection = 'hub' | 'source' | 'auto'

function hostOf(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return ''
  }
}
export type AppUpdateNavSection = Exclude<AppUpdateSection, 'hub'>

interface Props {
  section?: AppUpdateSection
  onNavigate?: (section: AppUpdateNavSection) => void
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
}

export function AppUpdatePanel({
  section = 'hub',
  onNavigate,
  onMessage,
  onError,
}: Props) {
  const t = useT()
  // Re-render when developer mode flips so the source row and input follow it.
  const [, bumpDevMode] = useReducer((n: number) => n + 1, 0)
  useEffect(() => subscribeDeveloperMode(bumpDevMode), [])
  const [local, setLocal] = useState<ShellLocalVersion | null>(null)
  const [manifestDraft, setManifestDraft] = useState('')
  const [checkResult, setCheckResult] = useState<AppUpdateCheckResult | null>(
    null,
  )
  const [busy, setBusy] = useState(false)
  const [bridgeOk, setBridgeOk] = useState(hasAppUpdateBridge)
  const [autoCheck, setAutoCheck] = useState(
    () => loadAutoCheckState().enabled,
  )

  const urlValidation = validateManifestUrl(manifestDraft)

  useEffect(() => {
    if (!hasAppUpdateBridge()) {
      setBridgeOk(false)
      return
    }
    setBridgeOk(true)
    clearUpdateBadge()
    setAutoCheck(loadAutoCheckState().enabled)
    let cancelled = false
    void (async () => {
      try {
        const v = await getLocalShellVersion()
        if (cancelled) return
        setLocal(v)
        const seeded = seedAppUpdateManifestUrlOnce(
          v.defaultManifestUrl,
          developerModeOn(),
        )
        const stored = loadAppUpdateManifestUrl()
        setManifestDraft(seeded || stored || '')
      } catch (err) {
        if (!cancelled) {
          onError?.(
            err instanceof Error
              ? err.message
              : t('settings.update.err.readVersion'),
          )
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [onError, t])

  /**
   * The only save path for the manifest URL (save, toggle, check).
   * Returns the saved URL, or null when the user declined the host confirmation.
   * Official channels cannot clear the URL; a host outside the official list
   * must be confirmed before it is saved.
   */
  async function persistSource(): Promise<string | null> {
    const v = validateManifestUrl(manifestDraft)
    if (v.ok === false) throw new Error(v.error)
    const official = channelConfig().updateHosts.map((h) => h.toLowerCase())
    if (official.length > 0 && !v.url) {
      throw new Error(t('settings.update.err.needManifest'))
    }
    if (v.url && official.length > 0) {
      const host = new URL(v.url).hostname.toLowerCase()
      if (!official.includes(host)) {
        const ok = await requestHostConfirm({
          title: t('settings.update.source.confirm.title'),
          body: t('settings.update.source.confirm.body', { host }),
          confirmLabel: t('settings.update.source.confirm.confirm'),
          cancelLabel: t('settings.update.cancel'),
          danger: true,
        })
        if (!ok) return null
      }
    }
    return saveAppUpdateManifestUrl(manifestDraft)
  }

  async function saveUrl() {
    try {
      const saved = await persistSource()
      if (saved === null) return
      setManifestDraft(saved)
      if (!saved && autoCheck) {
        setAutoCheckEnabled(false)
        setAutoCheck(false)
      }
      onMessage?.(
        saved
          ? t('settings.update.msg.savedUrl')
          : t('settings.update.msg.clearedUrl'),
      )
    } catch (err) {
      onError?.(
        recordAndSoftMessage(err, { tags: ['AppUpdatePanel'] }),
      )
    }
  }

  async function onToggleAutoCheck() {
    try {
      if (!autoCheck) {
        const url = await persistSource()
        if (url === null) return
        setManifestDraft(url)
        if (!url) {
          throw new Error(t('settings.update.err.needManifest'))
        }
        setAutoCheckEnabled(true)
        setAutoCheck(true)
        onMessage?.(t('settings.update.msg.autoOn'))
      } else {
        setAutoCheckEnabled(false)
        setAutoCheck(false)
        onMessage?.(t('settings.update.msg.autoOff'))
      }
    } catch (err) {
      onError?.(
        err instanceof Error
          ? err.message
          : t('settings.update.err.toggleAuto'),
      )
    }
  }

  async function onCheck() {
    setBusy(true)
    setCheckResult(null)
    onError?.('')
    try {
      const url = await persistSource()
      if (url === null) return
      if (!url) {
        throw new AppUpdateError(
          t('settings.update.err.missingManifest'),
          400,
          'missing_manifest_url',
        )
      }
      setManifestDraft(url)
      const result = await checkAppUpdate(url)
      setCheckResult(result)
      if (result.updateAvailable) {
        showAppUpdatePrompt({ kind: 'available', result })
      } else {
        showAppUpdatePrompt({ kind: 'upToDate', result })
      }
    } catch (err) {
      onError?.(
        err instanceof Error
          ? err.message
          : t('settings.update.err.checkFailed'),
      )
    } finally {
      setBusy(false)
    }
  }

  if (!bridgeOk) {
    return (
      <div className="settings-stack">
        <SettingsGroup footer={t('settings.update.bridgeMissing')} />
      </div>
    )
  }

  const previewVersion = local
    ? local.versionName
    : t('settings.common.loading')

  if (section === 'hub') {
    const official = channelConfig().updateHosts.length > 0
    const sourceHost = official ? hostOf(manifestDraft) : ''
    return (
      <div className="settings-stack">
        <SettingsGroup footer={t('settings.update.hint')}>
          <p className="settings-pref-label">
            {t('settings.update.currentVersion', { version: previewVersion })}
          </p>
          <SettingsActionRow
            title={t('settings.update.check')}
            preview={
              checkResult?.updateAvailable
                ? t('settings.update.remote', {
                    name: checkResult.versionName,
                  })
                : undefined
            }
            busy={busy}
            busyLabel={t('settings.common.loading')}
            onClick={() => void onCheck()}
          />
          {updateSourceUserEditable() ? (
            <SettingsNavRow
              title={t('settings.update.source.entry')}
              preview={
                sourceHost
                  ? t('settings.update.source.host', { host: sourceHost })
                  : undefined
              }
              onClick={() => onNavigate?.('source')}
            />
          ) : null}
          <SettingsNavRow
            title={t('settings.page.appUpdate.auto')}
            detail={
              autoCheck
                ? t('settings.update.auto.stateOn')
                : t('settings.update.auto.stateOff')
            }
            onClick={() => onNavigate?.('auto')}
          />
        </SettingsGroup>
      </div>
    )
  }

  if (section === 'auto') {
    return (
      <div className="settings-stack">
        <SettingsGroup footer={t('settings.update.auto.hint')}>
          <SettingsToggleRow
            title={t('settings.update.auto.title')}
            checked={autoCheck}
            disabled={busy}
            onChange={() => onToggleAutoCheck()}
          />
          {local == null ? (
            <SettingsPendingRow />
          ) : !local.canRequestPackageInstalls ? (
            <SettingsActionRow
              title={t('settings.update.installPermission')}
              onClick={() => {
                void requestShellInstallPermission().then(() =>
                  onMessage?.(t('settings.update.msg.openInstallSettings')),
                )
              }}
            />
          ) : null}
        </SettingsGroup>
      </div>
    )
  }

  if (!updateSourceUserEditable()) return null

  return (
    <div className="settings-stack">
      <SettingsGroup footer={t('settings.update.manifestUrl.hint')}>
        <p className="settings-pref-label">
          {t('settings.update.currentVersion', { version: previewVersion })}
        </p>
        <Field
          label={t('settings.update.manifestUrl')}
          error={
            manifestDraft.trim() && urlValidation.ok === false
              ? urlValidation.error
              : undefined
          }
          action={
            <Button
              variant="primary"
              size="sm"
              disabled={busy}
              onClick={() => void saveUrl()}
            >
              {t('settings.update.saveUrl')}
            </Button>
          }
        >
          <TextInput
            value={manifestDraft}
            onChange={(e) => setManifestDraft(e.target.value)}
            placeholder="https://github.com/org/repo/releases/latest/download/latest.json"
            autoComplete="off"
          />
        </Field>
        <SettingsActionRow
          title={t('settings.update.check')}
          busy={busy}
          busyLabel={t('settings.common.loading')}
          onClick={() => void onCheck()}
        />
        {local == null ? (
          <SettingsPendingRow />
        ) : !local.canRequestPackageInstalls ? (
          <SettingsActionRow
            title={t('settings.update.installPermission')}
            onClick={() => {
              void requestShellInstallPermission().then(() =>
                onMessage?.(t('settings.update.msg.openInstallSettings')),
              )
            }}
          />
        ) : null}
      </SettingsGroup>
    </div>
  )
}
