import { useEffect, useMemo, useState } from 'react'
import { Button } from '../../components/Button'
import { Modal } from '../../components/Modal'
import { shouldOfferRestoreLookup } from '../../lib/appRestorePoint'
import {
  formatAppVersionWhen,
  type AppVersionMeta,
  type AppVersionRecord,
} from '../../lib/appVersionHost.ts'
import { APP_VERSION_FILE_CAP } from '../../lib/appVersions.ts'
import { useT } from '../../lib/i18n/react'
import { getLocale } from '../../lib/i18n/runtime.ts'
import type { CreatePlan } from '../../lib/studio/createPlan.ts'
import {
  createPlanArchiveBrowsable,
  listCreatePlanArchive,
  PLAN_VERSION_CAP,
  type CreatePlanArchiveEntry,
} from '../../lib/studio/planArchive.ts'
import { diffAppFiles, diffCreatePlans } from '../../lib/versionDiff.ts'
import type { PocketApp } from '../../types.ts'
import { CreatePlanPanel } from './CreatePlanPanel'
import { CreateSpecPanel } from './CreateSpecPanel'

function noopPlanChange(_update: (current: CreatePlan) => CreatePlan) {}
function noopConfirm() {}

/**
 * The history face of the create window. Two kinds of past states sit here as
 * section bands: earlier task plans (read only) and earlier versions of the app
 * itself (restorable after a confirm).
 */
