import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Button } from '../../../src/components/Button'
import { HostToast } from '../../../src/components/HostToast'
import { SettingsActionRow } from '../../../src/components/SettingsActionRow'
import { SettingsGroup } from '../../../src/components/SettingsGroup'
import {
  officialPackHint,
  officialPackTitle,
  StudioHarnessPackPicker,
} from './StudioHarnessPackPicker'
import {
  appsPinnedTo,
  canAssignHarness,
  importCommunityHarnessPack,
  listKnownHarnessPacks,
  loadStudioHarnessPrefs,
  packsForSurface,
  pinFitsApp,
  removeCommunityHarnessPack,
  resolvedSurfaceHarnessId,
  setCommunityHarnessEnabled,
  setSurfaceHarness,
  SHIPPING_STUDIO_HARNESS_SURFACES,
  isShippingOfficialHarnessId,
  type StudioHarnessPack,
  type StudioHarnessSurface,
} from '../../../src/lib/agent/harnessPacks/index.ts'
import { syncCommunityHarnessBackends } from '../../../src/lib/studio/studioHarnessHost.ts'
import { getApp, listApps, putApp } from '../../../src/lib/db'
import { patchAppStudioHarness } from '../../../src/lib/studioPersist'
import { useT } from '../../../src/lib/i18n/react'
import type { PocketApp } from '../../../src/types'

function surfaceLabel(
  t: (key: string) => string,
  surface: StudioHarnessSurface,
): string {
  return t(`settings.studioHarness.surface.${surface}`)
}

