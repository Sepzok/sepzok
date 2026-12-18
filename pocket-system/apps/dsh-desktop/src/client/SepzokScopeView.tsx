import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react'
import { HostStartPanel } from '../../../shared/HostStartPanel.tsx'
import { isHostDown } from '../../../shared/sepzokHostGate.mjs'
import {
  buildLinkedRailUrl,
  createLightApp,
  getHostBase,
  isDshHomeOpenMineCloudMessage,
} from './bridgeClient.ts'
import { t, useT } from './i18n.ts'
import {
  LINKED_FOLDER_ID,
  MINE_FOLDER_ID,
  normalizeScopeFolderId,
} from './lightAppsContributor.ts'
import { openCloudAdminTab, openLinkedAdminTab } from './scopeAdminTabs.ts'
import {
  bindSepzokLinked,
  bindSepzokMine,
  selectSepzokAppForRun,
} from './sepzokScopeBind.ts'
import {
  consumeNeedAppForCreateError,
  subscribeCreateSeatRequest,
} from './createSeatRequest.ts'
import {
  enterCreateStudio,
  getCreateStudioGuest,
  leaveCreateStudio,
  subscribeCreateStudioGuest,
} from './enterCreateStudio.ts'
import { openLightAppRunTab } from './runTab.ts'
import { openMineCloudSurface } from './mineSurface.ts'
import { takePendingMineSelectApp } from './mineSelectApp.ts'
import { openRightTabAfterBind } from './safeOpenRightTab.ts'

export type SepzokScopeRow = {
  id: string
  displayTitle?: string
  title?: string
  groupKey?: string | null
  groupLabel?: string | null
  external?: boolean
}

export type SepzokScopeViewProps = {
  rows: readonly SepzokScopeRow[]
  narrow: boolean
  groupBy: string
  viewLocal: Record<string, unknown>
  setViewLocal: (patch: Record<string, unknown>) => void
  emptyHint?: string
  selectionFolderId?: string | null
  selectionProjectId?: string | null
}

function groupRows(rows: readonly SepzokScopeRow[], groupBy: string) {
  if (groupBy !== 'group') {
    return [{ key: 'all', label: '', rows: [...rows] }]
  }
  const map = new Map<string, { key: string; label: string; rows: SepzokScopeRow[] }>()
  for (const row of rows) {
    const key = row.groupKey || 'none'
    const label = row.groupLabel || (key === 'none' ? t('group.ungrouped') : key)
    if (!map.has(key)) map.set(key, { key, label, rows: [] })
    map.get(key)!.rows.push(row)
  }
  return [...map.values()]
}

/**
 * Sepzok 我的 / 互联：3栏左列轻应用列表（窄轨自绘）。
 * 中栏官方对话（磁盘 kit + Cursor）；右栏管理页 + 手机运行框。
 * 点应用只开右侧运行；中栏席位分段：对话 | 创作（订阅 main guest）。
 */
