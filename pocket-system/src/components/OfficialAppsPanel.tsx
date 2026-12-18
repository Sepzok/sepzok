import { useEffect, useMemo, useState } from 'react'
import { useHostWorkLayout } from '../hooks/useHostWorkLayout.ts'
import { noteHostLoad } from '../lib/diagnostics/hostLoadTrace.ts'
import { nowMs } from '../lib/diagnostics/hostWork.ts'
import { Button } from './Button'
import { Modal } from './Modal'
import { officialAppOpenFileError } from '../lib/officialTemplates/cloudPackage.ts'
import { softErrorMessage } from '../lib/diagnostics/userFacingError'
import { collatorLocale } from '../lib/i18n'
import { useT } from '../lib/i18n/react'
import {
  appMatchesLibrarySearch,
  normalizeLibrarySearchQuery,
} from '../lib/library/search.ts'
import { activateSkin } from '../lib/activateSkin.ts'
import { layoutFromHomePreset, selectLayout } from '../lib/layout.ts'
import {
  loadAllowHeavyProjects,
  saveAllowHeavyProjects,
} from '../lib/studio/heavyProjects.ts'
import { subscribeStudioDevPrefs } from '../lib/studio/devPrefs.ts'
import { listApps } from '../lib/db'
import {
  copyOfficialTemplate,
  domainLabel,
  draftTrialFromBuiltin,
  ensureTrialApp,
  findStaleOfficialCopy,
  groupByShelfGroup,
  isTrialApp,
  officialCopyTemplateId,
  listOfficialTemplatesForChannel,
  listTrialApps,
  loadTrialIfPresent,
  resetTrialToCodeVersion,
  resetTrialsToCodeVersion,
  shelfGroupOf,
  shelfGroupsPresent,
  syncOfficialCopyFromTemplate,
  trialNeedsCloudRefresh,
  trialTemplateIdFromApp,
  type OfficialShelfCategory,
  type OfficialSourceFilter,
  type OfficialTemplateMeta,
} from '../lib/officialTemplates/index.ts'
import type { PocketApp } from '../types.ts'
import { OfficialAppDetail } from './OfficialAppDetail'
import { StoreMark, StoreTags } from './store/StoreParts'
import {
  requestTrialOpenConfirm,
  requestTrialResetConfirm,
  requestTrialResetOneConfirm,
} from './TrialConfirmHost'
import { ensureBuiltinScenes } from '../lib/scene/builtinScenes.ts'
import { setActiveSceneId } from '../lib/scene/activeScene.ts'
import { getSceneByKey, putScene } from '../lib/scene/sceneDb.ts'
import { newId } from '../lib/id.ts'
import type { HomePresetId } from '../types.ts'

export type OfficialCategory = OfficialShelfCategory

interface Props {
  onInstalled: () => Promise<void> | void
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
  /** Open a trial after confirm+ensure (host should skip a second confirm). */
  onOpenApp?: (id: string) => void
  onGoSettings?: () => void
  query?: string
  category?: OfficialCategory
  sourceFilter: OfficialSourceFilter
  paneActive?: boolean
  officialId?: string | null
  onOpenDetail?: (id: string) => void
  onCloseDetail?: () => void
}

function applyCta(
  t: (key: string, params?: Record<string, string | number>) => string,
  kind: OfficialTemplateMeta['kind'],
): string {
  if (kind === 'home') return t('library.official.button.applyLayout')
  if (kind === 'skin') return t('library.official.button.applyLook')
  if (kind === 'scene') return t('library.official.button.enableScene')
  return t('library.official.button.try')
}

