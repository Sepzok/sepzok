import { useState } from 'react'
import { Modal } from '../../../../src/components/Modal'
import { useT } from '../../../../src/lib/i18n/react'
import { getMineShareScope, mineAppPackageKey, setMineShareScope, type MineShareScope } from '../../../../src/lib/mineBridge.ts'
import { listMineHomePeerDevices, registerMineSyncNativeHints, type MineDevice } from '../../../../src/lib/mineBridge.ts'
import type { PocketApp } from '../../../../src/types'

type Translate = (key: string, vars?: Record<string, string | number>) => string

/** One-line summary of who an app is shared with (for menu rows). */
export function shareScopeSummaryLabel(
  scope: MineShareScope,
  peers: MineDevice[],
  t: Translate,
): string {
  if (scope.mode === 'all') return t('chrome.home.shareToMineNodesSummaryAll')
  if (scope.mode === 'none') return t('chrome.home.shareToMineNodesSummaryNone')
  const ids = new Set(scope.peerIds ?? [])
  const names = peers.filter((p) => ids.has(p.deviceId)).map((p) => p.name)
  if (names.length === 0) {
    return t('chrome.home.shareToMineNodesSummaryNone')
  }
  if (names.length <= 2) {
    return t('chrome.home.shareToMineNodesSummaryPeers', {
      names: names.join('、'),
    })
  }
  return t('chrome.home.shareToMineNodesSummaryCount', {
    count: names.length,
  })
}

export function scopeFromPeerSelection(
  selected: Set<string>,
  peerIds: string[],
): MineShareScope {
  if (peerIds.length > 0 && selected.size >= peerIds.length) {
    return { mode: 'all' }
  }
  if (selected.size === 0) return { mode: 'none' }
  return { mode: 'peers', peerIds: [...selected] }
}

/** Menu row label: 「共享到我的设备（范围）」. Peers are read at call time. */
export function shareToMineMenuLabel(app: PocketApp, t: Translate): string {
  const summary = shareScopeSummaryLabel(
    getMineShareScope(mineAppPackageKey(app)),
    listMineHomePeerDevices(),
    t,
  )
  return `${t('chrome.home.shareToMineNodes')}（${summary}）`
}

type DraftMode = 'all' | 'none' | 'peers'

/**
 * Picker for which of my devices receive one app. Shared by the home sheet
 * and the apps page menu; peers are read when the picker opens.
 */
export function MineShareScopeModal({
  app,
  onClose,
}: {
  app: PocketApp
  onClose: () => void
}) {
  const t = useT()
  const key = mineAppPackageKey(app)
  const [peers] = useState<MineDevice[]>(() => listMineHomePeerDevices())
  const peerIds = peers.map((p) => p.deviceId)
  const [mode, setMode] = useState<DraftMode>(
    () => getMineShareScope(key).mode,
  )
  const [selected, setSelected] = useState<Set<string>>(() => {
    const scope = getMineShareScope(key)
    if (scope.mode === 'peers') return new Set(scope.peerIds ?? [])
    return scope.mode === 'all' ? new Set(peerIds) : new Set()
  })

  return (
    <Modal
      title={t('chrome.home.shareToMineNodesTitle')}
      confirmLabel={t('chrome.home.shareToMineNodesConfirm')}
      cancelLabel={t('prompts.modal.cancel')}
      onConfirm={() => {
        let next: MineShareScope
        if (mode === 'all') next = { mode: 'all' }
        else if (mode === 'none') next = { mode: 'none' }
        else next = scopeFromPeerSelection(selected, peerIds)
        setMineShareScope(key, next)
        onClose()
        // Rebuild native mine_packages union (empty allowlist = no export).
        void registerMineSyncNativeHints()
      }}
      onCancel={onClose}
    >
      <div
        className="mine-share-scope-picker"
        data-testid="mine-share-scope"
        data-package-key={key}
      >
        <button
          type="button"
          className={`mine-share-scope-option${mode === 'all' ? ' is-on' : ''}`}
          onClick={() => {
            setMode('all')
            setSelected(new Set(peerIds))
          }}
        >
          {t('chrome.home.shareToMineNodesAll')}
        </button>
        <button
          type="button"
          className={`mine-share-scope-option${mode === 'none' ? ' is-on' : ''}`}
          onClick={() => {
            setMode('none')
            setSelected(new Set())
          }}
        >
          {t('chrome.home.shareToMineNodesNone')}
        </button>
        {peers.length === 0 ? (
          <p className="mine-share-scope-empty">
            {t('chrome.home.shareToMineNodesEmpty')}
          </p>
        ) : (
          <ul className="mine-share-scope-peers">
            {peers.map((peer) => {
              const on =
                mode === 'all' ||
                (mode === 'peers' && selected.has(peer.deviceId))
              return (
                <li key={peer.deviceId}>
                  <button
                    type="button"
                    className={`mine-share-scope-option${on ? ' is-on' : ''}`}
                    onClick={() => {
                      const next = new Set(selected)
                      if (mode === 'all') for (const id of peerIds) next.add(id)
                      if (mode === 'none') next.clear()
                      if (next.has(peer.deviceId)) next.delete(peer.deviceId)
                      else next.add(peer.deviceId)
                      setSelected(next)
                      setMode(scopeFromPeerSelection(next, peerIds).mode)
                    }}
                  >
                    {peer.name}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </Modal>
  )
}