export function SepzokScopeView({
  rows,
  narrow,
  groupBy,
  viewLocal,
  setViewLocal,
  emptyHint,
  selectionFolderId,
}: SepzokScopeViewProps) {
  const translate = useT()
  const folderId = normalizeScopeFolderId(selectionFolderId || MINE_FOLDER_ID)
  const [frameError, setFrameError] = useState('')
  const [actionError, setActionError] = useState('')
  const [hostDown, setHostDown] = useState(false)
  const [creating, setCreating] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [createName, setCreateName] = useState('')
  const guest = useSyncExternalStore(
    subscribeCreateStudioGuest,
    getCreateStudioGuest,
    getCreateStudioGuest,
  )
  const createMode = Boolean(guest && String(guest.url || '').trim())
  const selectedAppId =
    typeof viewLocal.selectedAppId === 'string' ? viewLocal.selectedAppId : ''
  const selectedTitle = useMemo(() => {
    if (!selectedAppId) return ''
    const row = rows.find((r) => r.id === selectedAppId)
    return row?.displayTitle || row?.title || selectedAppId
  }, [rows, selectedAppId])

  // Scope ladder + sidecar, then open admin tab after bind (never race openTab
  // before companion hangar). openTab failures stay in-rail — do not leave SV.
  useEffect(() => {
    let cancelled = false
    const report = (err: unknown) => {
      if (cancelled) return
      if (isHostDown(err)) {
        setHostDown(true)
        setActionError('')
        return
      }
      setActionError(
        translate('error.developSession', {
          detail: err instanceof Error ? err.message : String(err),
        }),
      )
    }
    const reportTab = (detail: string) => {
      if (cancelled) return
      setActionError(translate('error.rightTabOpen', { detail }))
    }

    if (folderId === LINKED_FOLDER_ID) {
      void openRightTabAfterBind(bindSepzokLinked, openLinkedAdminTab)
        .then((result) => {
          if (!result.ok) reportTab(result.error)
        })
        .catch(report)
      return () => {
        cancelled = true
      }
    }
    if (folderId !== MINE_FOLDER_ID) return
    if (selectedAppId) {
      // Keep a right tab after remount: run surface for the sticky app.
      // Conversation stays on sepzok:mine (selectSepzokAppForRun).
      void openRightTabAfterBind(
        () => selectSepzokAppForRun(selectedAppId),
        () => openLightAppRunTab(selectedAppId, selectedTitle || undefined),
      )
        .then((result) => {
          if (!result.ok) reportTab(result.error)
        })
        .catch(report)
      return () => {
        cancelled = true
      }
    }
    void openRightTabAfterBind(bindSepzokMine, openCloudAdminTab)
      .then((result) => {
        if (!result.ok) reportTab(result.error)
      })
      .catch(report)
    return () => {
      cancelled = true
    }
  }, [folderId, selectedAppId, selectedTitle, translate])

  const openApp = useCallback(
    async (appId: string, titleHint?: string) => {
      const id = String(appId || '').trim()
      if (!id) return
      setActionError('')
      setViewLocal({ selectedAppId: id })
      const row = rows.find((r) => r.id === id)
      const title = titleHint || row?.displayTitle || row?.title || id
      // Right track: phone run. Middle: retarget Studio if already in create.
      try {
        if (isCreateStudioActiveNow()) {
          enterCreateStudio(id)
        } else {
          leaveCreateStudio()
        }
        await selectSepzokAppForRun(id)
        const tab = await openLightAppRunTab(id, title)
        if (!tab.ok) {
          setActionError(translate('error.rightTabOpen', { detail: tab.error }))
        }
      } catch (err) {
        if (isHostDown(err)) {
          setHostDown(true)
          setActionError('')
        } else {
          setActionError(err instanceof Error ? err.message : String(err))
        }
      }
    },
    [rows, setViewLocal, translate],
  )

  const onSeatChat = useCallback(() => {
    setActionError('')
    leaveCreateStudio()
  }, [])

  const onSeatCreate = useCallback(() => {
    const id = String(selectedAppId || '').trim()
    if (!id) {
      setActionError(translate('error.needAppForCreate'))
      return
    }
    setActionError('')
    try {
      enterCreateStudio(id)
    } catch (err) {
      if (isHostDown(err)) {
        setHostDown(true)
        setActionError('')
      } else {
        setActionError(err instanceof Error ? err.message : String(err))
      }
    }
  }, [selectedAppId, translate])

  // Desktop Edit: after activateFolder(我的), select the pending app in the rail.
  useEffect(() => {
    if (folderId !== MINE_FOLDER_ID) return
    const pending = takePendingMineSelectApp()
    if (!pending) return
    void openApp(pending.appId, pending.title)
  }, [folderId, openApp])

  // Space-home「进入创作」无选中应用：错误落在范围列表（含已在我的时的订阅）。
  useEffect(() => {
    const syncNeedApp = () => {
      if (folderId !== MINE_FOLDER_ID) return
      if (!consumeNeedAppForCreateError()) return
      setActionError(translate('error.needAppForCreate'))
    }
    syncNeedApp()
    return subscribeCreateSeatRequest(syncNeedApp)
  }, [folderId, translate])

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (!isDshHomeOpenMineCloudMessage(event.data)) return
      openMineCloudSurface()
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  const railUrl = useMemo(() => {
    if (folderId === LINKED_FOLDER_ID) return buildLinkedRailUrl()
    return ''
  }, [folderId])

  useEffect(() => {
    setFrameError('')
  }, [railUrl])

  async function onCreateApp() {
    if (creating) return
    const trimmed = String(createName || '').trim()
    if (!trimmed) {
      setActionError(translate('error.needAppName'))
      return
    }
    setCreating(true)
    setActionError('')
    try {
      const created = await createLightApp(trimmed)
      setViewLocal({ selectedAppId: created.id })
      await selectSepzokAppForRun(created.id)
      const tab = await openLightAppRunTab(created.id, created.name)
      if (!tab.ok) {
        setActionError(translate('error.rightTabOpen', { detail: tab.error }))
      }
      setCreateName('')
      setCreateOpen(false)
      window.dispatchEvent(new Event('sepzok-dsh-apps-changed'))
    } catch (err) {
      if (isHostDown(err)) {
        setHostDown(true)
        setActionError('')
      } else {
        setActionError(err instanceof Error ? err.message : String(err))
      }
    } finally {
      setCreating(false)
    }
  }

  if (folderId === LINKED_FOLDER_ID) {
    return (
      <div
        className="sepzok-dsh-scope-rail"
        data-testid="sepzok-scope-view"
        data-folder={folderId}
      >
        {hostDown ? (
          <HostStartPanel
            status={translate('error.hostDown')}
            startLabel={translate('chrome.startHost')}
            failLabel={translate('chrome.startHostFailed')}
            hostBase={getHostBase()}
            onStarted={() => setHostDown(false)}
          />
        ) : null}
        {frameError ? (
          <p className="sepzok-dsh-error" data-testid="sepzok-scope-rail-error">
            {frameError}
          </p>
        ) : null}
        <iframe
          key={railUrl}
          className="sepzok-dsh-scope-rail-frame"
          title={translate('frame.linkedApps')}
          src={railUrl}
          data-testid="sepzok-scope-rail-frame"
          onError={() => setFrameError(translate('error.railLoad'))}
        />
      </div>
    )
  }

  const groups = groupRows(rows, groupBy)

  return (
    <div
      className="sepzok-dsh-scope-list"
      data-testid="sepzok-scope-view"
      data-folder={folderId}
      data-narrow={narrow ? 'true' : 'false'}
      data-seat-mode={createMode ? 'create' : 'chat'}
    >
      <div
        className="sepzok-dsh-scope-seat-mode"
        role="group"
        aria-label={translate('chrome.seatModeAria')}
        data-testid="sepzok-scope-seat-mode"
      >
        <button
          type="button"
          className={
            createMode
              ? 'sepzok-dsh-scope-seat-btn'
              : 'sepzok-dsh-scope-seat-btn sepzok-dsh-scope-seat-btn-active'
          }
          data-testid="sepzok-scope-seat-chat"
          data-active={createMode ? 'false' : 'true'}
          aria-pressed={!createMode}
          onClick={onSeatChat}
        >
          {translate('chrome.seatChat')}
        </button>
        <button
          type="button"
          className={
            createMode
              ? 'sepzok-dsh-scope-seat-btn sepzok-dsh-scope-seat-btn-active'
              : 'sepzok-dsh-scope-seat-btn'
          }
          data-testid="sepzok-scope-seat-create"
          data-active={createMode ? 'true' : 'false'}
          aria-pressed={createMode}
          onClick={onSeatCreate}
        >
          {translate('chrome.seatCreate')}
        </button>
      </div>
      <div className="sepzok-dsh-scope-toolbar" data-testid="sepzok-scope-toolbar">
        <p className="sepzok-dsh-scope-current" data-testid="sepzok-scope-current">
          {selectedTitle
            ? translate('chrome.currentApp', { name: selectedTitle })
            : translate('chrome.currentAppNone')}
        </p>
        <button
          type="button"
          className="sepzok-dsh-scope-create"
          data-testid="sepzok-scope-create"
          disabled={creating}
          aria-expanded={createOpen}
          onClick={() => {
            setActionError('')
            setCreateOpen((v) => !v)
          }}
        >
          {translate('chrome.createApp')}
        </button>
      </div>
      {createOpen ? (
        <form
          className="sepzok-dsh-scope-create-form"
          data-testid="sepzok-scope-create-form"
          onSubmit={(event) => {
            event.preventDefault()
            void onCreateApp()
          }}
        >
          <input
            className="sepzok-dsh-scope-create-input"
            data-testid="sepzok-scope-create-input"
            type="text"
            value={createName}
            maxLength={64}
            placeholder={translate('chrome.createAppPrompt')}
            disabled={creating}
            autoFocus
            onChange={(event) => setCreateName(event.target.value)}
          />
          <button
            type="submit"
            className="sepzok-dsh-scope-create-submit"
            data-testid="sepzok-scope-create-submit"
            disabled={creating}
          >
            {creating ? translate('chrome.createAppBusy') : translate('chrome.createApp')}
          </button>
        </form>
      ) : null}
      {hostDown ? (
        <HostStartPanel
          status={translate('error.hostDown')}
          startLabel={translate('chrome.startHost')}
          failLabel={translate('chrome.startHostFailed')}
          hostBase={getHostBase()}
          onStarted={() => setHostDown(false)}
        />
      ) : null}
      {actionError && !hostDown ? (
        <p className="sepzok-dsh-error" data-testid="sepzok-scope-action-error">
          {actionError}
        </p>
      ) : null}
      {rows.length === 0 ? (
        <p className="sepzok-dsh-empty" data-testid="sepzok-scope-empty">
          {emptyHint || translate('empty.mineApps')}
        </p>
      ) : (
        <ul className="sepzok-dsh-scope-ul">
          {groups.map((group) => (
            <Fragment key={group.key}>
              {groupBy === 'group' && group.label ? (
                <li className="sepzok-dsh-scope-group" data-testid="sepzok-scope-group">
                  {group.label}
                </li>
              ) : null}
              {group.rows.map((row) => {
                const selected = selectedAppId === row.id
                return (
                  <li key={row.id} className="sepzok-dsh-scope-row-wrap">
                    <button
                      type="button"
                      className={
                        selected
                          ? 'sepzok-dsh-scope-row sepzok-dsh-scope-row-selected'
                          : 'sepzok-dsh-scope-row'
                      }
                      data-testid="sepzok-scope-app-row"
                      data-app={row.id}
                      data-selected={selected ? 'true' : 'false'}
                      aria-pressed={selected}
                      onClick={() => void openApp(row.id)}
                    >
                      {row.displayTitle || row.title || row.id}
                    </button>
                  </li>
                )
              })}
            </Fragment>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Read guest at click time (not closure of openApp mount). */
function isCreateStudioActiveNow(): boolean {
  const guest = getCreateStudioGuest()
  return Boolean(guest && String(guest.url || '').trim())
}
