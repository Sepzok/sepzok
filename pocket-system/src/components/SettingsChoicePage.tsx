import { SettingsChoiceRow, type SettingsChoiceRowProps } from './SettingsChoiceRow'

export interface SettingsChoiceItem {
  id: string
  label: string
  hint?: string
}

interface Props {
  items: readonly SettingsChoiceItem[]
  value: string
  onChange: (id: string) => void
}

/** Checkmark list for single-choice settings (language, mode, …). */
export function SettingsChoicePage({ items, value, onChange }: Props) {
  return (
    <div className="settings-group-card">
      {items.map((item) => (
        <SettingsChoiceRow
          key={item.id}
          title={item.label}
          preview={item.hint}
          selected={item.id === value}
          onClick={() => onChange(item.id)}
        />
      ))}
    </div>
  )
}

export type { SettingsChoiceRowProps }
