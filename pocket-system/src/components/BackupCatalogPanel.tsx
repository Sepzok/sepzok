import { SettingsGroup } from './SettingsGroup'
import { SettingsToggleRow } from './SettingsToggleRow'
import type { BackupCatalogCategory, BackupCatalogItem } from '../lib/cloud/backupCatalog.ts'
import { useT } from '../lib/i18n/react'

const CATEGORY_ORDER: BackupCatalogCategory[] = [
  'apps',
  'sessions',
  'journal',
  'grants',
  'settings',
  'reminders',
  'extras',
]

interface Props {
  items: BackupCatalogItem[]
  selected: ReadonlySet<string>
  estimateLabel?: string
  disabled?: boolean
  onToggle: (id: string, checked: boolean) => void
}

export function BackupCatalogPanel({
  items,
  selected,
  estimateLabel,
  disabled,
  onToggle,
}: Props) {
  const t = useT()
  return (
    <div className="settings-stack">
      {estimateLabel ? (
        <p className="settings-section-preview">{estimateLabel}</p>
      ) : null}
      {CATEGORY_ORDER.map((category) => {
        const rows = items.filter((item) => item.category === category)
        if (!rows.length) return null
        return (
          <SettingsGroup
            key={category}
            title={t(`settings.localData.catalog.${category}`)}
          >
            {rows.map((item) => (
              <SettingsToggleRow
                key={item.id}
                title={item.title}
                hint={item.subtitle}
                checked={selected.has(item.id)}
                disabled={disabled}
                onChange={(checked) => onToggle(item.id, checked)}
              />
            ))}
          </SettingsGroup>
        )
      })}
    </div>
  )
}
