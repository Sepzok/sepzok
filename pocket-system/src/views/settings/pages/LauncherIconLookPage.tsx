import { useEffect, useState, type FormEvent } from 'react'
import { LauncherPreview } from '../../../components/LauncherPreview'
import { SettingsActionRow } from '../../../components/SettingsActionRow'
import { SettingsGroup } from '../../../components/SettingsGroup'
import { SettingsGroupItem } from '../../../components/SettingsGroupItem'
import { useT } from '../../../lib/i18n/react'
import {
  LAUNCHER_ICON_LOOK_RANGE,
  isDefaultLauncherIconLook,
  loadLauncherIconLook,
  resetLauncherIconLook,
  saveLauncherIconLook,
  subscribeLauncherIconLook,
  type LauncherIconLook,
} from '../../../lib/hostLauncherIconLook'

function formatGlyphScale(value: number): string {
  return `${Math.round(value * 100)}%`
}

function formatStrokeWidth(value: number): string {
  return value.toFixed(1)
}

function formatShadow(value: number): string {
  return `${Math.round(value * 100)}%`
}

type LookKey = keyof LauncherIconLook

const LOOK_CONTROLS: ReadonlyArray<{
  key: LookKey
  labelKey: string
  format: (value: number) => string
}> = [
  {
    key: 'glyphScale',
    labelKey: 'settings.iconLook.glyphScale',
    format: formatGlyphScale,
  },
  {
    key: 'strokeWidth',
    labelKey: 'settings.iconLook.strokeWidth',
    format: formatStrokeWidth,
  },
  {
    key: 'shadow',
    labelKey: 'settings.iconLook.shadow',
    format: formatShadow,
  },
]

function LookRange({ control, look }: {
  control: (typeof LOOK_CONTROLS)[number]
  look: LauncherIconLook
}) {
  const t = useT()
  const onRangeInput = (event: FormEvent<HTMLInputElement>) => {
    const value = Number(event.currentTarget.value)
    saveLauncherIconLook({ ...look, [control.key]: value })
  }

  const range = LAUNCHER_ICON_LOOK_RANGE[control.key]
  const value = look[control.key]
  return (
    <SettingsGroupItem>
      <div
        id={`launcher-icon-look-${control.key}-label`}
        className="launcher-icon-look-range-head"
      >
        <span className="settings-section-title">{t(control.labelKey)}</span>
        <span className="launcher-icon-look-range-value">{control.format(value)}</span>
      </div>
      <input
        type="range"
        className="launcher-icon-look-range-input"
        min={range.min}
        max={range.max}
        step={range.step}
        value={value}
        aria-labelledby={`launcher-icon-look-${control.key}-label`}
        data-testid={`launcher-icon-look-range-${control.key}`}
        onInput={onRangeInput}
      />
    </SettingsGroupItem>
  )
}

export function PersonalizationPreview({ look }: { look: LauncherIconLook }) {
  return (
    <SettingsGroup>
      <SettingsGroupItem>
        <LauncherPreview />
      </SettingsGroupItem>
      <LookRange control={LOOK_CONTROLS[0]} look={look} />
    </SettingsGroup>
  )
}

export function LauncherIconLookPage() {
  const t = useT()
  const [look, setLook] = useState(loadLauncherIconLook)

  useEffect(() => subscribeLauncherIconLook(setLook), [])

  return (
    <div className="settings-stack launcher-icon-look-page">
      <SettingsGroup title={t('settings.iconLook.group.preview')}>
        <SettingsGroupItem>
          <LauncherPreview />
        </SettingsGroupItem>
      </SettingsGroup>

      <SettingsGroup title={t('settings.iconLook.group.look')}>
        {LOOK_CONTROLS.map((control) => (
          <LookRange key={control.key} control={control} look={look} />
        ))}
        <SettingsActionRow
          title={t('settings.iconLook.reset')}
          disabled={isDefaultLauncherIconLook(look)}
          onClick={() => resetLauncherIconLook()}
          testId="launcher-icon-look-reset"
        />
      </SettingsGroup>
    </div>
  )
}