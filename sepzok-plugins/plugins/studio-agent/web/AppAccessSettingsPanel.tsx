import { useCallback, useEffect, useState } from 'react'
import {
  listAppAccessGrants,
  revokeAppAccessScope,
  type AppAccessGrant,
  type AppAccessScope,
} from '../../../src/lib/appAccess/index.ts'
import { getApp } from '../../../src/lib/db'
import { recordAndKeepMessage } from '../../../src/lib/diagnostics/userFacingError.ts'
import { useT } from '../../../src/lib/i18n/react'
import { HostToast } from '../../../src/components/HostToast'
import { Modal } from '../../../src/components/Modal'
import { SettingsActionRow } from '../../../src/components/SettingsActionRow'
import { SettingsGroup } from '../../../src/components/SettingsGroup'

function formatTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString()
  } catch {
    return String(ts)
  }
}

type PendingRevoke = { targetAppId: string; scope: AppAccessScope }

function rowsForScope(grants: AppAccessGrant[], scope: AppAccessScope): AppAccessGrant[] {
  return grants.filter((g) => g.scopes.includes(scope))
}

/**
 * Revoke host-agent invoke / summarize_code grants (separate from gateway Agent LLM grants).
 */
export function AppAccessSettingsPanel() {
  const t = useT()
  const fail = (err: unknown) =>
    recordAndKeepMessage(err, '', { kind: 'host', tags: ['settings', 'app-access'] })
  const [grants, setGrants] = useState<AppAccessGrant[]>([])
  const [names, setNames] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busyKey, setBusyKey] = useState('')
  const [pending, setPending] = useState<PendingRevoke | null>(null)

  const reload = useCallback(async () => {
    const list = await listAppAccessGrants()
    setGrants(list)
    const map: Record<string, string> = {}
    await Promise.all(
      list.map(async (g) => {
        const app = await getApp(g.targetAppId)
        map[g.targetAppId] = app?.name || g.targetAppId
      }),
    )
    setNames(map)
  }, [])

  useEffect(() => {
    void reload().catch((err) => {
      setError(fail(err))
    })
  }, [reload])

  const revoke = async (targetAppId: string, scope: AppAccessScope) => {
    const key = `${targetAppId}:${scope}`
    setBusyKey(key)
    setError('')
    setMessage('')
    try {
      await revokeAppAccessScope(targetAppId, scope)
      setMessage(
        scope === 'invoke'
          ? t('settings.appAccess.msg.revoked.invoke')
          : t('settings.appAccess.msg.revoked.summarize'),
      )
      await reload()
    } catch (err) {
      setError(fail(err))
    } finally {
      setBusyKey('')
    }
  }

  const invokeRows = rowsForScope(grants, 'invoke')
  const summarizeRows = rowsForScope(grants, 'summarize_code')
  const empty = !invokeRows.length && !summarizeRows.length

  const renderGroup = (
    scope: AppAccessScope,
    rows: AppAccessGrant[],
    titleKey: string,
    metaKey: string,
  ) => {
    if (!rows.length) return null
    return (
      <SettingsGroup title={t(titleKey)}>
        {rows.map((g) => {
          const key = `${g.targetAppId}:${scope}`
          return (
            <SettingsActionRow
              key={key}
              title={names[g.targetAppId] || g.targetAppId}
              preview={t(metaKey, { time: formatTime(g.createdAt) })}
              danger
              disabled={Boolean(busyKey) && busyKey !== key}
              busy={busyKey === key}
              busyLabel={t('settings.common.loading')}
              onClick={() => setPending({ targetAppId: g.targetAppId, scope })}
            />
          )
        })}
      </SettingsGroup>
    )
  }

  return (
    <div className="settings-stack">
      <SettingsGroup footer={t('settings.appAccess.hint')} />
      <HostToast message={message} onDismiss={() => setMessage('')} />
      <HostToast
        message={error}
        tone="error"
        onDismiss={() => setError('')}
      />
      {empty ? (
        <SettingsGroup footer={t('settings.appAccess.empty')} />
      ) : (
        <>
          {renderGroup(
            'invoke',
            invokeRows,
            'settings.appAccess.group.invoke',
            'settings.appAccess.meta.invoke',
          )}
          {renderGroup(
            'summarize_code',
            summarizeRows,
            'settings.appAccess.group.summarize',
            'settings.appAccess.meta.summarize',
          )}
        </>
      )}
      {pending ? (
        <Modal
          title={t('settings.appAccess.confirmRevokeTitle')}
          confirmLabel={t('settings.common.revoke')}
          danger
          onConfirm={() => {
            const next = pending
            setPending(null)
            void revoke(next.targetAppId, next.scope)
          }}
          onCancel={() => setPending(null)}
        >
          <p>
            {t(
              pending.scope === 'invoke'
                ? 'settings.appAccess.confirmRevokeBody.invoke'
                : 'settings.appAccess.confirmRevokeBody.summarize',
              {
                name: names[pending.targetAppId] || pending.targetAppId,
              },
            )}
          </p>
        </Modal>
      ) : null}
    </div>
  )
}
