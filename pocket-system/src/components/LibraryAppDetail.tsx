import { useEffect, useMemo, useState } from 'react'
import type { PocketApp } from '../types'
import { ensurePeelRestorePoints, getApp, getAppStorageSnapshot } from '../lib/db'
import type { AdvancedInspectTab } from '../lib/library/advancedInspect.ts'
import { useT } from '../lib/i18n/react'
import { shouldOfferRestoreLookup } from '../lib/appRestorePoint'
import {
  canCheckOfficialCopyUpdate,
  officialCopyNeedsUpdate,
} from '../lib/officialTemplates/index.ts'
import { normalizeCategoryName } from '../lib/libraryOrg'
import { omitHeroOfficialUpdates } from '../lib/appsActionItems.ts'
import { ActionMenu, type ActionMenuItem } from './ActionMenu'
import { MoreDotsIcon } from './icons'
import { Button } from './Button'
import { LibraryAppCapabilityPanel } from './LibraryAppCapabilityPanel'
import { StoreDetailHero, StoreMark } from './store/StoreParts'

interface Props {
  app: PocketApp
  archived: boolean
  advanced: boolean
  inspectTab?: AdvancedInspectTab
  moreItems: ActionMenuItem[]
  onOpen: () => void
  onEdit?: () => void
  onFollowOfficialUpdate?: () => void
  onCheckOfficialUpdate?: () => void
  onRestorePrevious?: () => void
  formatTime: (ts: number) => string
}

