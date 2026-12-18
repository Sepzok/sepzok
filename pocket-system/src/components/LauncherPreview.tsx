import { useMemo } from 'react'
import { AppIconBadge } from './AppIconBadge'
import { APP_ICON_PAINT_PRESETS } from '../lib/appIcons/paintPresets'
import { useT } from '../lib/i18n/react'

const PREVIEW_ICONS = [
  { iconId: 'wallet', paintId: 'rose', labelKey: 'settings.iconLook.preview.wallet' },
  { iconId: 'clock', paintId: 'amber', labelKey: 'settings.iconLook.preview.clock' },
  { iconId: 'cart', paintId: 'sky', labelKey: 'settings.iconLook.preview.cart' },
  { iconId: 'tools', paintId: 'teal', labelKey: 'settings.iconLook.preview.tools' },
] as const

function paintForPreset(id: string) {
  const preset = APP_ICON_PAINT_PRESETS.find((row) => row.id === id)
  if (!preset) {
    throw new Error(`missing icon paint preset: ${id}`)
  }
  return preset
}

export function LauncherPreview({ compact = false }: { compact?: boolean }) {
  const t = useT()
  const previewItems = useMemo(
    () =>
      PREVIEW_ICONS.map((row) => {
        const paint = paintForPreset(row.paintId)
        return {
          ...row,
          icon: {
            kind: 'catalog' as const,
            id: row.iconId,
            color: paint.color,
            background: paint.background,
          },
        }
      }),
    [],
  )

  return (
    <div className="launcher-icon-look-preview" data-testid="launcher-icon-look-preview">
      {previewItems.map((item) => (
        <div key={item.iconId} className="launcher-icon-look-preview-cell">
          <AppIconBadge icon={item.icon} glass size={compact ? 32 : 56} label={t(item.labelKey)} />
          {compact ? null : <span className="apps-icon-name">{t(item.labelKey)}</span>}
        </div>
      ))}
    </div>
  )
}
