import { useEffect, useState } from 'react'
import { SettingsActionRow } from './SettingsActionRow'
import { SettingsGroup } from './SettingsGroup'
import { SettingsToggleRow } from './SettingsToggleRow'
import { useLocale, useT } from '../lib/i18n/react'
import {
  clearNetworkAudit,
  isNetworkBlocked,
  listNetworkAuditEntries,
  setNetworkBlocked,
  subscribeNetworkAudit,
  type NetworkAuditEntry,
} from '../lib/networkAudit/index.ts'

interface Props {
  onMessage?: (msg: string) => void
}

function sourceLabel(
  entry: NetworkAuditEntry,
  t: (key: string, params?: { id: string }) => string,
): string {
  if (entry.source === 'app') {
    return entry.appId
      ? t('settings.networkAudit.source.appNamed', { id: entry.appId })
      : t('settings.networkAudit.source.app')
  }
  if (entry.source === 'native') return t('settings.networkAudit.source.native')
  return t('settings.networkAudit.source.host')
}

export function NetworkAuditSettingsPanel({
  onMessage,
}: Props) {
  const t = useT()
  const locale = useLocale()
  const [blocked, setBlocked] = useState(isNetworkBlocked)
  const [entries, setEntries] = useState<NetworkAuditEntry[]>(listNetworkAuditEntries)

  useEffect(() => {
    const refresh = () => {
      setBlocked(isNetworkBlocked())
      setEntries(listNetworkAuditEntries())
    }
    refresh()
    return subscribeNetworkAudit(refresh)
  }, [])

  return (
    <div className="settings-stack">
      <SettingsGroup>
        <SettingsToggleRow
          title={t('settings.networkAudit.block')}
          hint={t('settings.networkAudit.blockHint')}
          checked={blocked}
          onChange={(next) => {
            setNetworkBlocked(next)
            setBlocked(next)
          }}
        />
      </SettingsGroup>

      <SettingsGroup
        title={t('settings.networkAudit.logTitle')}
        footer={
          entries.length === 0 ? t('settings.networkAudit.empty') : undefined
        }
      >
        {entries.length > 0 ? (
          <ul className="network-audit-list">
            {entries.map((entry) => (
              <li key={entry.id} className="network-audit-item">
                <div className="network-audit-item-head">
                  <strong>
                    {entry.method}{' '}
                    {t(`settings.networkAudit.outcome.${entry.outcome}`)}
                  </strong>
                  <span>{new Date(entry.ts).toLocaleString(locale)}</span>
                </div>
                <div className="network-audit-url">{entry.url}</div>
                <div className="network-audit-meta">
                  {sourceLabel(entry, t)}
                  {typeof entry.status === 'number' ? ` · ${entry.status}` : ''}
                </div>
              </li>
            ))}
          </ul>
        ) : null}
        <SettingsActionRow
          title={t('settings.networkAudit.clear')}
          disabled={entries.length === 0}
          onClick={() => {
            clearNetworkAudit()
            setEntries([])
            onMessage?.(t('settings.networkAudit.cleared'))
          }}
        />
      </SettingsGroup>
    </div>
  )
}
