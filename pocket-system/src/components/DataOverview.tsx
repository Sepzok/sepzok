import { useEffect, useState } from 'react'
import { cloudListBackupSnapshots } from '../lib/cloud/index.ts'
import { officialNetworkAllowed } from '../lib/cloud/officialNetwork.ts'
import { hasLegalAccepted } from '../lib/cloud/serviceProfile.ts'
import { useBackupSession } from './useBackupSession.ts'
import { formatBackupSize } from '../lib/cloud/userBackup.ts'
import { useLocale, useT } from '../lib/i18n/react'
import { latestBackupTime, summarizeStorage } from '../lib/storageManager/summary.ts'
import { SettingsGroup } from './SettingsGroup'

export function BackupStatus() {
  const t = useT()
  const locale = useLocale()
  const generation = useBackupSession()
  const allowed = officialNetworkAllowed() && hasLegalAccepted()
  const [result, setResult] = useState<{
    generation: number
    latest: number | null | 'error'
  } | null>(null)
  useEffect(() => {
    if (!allowed || generation == null) {
      setResult(null)
      return
    }
    let active = true
    void cloudListBackupSnapshots()
      .then(({ snapshots }) => {
        if (active) setResult({ generation, latest: latestBackupTime(snapshots) })
      })
      .catch(() => {
        if (active) setResult({ generation, latest: 'error' })
      })
    return () => { active = false }
  }, [generation, allowed])

  if (generation == null) return t('settings.data.signIn')
  if (!allowed) return t('settings.data.viewBackup')
  if (result?.generation !== generation) return t('settings.common.loading')
  if (result.latest === 'error') return t('settings.data.backupFailed')
  if (result.latest == null) return t('settings.cloud.backup.empty')
  return t('settings.data.latest', { date: new Date(result.latest).toLocaleDateString(locale) })
}

type Totals = ReturnType<typeof summarizeStorage>

export function StorageOverview() {
  const t = useT()
  const [totals, setTotals] = useState<Totals | 'error' | null>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    void import('../lib/storageManager/inventory.ts')
      .then(({ gatherStorageInventory }) => active ? gatherStorageInventory() : null)
      .then((inventory) => {
        if (active && inventory) setTotals(summarizeStorage(inventory))
      })
      .catch(() => {
        if (active) setTotals('error')
      })
    return () => { active = false }
  }, [attempt])

  const size = (bytes: number | null) => {
    if (totals == null) return '—'
    if (bytes == null) return t('settings.data.unknown')
    return bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1)} GB` : formatBackupSize(bytes)
  }
  return (
    <SettingsGroup>
      <div className="settings-storage-summary" aria-live="polite" aria-busy={totals == null}>
        {totals === 'error' ? (
          <div className="settings-summary-error">
            {t('settings.data.failed')}
            <button
              type="button"
              onClick={() => {
                setTotals(null)
                setAttempt((n) => n + 1)
              }}
            >
              {t('settings.common.refresh')}
            </button>
          </div>
        ) : (
          <>
            <dl>
              <div>
                <dt>{t('settings.data.used')}</dt>
                <dd>{size(totals?.used ?? null)}</dd>
              </div>
              <div>
                <dt>{t('settings.data.reclaimable')}</dt>
                <dd>{size(totals?.reclaimable ?? null)}</dd>
              </div>
            </dl>
            <div className="settings-storage-meter" aria-hidden="true">
              {totals?.used && totals.reclaimable != null ? (
                <span style={{ width: `${100 * totals.reclaimable / totals.used}%` }} />
              ) : null}
            </div>
          </>
        )}
      </div>
    </SettingsGroup>
  )
}