function AppAssignPicker({
  apps,
  onPick,
}: {
  apps: PocketApp[] | null
  onPick: (app: PocketApp) => void
}) {
  const t = useT()
  const listId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const onDoc = (ev: MouseEvent) => {
      if (!rootRef.current?.contains(ev.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  if (apps == null || apps.length === 0) {
    return (
      <Button size="sm" variant="ghost" disabled>
        {t('settings.studioHarness.assignApp')}
      </Button>
    )
  }

  return (
    <div className="harness-audience-picker" ref={rootRef}>
      <Button
        size="sm"
        variant="ghost"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((v) => !v)}
      >
        {t('settings.studioHarness.assignApp')}
      </Button>
      {open ? (
        <ul id={listId} role="listbox" className="harness-audience-menu">
          {apps.map((app) => (
            <li key={app.id}>
              <button
                type="button"
                role="option"
                aria-selected={false}
                className="harness-audience-option"
                onClick={() => {
                  onPick(app)
                  setOpen(false)
                }}
              >
                {app.name}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

export function StudioHarnessSettingsPanel({
  pinnedAppTitle,
}: {
  pinnedAppTitle?: string
}) {
  const t = useT()
  const fileRef = useRef<HTMLInputElement>(null)
  const [packs, setPacks] = useState<StudioHarnessPack[]>(() =>
    listKnownHarnessPacks(loadStudioHarnessPrefs()),
  )
  const [disabledIds, setDisabledIds] = useState<string[]>(
    () => loadStudioHarnessPrefs().disabledIds,
  )
  const [surfaceMap, setSurfaceMap] = useState<
    Partial<Record<StudioHarnessSurface, string>>
  >(() => loadStudioHarnessPrefs().surfaceMap)
  const [apps, setApps] = useState<PocketApp[] | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const reloadPrefs = useCallback(() => {
    const prefs = loadStudioHarnessPrefs()
    setPacks(listKnownHarnessPacks(prefs))
    setDisabledIds(prefs.disabledIds)
    setSurfaceMap(prefs.surfaceMap)
  }, [])

  const reloadApps = useCallback(() => {
    void listApps().then(setApps)
  }, [])

  useEffect(() => {
    reloadPrefs()
    reloadApps()
  }, [reloadApps, reloadPrefs])

  const community = packs.filter((p) => !p.official)
  const official = packs.filter((p) => p.official)
  const officialForUi = official.filter((p) =>
    isShippingOfficialHarnessId(p.id),
  )
  const projectPacks = officialForUi.filter(
    (p) => p.workspace === 'project' || p.domain === 'coding',
  )
  const lightAppPacks = officialForUi.filter(
    (p) => p.workspace === 'light-app' || p.domain === 'app',
  )
  const otherOfficial = officialForUi.filter(
    (p) =>
      !projectPacks.includes(p) &&
      !lightAppPacks.includes(p),
  )
  const assignable = (apps ?? []).filter((app) => canAssignHarness(app))
  const byStylePacks = packs.filter(
    (p) => !p.official || isShippingOfficialHarnessId(p.id),
  )

  const renderOfficialRows = (rows: StudioHarnessPack[]) =>
    rows.map((pack) => (
      <div key={pack.id} className="speech-pack-row">
        <div>
          <div className="settings-nav-title">
            {officialPackTitle(t, pack)}
          </div>
          <p className="settings-section-preview">{officialPackHint(t, pack)}</p>
        </div>
      </div>
    ))


  const persistPin = async (app: PocketApp, packId: string | undefined) => {
    const live = (await getApp(app.id)) ?? app
    const next = patchAppStudioHarness(live, packId)
    if (next === live) return
    await putApp({ ...next, updatedAt: Date.now() })
    reloadApps()
  }

  const onImportFile = async (file: File) => {
    setError('')
    setMessage('')
    try {
      const text = await file.text()
      importCommunityHarnessPack(JSON.parse(text) as unknown)
      syncCommunityHarnessBackends()
      reloadPrefs()
      setMessage(t('settings.studioHarness.imported'))
    } catch {
      setError(t('settings.studioHarness.fileInvalid'))
    }
  }

  return (
    <div className="settings-stack harness-settings">
      <HostToast message={message} onDismiss={() => setMessage('')} />
      <HostToast message={error} tone="error" onDismiss={() => setError('')} />
      {pinnedAppTitle ? (
        <SettingsGroup
          footer={t('settings.studioHarness.pinnedApp', { name: pinnedAppTitle })}
        />
      ) : null}

      <SettingsGroup title={t('settings.studioHarness.group.project')}>
        {renderOfficialRows(projectPacks)}
      </SettingsGroup>

      <SettingsGroup title={t('settings.studioHarness.group.lightApp')}>
          {renderOfficialRows(lightAppPacks)}
          {renderOfficialRows(otherOfficial)}
          {community.map((pack) => {
            const off = disabledIds.includes(pack.id)
            return (
              <div key={pack.id} className="speech-pack-row">
                <div>
                  <div className="settings-nav-title">{pack.title}</div>
                  <p className="settings-section-preview">
                    {off
                      ? t('settings.studioHarness.paused')
                      : t('settings.studioHarness.communityHint')}
                  </p>
                </div>
                <div className="speech-pack-actions">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setCommunityHarnessEnabled(pack.id, off)
                      syncCommunityHarnessBackends()
                      reloadPrefs()
                    }}
                  >
                    {off
                      ? t('settings.studioHarness.use')
                      : t('settings.studioHarness.pause')}
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      removeCommunityHarnessPack(pack.id)
                      syncCommunityHarnessBackends()
                      reloadPrefs()
                      void (async () => {
                        for (const app of appsPinnedTo(apps, pack.id)) {
                          await persistPin(app, undefined)
                        }
                      })()
                    }}
                  >
                    {t('settings.studioHarness.remove')}
                  </Button>
                </div>
              </div>
            )
          })}
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(ev) => {
              const file = ev.target.files?.[0]
              ev.target.value = ''
              if (file) void onImportFile(file)
            }}
          />
          <SettingsActionRow
            title={t('settings.studioHarness.addFile')}
            onClick={() => fileRef.current?.click()}
          />
      </SettingsGroup>

      <SettingsGroup title={t('settings.studioHarness.routing')}>
          {SHIPPING_STUDIO_HARNESS_SURFACES.map((surface) => {
            const choices = packsForSurface(
              surface,
              packs.filter(
                (p) => !p.official || isShippingOfficialHarnessId(p.id),
              ),
              disabledIds,
            )
            const current = resolvedSurfaceHarnessId(surface, {
              surfaceMap,
              disabledIds,
              communityPacks: community,
            })
            return (
              <div key={surface} className="speech-pack-row">
                <div>
                  <div className="settings-nav-title">
                    {surfaceLabel(t, surface)}
                  </div>
                </div>
                <StudioHarnessPackPicker
                  value={current}
                  packs={choices}
                  onChange={(id) => {
                    if (!id || !setSurfaceHarness(surface, id)) {
                      setError(t('settings.studioHarness.fileInvalid'))
                      return
                    }
                    reloadPrefs()
                  }}
                />
              </div>
            )
          })}
      </SettingsGroup>

      <SettingsGroup
        title={t('settings.studioHarness.byStyle')}
        footer={t('settings.studioHarness.byStyleLead')}
      >
          {byStylePacks.map((pack) => {
            const off = disabledIds.includes(pack.id)
            const pinned = appsPinnedTo(assignable, pack.id)
            const shipping =
              !pack.official || isShippingOfficialHarnessId(pack.id)
            const candidates = shipping
              ? assignable.filter(
                  (app) =>
                    app.studioHarnessId !== pack.id && pinFitsApp(pack, app),
                )
              : []
            return (
              <div key={pack.id} className="harness-settings-cat">
                <div className="speech-pack-row">
                  <div>
                    <div className="settings-nav-title">
                      {officialPackTitle(t, pack)}
                    </div>
                    <p className="settings-section-preview">
                      {t('settings.studioHarness.appCount', {
                        count: pinned.length,
                      })}
                    </p>
                  </div>
                  {off || !shipping ? null : (
                    <AppAssignPicker
                      apps={apps == null ? null : candidates}
                      onPick={(app) => {
                        void persistPin(app, pack.id)
                      }}
                    />
                  )}
                </div>
                {pinned.length === 0 ? (
                  <p className="settings-section-preview harness-settings-cat-empty">
                    {t('settings.studioHarness.noPinnedApps')}
                  </p>
                ) : (
                  pinned.map((app) => (
                    <div key={app.id} className="speech-pack-row">
                      <div className="settings-nav-title">{app.name}</div>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          void persistPin(app, undefined)
                        }}
                      >
                        {t('settings.studioHarness.followDefault')}
                      </Button>
                    </div>
                  ))
                )}
              </div>
            )
          })}
      </SettingsGroup>
    </div>
  )
}