export function OfficialAppsPanel({
  onInstalled,
  onMessage,
  onError,
  onOpenApp,
  query = '',
  category = 'apps',
  sourceFilter,
  paneActive = true,
  officialId = null,
  onOpenDetail,
  onCloseDetail,
}: Props) {
  const t = useT()
  useHostWorkLayout('official_panel', {
    category,
    paneActive,
    detail: Boolean(officialId),
  }, paneActive)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [resetting, setResetting] = useState(false)
  const [trialCount, setTrialCount] = useState(0)
  const [trialIds, setTrialIds] = useState<Set<string>>(() => new Set())
  const [domainFilter, setDomainFilter] = useState<string>('all')
  const [allowHeavy, setAllowHeavy] = useState(() => loadAllowHeavyProjects())
  const [heavyPending, setHeavyPending] = useState<null | {
    kind: 'try' | 'save'
    meta: OfficialTemplateMeta
  }>(null)
  const [mineApps, setMineApps] = useState<PocketApp[]>([])
  const [followPending, setFollowPending] = useState<PocketApp | null>(null)
  useEffect(() => {
    const sync = () => setAllowHeavy(loadAllowHeavyProjects())
    sync()
    const unsub = subscribeStudioDevPrefs(sync)
    window.addEventListener('focus', sync)
    return () => {
      unsub()
      window.removeEventListener('focus', sync)
    }
  }, [])

  const reportSoftError = (err: unknown) => {
    onError?.(softErrorMessage(err))
  }

  useEffect(() => {
    setDomainFilter('all')
  }, [sourceFilter, category])

  const refreshTrialCount = async () => {
    try {
      const trials = await listTrialApps()
      setTrialCount(trials.length)
      setTrialIds(
        new Set(
          trials.map(trialTemplateIdFromApp).filter((id) => id.length > 0),
        ),
      )
    } catch {
      setTrialCount(0)
      setTrialIds(new Set())
    }
  }

  const refreshMineApps = async () => {
    try {
      const all = await listApps()
      setMineApps(all.filter((app) => !isTrialApp(app)))
    } catch {
      setMineApps([])
    }
  }

  useEffect(() => {
    if (!paneActive || category !== 'apps') return
    void refreshTrialCount()
    void refreshMineApps()
  }, [category, paneActive])

  const resetTrials = async () => {
    if (resetting) return
    if (trialCount <= 0) {
      onMessage?.(t('library.trial.resetNone'))
      return
    }
    if (!(await requestTrialResetConfirm())) return
    setResetting(true)
    try {
      const result = await resetTrialsToCodeVersion()
      if (result.reset + result.removed + result.skipped <= 0) {
        onMessage?.(t('library.trial.resetNone'))
      } else if (result.skipped > 0) {
        onMessage?.(
          t('library.trial.resetDoneWithSkip', {
            reset: result.reset,
            removed: result.removed,
            skipped: result.skipped,
          }),
        )
      } else {
        onMessage?.(
          t('library.trial.resetDone', {
            reset: result.reset,
            removed: result.removed,
          }),
        )
      }
      await refreshTrialCount()
      await onInstalled()
    } catch (err) {
      reportSoftError(err)
    } finally {
      setResetting(false)
    }
  }

  const resetOne = async (meta: OfficialTemplateMeta) => {
    if (resetting || busyId != null) return
    if (!trialIds.has(meta.id)) {
      onMessage?.(t('library.trial.resetOneNone'))
      return
    }
    if (!(await requestTrialResetOneConfirm(meta.name))) return
    setBusyId(meta.id)
    try {
      const result = await resetTrialToCodeVersion(meta.id)
      if (result === 'reset') {
        onMessage?.(t('library.trial.resetOneDone', { name: meta.name }))
      } else if (result === 'skipped') {
        onMessage?.(t('library.trial.resetOneSkipped', { name: meta.name }))
      } else {
        onMessage?.(t('library.trial.resetOneNone'))
      }
      await refreshTrialCount()
      await onInstalled()
    } catch (err) {
      reportSoftError(err)
    } finally {
      setBusyId(null)
    }
  }

  const templates = useMemo(() => {
    const t0 = nowMs()
    const list = listOfficialTemplatesForChannel({
      sourceFilter,
      category,
      allowHeavy,
      cloudOn: false,
    })
    noteHostLoad('official_templates', nowMs() - t0, {
      n: list.length,
      category,
    })
    return list
  }, [allowHeavy, category, sourceFilter])

  const domainChips = useMemo(() => shelfGroupsPresent(templates), [templates])

  const tryApp = async (meta: OfficialTemplateMeta) => {
    setBusyId(meta.id)
    try {
      const present = await loadTrialIfPresent(meta.id)
      let draft = present
      if (trialNeedsCloudRefresh(present, meta)) {
        throw officialAppOpenFileError()
      } else if (!draft) {
        draft = draftTrialFromBuiltin(meta.id)
      }

      // Confirm before any create/renew write.
      if (!(await requestTrialOpenConfirm(draft))) return

      let app
      try {
        app = await ensureTrialApp(meta.id)
      } catch (err) {
        if (meta.source === 'cloud') {
          throw officialAppOpenFileError()
        }
        throw err
      }

      // Confirm already done; host openRun should skip a second dialog.
      onOpenApp?.(app.id)
      await refreshTrialCount()
      await onInstalled()
    } catch (err) {
      reportSoftError(err)
    } finally {
      setBusyId(null)
    }
  }

  const saveToMine = async (meta: OfficialTemplateMeta) => {
    setBusyId(meta.id)
    try {
      const app = await copyOfficialTemplate(meta.id)
      onMessage?.(t('library.official.toast.savedToMine', { name: app.name }))
      await refreshMineApps()
      await onInstalled()
    } catch (err) {
      reportSoftError(err)
    } finally {
      setBusyId(null)
    }
  }

  const requestHeavyThen = (
    kind: 'try' | 'save',
    meta: OfficialTemplateMeta,
  ) => {
    if (meta.heavy && !allowHeavy) {
      setHeavyPending({ kind, meta })
      return
    }
    if (kind === 'try') void tryApp(meta)
    else void saveToMine(meta)
  }

  const confirmFollowUpdate = async () => {
    if (!followPending) return
    const templateId = officialCopyTemplateId(followPending) || followPending.id
    setBusyId(templateId)
    try {
      const next = await syncOfficialCopyFromTemplate(followPending)
      setFollowPending(null)
      onMessage?.(t('library.official.toast.appUpdated', { name: next.name }))
      await refreshMineApps()
      await onInstalled()
    } catch (err) {
      reportSoftError(err)
    } finally {
      setBusyId(null)
    }
  }

  const confirmHeavyEnable = () => {
    const pending = heavyPending
    setHeavyPending(null)
    if (!pending) return
    if (!saveAllowHeavyProjects(true)) {
      onError?.(t('studio.heavy.saveFailed'))
      return
    }
    setAllowHeavy(true)
    if (pending.kind === 'try') void tryApp(pending.meta)
    else void saveToMine(pending.meta)
  }

  const actApply = async (meta: OfficialTemplateMeta) => {
    setBusyId(meta.id)
    try {
      if (meta.kind === 'home') {
        const presetId = (meta.packageSlug || meta.id) as HomePresetId
        const layout = layoutFromHomePreset(presetId)
        if (!layout) {
          throw new Error(
            t('library.official.error.unknownHomePreset', { presetId }),
          )
        }
        await selectLayout(layout.id)
        onMessage?.(t('library.official.toast.layoutApplied', { name: meta.name }))
        await onInstalled()
        return
      }

      if (meta.kind === 'skin') {
        if (meta.chromeSkinId) {
          await activateSkin(meta.chromeSkinId)
          onMessage?.(
            t('library.official.toast.lookApplied', { name: meta.name }),
          )
        } else if (meta.packageSlug === 'reference-skin') {
          throw officialAppOpenFileError()
        } else {
          throw new Error(t('library.official.error.skinUnavailable'))
        }
        await onInstalled()
        return
      }

      if (meta.kind === 'scene' && meta.sceneKey) {
        await ensureBuiltinScenes()
        const existing = await getSceneByKey(meta.sceneKey)
        if (existing) {
          await setActiveSceneId(existing.id)
        } else {
          const now = Date.now()
          const scene = {
            id: newId('scene'),
            sceneKey: meta.sceneKey,
            kind: 'compose' as const,
            name: meta.name,
            description: meta.description,
            depends: [],
            slots: [],
            wires: [],
            policy: {
              missingDepend: 'showGap' as const,
              autoDeliver: 'wiresOnly' as const,
            },
            createdAt: now,
            updatedAt: now,
          }
          await putScene(scene)
          await setActiveSceneId(scene.id)
        }
        onMessage?.(
          t('library.official.toast.sceneEnabled', { name: meta.name }),
        )
        await onInstalled()
      }
    } catch (err) {
      reportSoftError(err)
    } finally {
      setBusyId(null)
    }
  }

  const hasSearchQuery = Boolean(normalizeLibrarySearchQuery(query))
  const emptyLabel = (() => {
    if (sourceFilter === 'cloud') {
      if (category === 'looks') return t('library.shelf.empty.online.looks')
      if (category === 'layouts') return t('library.shelf.empty.online.layouts')
      if (category === 'scenes') return t('library.shelf.empty.online.scenes')
      return t('library.shelf.empty.online.apps')
    }
    if (category === 'looks') return t('library.shelf.empty.builtin.looks')
    if (category === 'layouts') return t('library.shelf.empty.builtin.layouts')
    if (category === 'scenes') return t('library.shelf.empty.builtin.scenes')
    return t('library.shelf.empty.builtin.apps')
  })()

  const ordered = [...templates]
    .filter((a) => {
      if (domainFilter !== 'all' && shelfGroupOf(a) !== domainFilter) return false
      if (!hasSearchQuery) return true
      return appMatchesLibrarySearch(
        {
          name: a.name,
          description: a.description,
          category: domainLabel(shelfGroupOf(a)),
        },
        query,
      )
    })
    .sort((a, b) => a.name.localeCompare(b.name, collatorLocale()))

  const showGroupHeaders =
    domainFilter === 'all' && !hasSearchQuery && domainChips.length > 1
  const sections = showGroupHeaders
    ? groupByShelfGroup(ordered)
    : [{ group: domainFilter, items: ordered }]

  const isAppShelf = category === 'apps'
  const shelfHint = isAppShelf
    ? t('library.trial.shelfHint')
    : t('library.official.shelfHint')
  const showingDetail = Boolean(officialId)
  const detailMeta = officialId
    ? (templates.find((row) => row.id === officialId) ?? null)
    : null

  return (
    <div className="store-official">
      {showingDetail ? (
        detailMeta ? (
          <OfficialAppDetail
            meta={detailMeta}
            hasTrial={trialIds.has(detailMeta.id)}
            staleCopy={
              detailMeta.kind === 'app' || detailMeta.kind === 'domain'
                ? Boolean(findStaleOfficialCopy(mineApps, detailMeta.id))
                : false
            }
            busy={busyId === detailMeta.id}
            allowHeavy={allowHeavy}
            onTry={() => requestHeavyThen('try', detailMeta)}
            onSave={() => requestHeavyThen('save', detailMeta)}
            onFollowUpdate={() => {
              const copy = findStaleOfficialCopy(mineApps, detailMeta.id)
              if (copy) setFollowPending(copy)
            }}
            onReset={
              trialIds.has(detailMeta.id)
                ? () => void resetOne(detailMeta)
                : undefined
            }
            onApply={() => void actApply(detailMeta)}
          />
        ) : (
          <div className="empty-state compact">
            <p>{t('library.detail.missing')}</p>
            {onCloseDetail ? (
              <div className="settings-actions">
                <Button size="sm" variant="ghost" onClick={onCloseDetail}>
                  {t('library.detail.back')}
                </Button>
              </div>
            ) : null}
          </div>
        )
      ) : (
        <>
      <div className="store-shelf-hint-row">
        <p className="store-shelf-hint">{shelfHint}</p>
        {isAppShelf ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void resetTrials()}
            loading={resetting}
            disabled={resetting || busyId != null}
          >
            {t('library.trial.reset')}
          </Button>
        ) : null}
      </div>
      {domainChips.length > 1 ? (
        <div
          className="library-category-chips"
          role="tablist"
          aria-label={t('library.domain.aria')}
        >
          <button
            type="button"
            role="tab"
            aria-selected={domainFilter === 'all'}
            className={`library-category-chip${domainFilter === 'all' ? ' active' : ''}`}
            onClick={() => setDomainFilter('all')}
          >
            {t('library.category.all')}
          </button>
          {domainChips.map((d) => (
            <button
              key={d}
              type="button"
              role="tab"
              aria-selected={domainFilter === d}
              className={`library-category-chip${domainFilter === d ? ' active' : ''}`}
              onClick={() => setDomainFilter(d)}
            >
              {domainLabel(d)}
            </button>
          ))}
        </div>
      ) : null}
      <div className="store-official-tools">
        {sourceFilter === 'builtin' ? (
          <span className="store-row-subtitle">
            {t('library.official.builtinOnlyHint')}
          </span>
        ) : (
          <span className="store-row-subtitle">
            {t('library.official.openFileHint')}
          </span>
        )}
      </div>
      {ordered.length === 0 ? (
        <div className="store-shelf-empty-wrap">
          <p className="store-shelf-empty">
            {hasSearchQuery ? t('library.shelf.empty.noMatch') : emptyLabel}
          </p>
        </div>
      ) : (
        <div className="store-row-list">
          {sections.map(({ group, items }) => (
            <section key={group} className="store-shelf-group">
              {showGroupHeaders ? (
                <h2 className="store-shelf-group-title">{domainLabel(group)}</h2>
              ) : null}
              {items.map((app) => {
                const heavyHint = app.heavy
                  ? allowHeavy
                    ? t('library.official.heavyBadge')
                    : t('library.official.heavyNeedsEnable')
                  : ''
                const isAppKind = app.kind === 'app' || app.kind === 'domain'
                const staleCopy = isAppKind
                  ? findStaleOfficialCopy(mineApps, app.id)
                  : null
                const description = app.description?.trim() ?? ''
                return (
                  <article
                    key={app.id}
                    className="store-row store-row--stack has-main"
                  >
                    <button
                      type="button"
                      className="store-row-main"
                      aria-label={`${t('library.detail.title')}: ${app.name}`}
                      onClick={() => onOpenDetail?.(app.id)}
                    >
                      <StoreMark name={app.name} lazy />
                      <div className="store-row-body">
                        <h3 className="store-row-title">{app.name}</h3>
                        {description ? (
                          <p className="store-row-subtitle">{description}</p>
                        ) : null}
                        <StoreTags
                          items={[
                            heavyHint,
                            staleCopy
                              ? { status: t('library.official.row.updateAvailable') }
                              : null,
                          ]}
                        />
                      </div>
                    </button>
                    <div className="store-row-action store-row-action-stack">
                      {isAppKind ? (
                        <>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="store-try"
                            loading={busyId === app.id}
                            disabled={busyId !== null}
                            onClick={() => requestHeavyThen('try', app)}
                          >
                            {applyCta(t, app.kind)}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busyId !== null}
                            onClick={() =>
                              staleCopy
                                ? setFollowPending(staleCopy)
                                : requestHeavyThen('save', app)
                            }
                          >
                            {staleCopy
                              ? t('library.official.button.followUpdate')
                              : t('library.official.button.saveToMine')}
                          </Button>
                        </>
                      ) : (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="store-try"
                          loading={busyId === app.id}
                          disabled={busyId !== null}
                          onClick={() => void actApply(app)}
                        >
                          {applyCta(t, app.kind)}
                        </Button>
                      )}
                    </div>
                  </article>
                )
              })}
            </section>
          ))}
        </div>
      )}
        </>
      )}

      {followPending ? (
        <Modal
          title={t('library.official.followUpdateTitle')}
          busy={busyId !== null}
          confirmLabel={t('library.official.followUpdateAction')}
          onConfirm={() => void confirmFollowUpdate()}
          onCancel={() => setFollowPending(null)}
        >
          <p>{t('library.official.followUpdateConfirm')}</p>
        </Modal>
      ) : null}

      {heavyPending ? (
        <Modal
          title={t('studio.heavy.confirmTitle')}
          confirmLabel={t('studio.heavy.confirmEnable')}
          cancelLabel={t('studio.heavy.confirmCancel')}
          onConfirm={confirmHeavyEnable}
          onCancel={() => setHeavyPending(null)}
        >
          <p>{t('studio.heavy.confirmBody')}</p>
        </Modal>
      ) : null}
    </div>
  )
}
