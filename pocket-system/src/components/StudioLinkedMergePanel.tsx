import { useCallback, useEffect, useMemo, useState } from 'react'
import { Button } from './Button'
import { useT } from '../lib/i18n/react'
import { getApp, putApp } from '../lib/db.ts'
import { type FileResolveChoice, type PendingMergeView } from '../lib/openApp/edition/index.ts'
import { confirmMerge, loadPendingMergeView } from '../lib/mineBridge.ts'
import type { PocketApp } from '../types'
import { recordAndSoftMessage } from '../lib/diagnostics/userFacingError.ts'

type Props = {
  app: PocketApp
  onApplied?: (next: PocketApp) => void
}

export function StudioLinkedMergePanel({ app, onApplied }: Props) {
  const t = useT()
  const packageKey = (app.packageKey || '').trim()
  const [view, setView] = useState<PendingMergeView | null>(null)
  const [choices, setChoices] = useState<Record<string, FileResolveChoice>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const reload = useCallback(() => {
    if (!packageKey) {
      setView(null)
      return
    }
    const next = loadPendingMergeView(
      packageKey,
      app.files || {},
      app.packageVersion || '1.0.0',
    )
    setView(next)
    setChoices({})
    setError('')
  }, [app.files, app.packageVersion, packageKey])

  useEffect(() => {
    reload()
  }, [reload])

  const conflictPaths = view?.unresolvedConflicts ?? []
  const autoRows = useMemo(
    () => (view?.rows ?? []).filter((r) => r.status !== 'conflict'),
    [view],
  )

  if (!view) return null

  const setChoice = (path: string, choice: FileResolveChoice) => {
    setChoices((prev) => ({ ...prev, [path]: choice }))
  }

  const apply = async (mode: 'ours' | 'theirs' | 'mixed') => {
    if (!view || busy) return
    setBusy(true)
    setError('')
    try {
      const result = confirmMerge({
        packageKey: view.packageKey,
        view,
        mode,
        choices: mode === 'mixed' ? choices : undefined,
      })
      if ('error' in result) {
        setError(t('studio.linkedMerge.needResolve'))
        return
      }
      const live = (await getApp(app.id)) ?? app
      const next: PocketApp = {
        ...live,
        files: result.files,
        packageVersion: result.packageVersion,
        updatedAt: Date.now(),
      }
      await putApp(next)
      onApplied?.(next)
      setView(null)
    } catch (err) {
      setError(recordAndSoftMessage(err, { tags: ['StudioLinkedMergePanel'] }))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section
      className="studio-linked-merge"
      data-testid="studio-linked-merge"
      aria-label={t('studio.linkedMerge.title')}
    >
      <header className="studio-linked-merge-head">
        <h2 className="studio-linked-merge-title">{t('studio.linkedMerge.title')}</h2>
        <p className="studio-linked-merge-sub">{t('studio.linkedMerge.body')}</p>
      </header>
      <div className="studio-linked-merge-actions">
        <Button
          size="sm"
          disabled={busy}
          onClick={() => void apply('ours')}
        >
          {t('studio.linkedMerge.keepMine')}
        </Button>
        <Button
          size="sm"
          disabled={busy}
          onClick={() => void apply('theirs')}
        >
          {t('studio.linkedMerge.takeTheirs')}
        </Button>
        <Button
          size="sm"
          variant="primary"
          disabled={busy || conflictPaths.some((p) => !choices[p])}
          onClick={() => void apply('mixed')}
        >
          {t('studio.linkedMerge.confirmMixed')}
        </Button>
      </div>
      {conflictPaths.length ? (
        <div className="studio-linked-merge-conflicts">
          <h3 className="studio-linked-merge-section">
            {t('studio.linkedMerge.conflicts', { n: String(conflictPaths.length) })}
          </h3>
          <ul className="studio-linked-merge-list">
            {conflictPaths.map((path) => {
              const row = view.rows.find((r) => r.path === path)
              const choice = choices[path]
              return (
                <li key={path} className="studio-linked-merge-item">
                  <div className="studio-linked-merge-path">{path}</div>
                  <div className="studio-linked-merge-pick">
                    <button
                      type="button"
                      className={
                        choice?.kind === 'ours'
                          ? 'studio-linked-merge-chip is-on'
                          : 'studio-linked-merge-chip'
                      }
                      onClick={() => setChoice(path, { kind: 'ours' })}
                    >
                      {t('studio.linkedMerge.fileMine')}
                    </button>
                    <button
                      type="button"
                      className={
                        choice?.kind === 'theirs'
                          ? 'studio-linked-merge-chip is-on'
                          : 'studio-linked-merge-chip'
                      }
                      onClick={() => setChoice(path, { kind: 'theirs' })}
                    >
                      {t('studio.linkedMerge.fileTheirs')}
                    </button>
                  </div>
                  {row?.ours != null && row?.theirs != null ? (
                    <details className="studio-linked-merge-diff">
                      <summary>{t('studio.linkedMerge.showDiff')}</summary>
                      <pre className="studio-linked-merge-pre" data-side="ours">
                        {row.ours.slice(0, 2000)}
                      </pre>
                      <pre className="studio-linked-merge-pre" data-side="theirs">
                        {row.theirs.slice(0, 2000)}
                      </pre>
                    </details>
                  ) : null}
                </li>
              )
            })}
          </ul>
        </div>
      ) : (
        <p className="studio-linked-merge-hint">
          {t('studio.linkedMerge.noConflicts', { n: String(autoRows.length) })}
        </p>
      )}
      <p className="studio-linked-merge-hint">{t('studio.linkedMerge.agentHint')}</p>
      {error ? (
        <p className="studio-linked-merge-error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  )
}