export function CreateHistoryPanel({
  app,
  active,
  busy,
  listVersions,
  readVersionRecord,
  onRestore,
  onRestorePlan,
}: {
  app: PocketApp
  /** The face is on screen. The version list is read each time it opens. */
  active: boolean
  busy: boolean
  listVersions: () => Promise<AppVersionMeta[]>
  readVersionRecord?: (versionId: string) => Promise<AppVersionRecord | null>
  onRestore: (versionId: string) => Promise<void>
  onRestorePlan?: (plan: CreatePlan) => void
}) {
  const tr = useT()
  const [versions, setVersions] = useState<AppVersionMeta[] | null>(null)
  const [pending, setPending] = useState<AppVersionMeta | null>(null)
  const [viewing, setViewing] = useState<CreatePlanArchiveEntry | null>(null)
  const [planTab, setPlanTab] = useState<'detail' | 'diff'>('detail')
  const [pendingPlanRestore, setPendingPlanRestore] = useState<CreatePlan | null>(null)
  const [viewingVersion, setViewingVersion] = useState<AppVersionMeta | null>(null)
  const [versionRecord, setVersionRecord] = useState<AppVersionRecord | null>(null)
  const [versionLoading, setVersionLoading] = useState(false)
  const canRestore = shouldOfferRestoreLookup(app)

  const archive = useMemo(
    () => listCreatePlanArchive(app.files, app.createPlan, app.appSpec),
    [app.files, app.createPlan, app.appSpec],
  )
  const planRows = useMemo(() => {
    const rows: CreatePlanArchiveEntry[] = []
    if (archive.current.plan) rows.push(archive.current)
    rows.push(...createPlanArchiveBrowsable(archive))
    return rows
  }, [archive])

  useEffect(() => {
    if (!active || !canRestore) return
    let cancelled = false
    void listVersions()
      .then((rows) => {
        if (!cancelled) setVersions(rows)
      })
      .catch(() => {
        if (!cancelled) setVersions([])
      })
    return () => {
      cancelled = true
    }
  }, [active, canRestore, listVersions, app.updatedAt])

  useEffect(() => {
    if (!active) {
      setViewing(null)
      setViewingVersion(null)
      setVersionRecord(null)
    }
  }, [active])

  useEffect(() => {
    if (!viewingVersion || !readVersionRecord) {
      setVersionRecord(null)
      setVersionLoading(false)
      return
    }
    let cancelled = false
    setVersionLoading(true)
    void readVersionRecord(viewingVersion.id)
      .then((rec) => {
        if (!cancelled) setVersionRecord(rec)
      })
      .catch(() => {
        if (!cancelled) setVersionRecord(null)
      })
      .finally(() => {
        if (!cancelled) setVersionLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [viewingVersion, readVersionRecord])

  const rowTitle = (entry: CreatePlanArchiveEntry): string => {
    if (entry.kind === 'spec') return tr('studio.createPlan.spec')
    const nth = tr('studio.createPlan.editionNth', { n: entry.edition })
    return entry.current
      ? `${nth} · ${tr('studio.createPlan.versionCurrent')}`
      : nth
  }
  const viewingTitle = viewing ? rowTitle(viewing) : ''
  const locale = getLocale()

  const planDiff = useMemo(() => {
    if (!viewing || viewing.kind !== 'plan' || viewing.current || !viewing.plan) {
      return null
    }
    return diffCreatePlans(viewing.plan, app.createPlan)
  }, [viewing, app.createPlan])

  const fileDiff = useMemo(() => {
    if (!versionRecord) return null
    return diffAppFiles(versionRecord.files, app.files)
  }, [versionRecord, app.files])

  const planCount = planRows.filter((row) => row.kind === 'plan').length
  const versionCount = versions?.length ?? 0

  return (
    <div className="studio-create-history" data-testid="create-history-panel">
      {planRows.length ? (
        <section
          className="studio-create-history-band"
          data-testid="create-history-plans"
        >
          <div className="studio-create-history-head">
            <h3 className="studio-create-history-label">
              {tr('studio.history.plans')}
            </h3>
            <span className="studio-create-history-count">
              {tr('studio.history.countBadge', {
                count: planCount,
                cap: PLAN_VERSION_CAP,
              })}
            </span>
          </div>
          <p
            className="studio-create-history-cap-hint"
            data-testid="create-history-plans-cap-hint"
          >
            {tr('studio.history.capHint', { cap: PLAN_VERSION_CAP })}
          </p>
          <ul className="studio-create-history-list">
            {planRows.map((entry) => (
              <li key={entry.kind === 'spec' ? 'spec' : `plan-${entry.edition}`}>
                <button
                  type="button"
                  className="studio-create-history-row"
                  data-testid={
                    entry.kind === 'spec'
                      ? 'create-history-spec'
                      : `create-history-plan-${entry.edition}`
                  }
                  onClick={() => {
                    setPlanTab('detail')
                    setViewing(entry)
                  }}
                >
                  <span className="studio-create-history-row-title">
                    {rowTitle(entry)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {canRestore ? (
        <section
          className="studio-create-history-band"
          data-testid="create-history-versions"
        >
          <div className="studio-create-history-head">
            <h3 className="studio-create-history-label">
              {tr('studio.history.app')}
            </h3>
            <span className="studio-create-history-count">
              {tr('studio.history.countBadge', {
                count: versionCount,
                cap: APP_VERSION_FILE_CAP,
              })}
            </span>
          </div>
          <p
            className="studio-create-history-cap-hint"
            data-testid="create-history-versions-cap-hint"
          >
            {tr('studio.history.capHint', { cap: APP_VERSION_FILE_CAP })}
          </p>
          {versions && versions.length === 0 ? (
            <p className="studio-create-history-empty">
              {tr('library.official.restoreOlderEmpty')}
            </p>
          ) : (
            <ul className="studio-create-history-list">
              {(versions ?? []).map((row) => (
                <li key={row.id}>
                  <button
                    type="button"
                    className="studio-create-history-row"
                    data-testid="create-history-version"
                    disabled={busy}
                    onClick={() => {
                      if (readVersionRecord) {
                        setViewingVersion(row)
                      } else {
                        setPending(row)
                      }
                    }}
                  >
                    <span className="studio-create-history-row-title">
                      {row.label || formatAppVersionWhen(row.createdAt, locale)}
                    </span>
                    {row.label ? (
                      <span className="studio-create-history-row-meta">
                        {formatAppVersionWhen(row.createdAt, locale)}
                      </span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {viewing ? (
        <div
          className="studio-create-plan-archive-subface"
          role="region"
          aria-label={viewingTitle}
          data-testid="create-plan-archive-subface"
        >
          <div className="studio-create-plan-archive-subface-head">
            <h3 className="studio-create-plan-archive-subface-title">
              {viewingTitle}
            </h3>
            <div className="studio-create-history-subface-actions">
              {viewing.kind === 'plan' &&
              !viewing.current &&
              viewing.plan &&
              onRestorePlan ? (
                <Button
                  size="sm"
                  variant="primary"
                  disabled={busy}
                  data-testid="create-plan-archive-restore"
                  onClick={() => setPendingPlanRestore(viewing.plan)}
                >
                  {tr('studio.history.plan.restore')}
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="ghost"
                data-testid="create-plan-archive-close"
                onClick={() => setViewing(null)}
              >
                {tr('chrome.common.close')}
              </Button>
            </div>
          </div>
          {viewing.kind === 'plan' && !viewing.current && planDiff ? (
            <div className="studio-create-history-tabs">
              <Button
                size="sm"
                variant={planTab === 'detail' ? 'primary' : 'ghost'}
                data-testid="create-plan-archive-tab-detail"
                onClick={() => setPlanTab('detail')}
              >
                {tr('studio.history.tab.detail')}
              </Button>
              <Button
                size="sm"
                variant={planTab === 'diff' ? 'primary' : 'ghost'}
                data-testid="create-plan-archive-tab-diff"
                onClick={() => setPlanTab('diff')}
              >
                {tr('studio.history.tab.diff')}
              </Button>
            </div>
          ) : null}
          <div className="studio-create-plan-archive-subface-body">
            {viewing.kind === 'spec' ? (
              <CreateSpecPanel spec={viewing.spec} readOnly />
            ) : planTab === 'diff' && planDiff ? (
              <div
                className="studio-create-history-diff"
                data-testid="create-plan-archive-diff"
              >
                {!planDiff.goalChanged &&
                planDiff.addedItems.length === 0 &&
                planDiff.removedItems.length === 0 ? (
                  <p className="studio-create-history-empty">
                    {tr('studio.history.diff.noChanges')}
                  </p>
                ) : (
                  <>
                    {planDiff.goalChanged ? (
                      <div className="studio-create-history-diff-group">
                        <h4 className="studio-create-history-diff-heading">
                          {tr('studio.history.diff.goal')}
                        </h4>
                        {planDiff.olderGoal ? (
                          <div className="studio-create-history-diff-item is-removed">
                            <span>- {planDiff.olderGoal}</span>
                          </div>
                        ) : null}
                        {planDiff.currentGoal ? (
                          <div className="studio-create-history-diff-item is-added">
                            <span>+ {planDiff.currentGoal}</span>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                    {planDiff.addedItems.length > 0 ? (
                      <div className="studio-create-history-diff-group">
                        <h4 className="studio-create-history-diff-heading">
                          {tr('studio.history.diff.added')}
                        </h4>
                        <ul className="studio-create-history-diff-list">
                          {planDiff.addedItems.map((label) => (
                            <li
                              key={label}
                              className="studio-create-history-diff-item is-added"
                            >
                              <span>+ {label}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                    {planDiff.removedItems.length > 0 ? (
                      <div className="studio-create-history-diff-group">
                        <h4 className="studio-create-history-diff-heading">
                          {tr('studio.history.diff.removed')}
                        </h4>
                        <ul className="studio-create-history-diff-list">
                          {planDiff.removedItems.map((label) => (
                            <li
                              key={label}
                              className="studio-create-history-diff-item is-removed"
                            >
                              <span>- {label}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </>
                )}
              </div>
            ) : (
              <CreatePlanPanel
                plan={viewing.plan}
                appName={app.name}
                readOnly
                onChange={noopPlanChange}
                onConfirm={noopConfirm}
              />
            )}
          </div>
        </div>
      ) : null}

      {viewingVersion ? (
        <div
          className="studio-create-plan-archive-subface"
          role="region"
          aria-label={
            viewingVersion.label ||
            formatAppVersionWhen(viewingVersion.createdAt, locale)
          }
          data-testid="create-version-detail-subface"
        >
          <div className="studio-create-plan-archive-subface-head">
            <h3 className="studio-create-plan-archive-subface-title">
              {viewingVersion.label
                ? `${viewingVersion.label} · ${formatAppVersionWhen(viewingVersion.createdAt, locale)}`
                : formatAppVersionWhen(viewingVersion.createdAt, locale)}
            </h3>
            <div className="studio-create-history-subface-actions">
              <Button
                size="sm"
                variant="primary"
                disabled={busy}
                data-testid="create-version-detail-restore"
                onClick={() => setPending(viewingVersion)}
              >
                {tr('library.official.restoreOlderAction')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                data-testid="create-version-detail-close"
                onClick={() => setViewingVersion(null)}
              >
                {tr('chrome.common.close')}
              </Button>
            </div>
          </div>
          <div className="studio-create-plan-archive-subface-body">
            {versionLoading ? (
              <p className="studio-create-history-empty">
                {tr('studio.history.version.loading')}
              </p>
            ) : !fileDiff ? (
              <p className="studio-create-history-empty">
                {tr('studio.history.version.unavailable')}
              </p>
            ) : fileDiff.length === 0 ? (
              <p className="studio-create-history-empty">
                {tr('studio.history.diff.noChanges')}
              </p>
            ) : (
              <div
                className="studio-create-history-diff"
                data-testid="create-version-diff"
              >
                <div className="studio-create-history-diff-group">
                  <h4 className="studio-create-history-diff-heading">
                    {tr('studio.history.diff.files')}
                  </h4>
                  <ul className="studio-create-history-diff-list">
                    {fileDiff.map((row) => (
                      <li
                        key={row.path}
                        className={`studio-create-history-diff-item ${
                          row.status === 'added'
                            ? 'is-added'
                            : row.status === 'removed'
                              ? 'is-removed'
                              : ''
                        }`}
                      >
                        <span>{row.path}</span>
                        <span className="studio-create-history-diff-delta">
                          {row.status === 'added'
                            ? `${tr('studio.history.diff.fileAdded')} +${row.addedLines}`
                            : row.status === 'removed'
                              ? `${tr('studio.history.diff.fileRemoved')} -${row.removedLines}`
                              : `${tr('studio.history.diff.fileModified')} +${row.addedLines} / -${row.removedLines}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {pendingPlanRestore ? (
        <Modal
          title={tr('studio.history.plan.restoreTitle')}
          busy={busy}
          confirmLabel={tr('studio.history.plan.restore')}
          confirmTestId="create-history-restore-plan-confirm"
          onCancel={() => setPendingPlanRestore(null)}
          onConfirm={() => {
            const target = pendingPlanRestore
            setPendingPlanRestore(null)
            setViewing(null)
            onRestorePlan?.(target)
          }}
        >
          <p>{tr('studio.history.plan.restoreConfirm')}</p>
        </Modal>
      ) : null}

      {pending ? (
        <Modal
          title={tr('library.official.restoreOlderTitle')}
          busy={busy}
          confirmLabel={tr('library.official.restoreOlderAction')}
          confirmTestId="create-history-restore-confirm"
          onCancel={() => setPending(null)}
          onConfirm={() => {
            const id = pending.id
            setPending(null)
            setViewingVersion(null)
            void onRestore(id)
          }}
        >
          <p>{tr('library.official.restoreOlderConfirm')}</p>
          <p>
            {pending.label
              ? `${pending.label} · ${formatAppVersionWhen(pending.createdAt, locale)}`
              : formatAppVersionWhen(pending.createdAt, locale)}
          </p>
        </Modal>
      ) : null}
    </div>
  )
}