export function LibraryAppDetail({
  app,
  archived,
  advanced,
  inspectTab: inspectTabProp = 'code',
  moreItems,
  onOpen,
  onEdit,
  onFollowOfficialUpdate,
  onCheckOfficialUpdate,
  onRestorePrevious,
  formatTime,
}: Props) {
  useEffect(() => {
    ensurePeelRestorePoints()
  }, [])
  const t = useT()
  const [fullApp, setFullApp] = useState<PocketApp | null>(null)
  const view = fullApp ?? app
  const cat = normalizeCategoryName(app.category)
  const fileNames = useMemo(
    () => Object.keys(view.files || {}).sort((a, b) => a.localeCompare(b)),
    [view.files],
  )

  useEffect(() => {
    let cancelled = false
    setFullApp(null)
    void getApp(app.id).then((got) => {
      if (!cancelled) setFullApp(got ?? app)
    })
    return () => {
      cancelled = true
    }
  }, [app.id])
  const [inspectTab, setInspectTab] = useState<AdvancedInspectTab>(
    inspectTabProp,
  )
  const [selectedFile, setSelectedFile] = useState<string | null>(null)
  const [storageKeys, setStorageKeys] = useState<string[]>([])
  const [storageMap, setStorageMap] = useState<Record<string, string>>({})
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [storageLoading, setStorageLoading] = useState(false)

  useEffect(() => {
    setInspectTab(inspectTabProp)
    setSelectedFile(fileNames[0] ?? null)
    setSelectedKey(null)
  }, [app.id, fileNames, inspectTabProp])

  useEffect(() => {
    if (!advanced) return
    let cancelled = false
    setStorageLoading(true)
    void getAppStorageSnapshot(app.id)
      .then((snap) => {
        if (cancelled) return
        const keys = Object.keys(snap).sort((a, b) => a.localeCompare(b))
        setStorageMap(snap)
        setStorageKeys(keys)
        setSelectedKey((prev) =>
          prev && keys.includes(prev) ? prev : (keys[0] ?? null),
        )
      })
      .catch(() => {
        if (cancelled) return
        setStorageMap({})
        setStorageKeys([])
        setSelectedKey(null)
      })
      .finally(() => {
        if (!cancelled) setStorageLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [advanced, app.id])

  const subtitle =
    archived && app.archivedAt
      ? t('library.apps.subtitleArchived', {
          time: formatTime(app.archivedAt),
        })
      : t('library.apps.subtitleUpdated', {
          time: formatTime(app.updatedAt),
        })
  const showFollow =
    !archived && officialCopyNeedsUpdate(app) && Boolean(onFollowOfficialUpdate)
  const showCheck =
    !archived &&
    !showFollow &&
    canCheckOfficialCopyUpdate(app) &&
    Boolean(onCheckOfficialUpdate)
  const showRestorePrevious =
    !archived && shouldOfferRestoreLookup(app) && Boolean(onRestorePrevious)
  const menuItems = omitHeroOfficialUpdates(moreItems, {
    showCheck,
    showFollow,
    showRestorePrevious,
  })

  const actions = (
    <>
      <Button size="sm" variant="primary" onClick={onOpen}>
        {t('library.apps.open')}
      </Button>
      {!archived && onEdit ? (
        <Button size="sm" variant="ghost" onClick={onEdit}>
          {t('chrome.apps.edit')}
        </Button>
      ) : null}
      {menuItems.length > 0 ? (
        <ActionMenu
          label={<MoreDotsIcon />}
          ariaLabel={t('library.toolbar.more')}
          triggerClassName="action-menu-icon-trigger"
          items={menuItems}
        />
      ) : null}
    </>
  )

  return (
    <div className="library-app-detail">
      <StoreDetailHero
        key={app.id}
        mark={<StoreMark name={app.name} icon={app.icon} />}
        title={app.name}
        description={app.description}
        subtitle={[cat, subtitle].filter(Boolean).join(' · ')}
        actions={actions}
      />

      {showFollow || showCheck || showRestorePrevious ? (
        <div className="library-app-detail-actions store-detail-updates">
          {showFollow ? (
            <Button size="sm" variant="ghost" onClick={onFollowOfficialUpdate}>
              {t('library.apps.action.followOfficialUpdate')}
            </Button>
          ) : null}
          {showCheck ? (
            <Button size="sm" variant="ghost" onClick={onCheckOfficialUpdate}>
              {t('library.apps.action.checkOfficialUpdate')}
            </Button>
          ) : null}
          {showRestorePrevious ? (
            <Button size="sm" variant="ghost" onClick={onRestorePrevious}>
              {t('library.apps.action.restorePrevious')}
            </Button>
          ) : null}
        </div>
      ) : null}

      <LibraryAppCapabilityPanel app={app} />

      {advanced ? (
        <div className="library-app-detail-inspect">
          <div
            className="glass-seg glass-seg--sm library-app-detail-tabs"
            role="tablist"
            aria-label={t('library.detail.inspectAria')}
          >
            <button
              type="button"
              role="tab"
              aria-selected={inspectTab === 'code'}
              className="library-app-detail-tab"
              onClick={() => setInspectTab('code')}
            >
              {t('library.detail.code')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={inspectTab === 'data'}
              className="library-app-detail-tab"
              onClick={() => setInspectTab('data')}
            >
              {t('library.detail.data')}
            </button>
          </div>

          {inspectTab === 'code' ? (
            <div className="library-app-detail-pane">
              {fileNames.length === 0 ? (
                <p className="library-app-detail-empty">
                  {t('library.detail.codeEmpty')}
                </p>
              ) : (
                <>
                  <div
                    className="library-app-detail-key-list"
                    role="listbox"
                    aria-label={t('library.detail.codeFilesAria')}
                  >
                    {fileNames.map((name) => (
                      <button
                        key={name}
                        type="button"
                        role="option"
                        aria-selected={selectedFile === name}
                        className={`library-app-detail-key${selectedFile === name ? ' active' : ''}`}
                        onClick={() => setSelectedFile(name)}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                  <pre className="library-app-detail-pre" tabIndex={0}>
                    {selectedFile
                      ? (view.files[selectedFile] ?? '')
                      : ''}
                  </pre>
                </>
              )}
            </div>
          ) : (
            <div className="library-app-detail-pane">
              {storageLoading ? (
                <p className="library-app-detail-empty">
                  {t('library.detail.dataLoading')}
                </p>
              ) : storageKeys.length === 0 ? (
                <p className="library-app-detail-empty">
                  {t('library.detail.dataEmpty')}
                </p>
              ) : (
                <>
                  <div
                    className="library-app-detail-key-list"
                    role="listbox"
                    aria-label={t('library.detail.dataKeysAria')}
                  >
                    {storageKeys.map((key) => (
                      <button
                        key={key}
                        type="button"
                        role="option"
                        aria-selected={selectedKey === key}
                        className={`library-app-detail-key${selectedKey === key ? ' active' : ''}`}
                        onClick={() => setSelectedKey(key)}
                      >
                        {key}
                      </button>
                    ))}
                  </div>
                  <pre className="library-app-detail-pre" tabIndex={0}>
                    {selectedKey != null
                      ? (storageMap[selectedKey] ?? '')
                      : ''}
                  </pre>
                </>
              )}
            </div>
          )}
        </div>
      ) : null}
    </div>
  )
}
