import { useEffect, useState } from 'react'
import { useT } from '../lib/i18n/react'
import {
  listThemeMetas,
  loadThemeId,
  selectTheme,
  themeIdFromSkinId,
  type ThemeId,
  type ThemeMeta,
} from '../lib/themes'
import { subscribeSkinId } from '../lib/skin'
import { hydrateUserSkins } from '../lib/userSkins'
import { recordAndSoftMessage } from '../lib/diagnostics/userFacingError.ts'

interface Props {
  /** Card grid (settings) vs compact list (bottom-bar / menu panel). */
  variant?: 'cards' | 'list'
  disabled?: boolean
  onSelected?: (id: ThemeId, warning?: string | null) => void
  onError?: (message: string) => void
  className?: string
  /** Bump to refresh user theme list after create/import/delete. */
  refreshToken?: number
  /** Shipping theme page: builtin chrome packs only (no AI user skins). */
  builtinOnly?: boolean
}

function themesForPicker(builtinOnly: boolean): ThemeMeta[] {
  const all = listThemeMetas()
  return builtinOnly ? all.filter((row) => row.kind === 'builtin') : all
}

export function SkinPicker({
  variant = 'cards',
  disabled = false,
  onSelected,
  onError,
  className,
  refreshToken = 0,
  builtinOnly = false,
}: Props) {
  const t = useT()
  const [active, setActive] = useState<ThemeId>(() => loadThemeId())
  const [busy, setBusy] = useState(false)
  const [themes, setThemes] = useState<ThemeMeta[]>(() =>
    themesForPicker(builtinOnly),
  )

  useEffect(
    () => subscribeSkinId((id) => setActive(themeIdFromSkinId(id))),
    [],
  )

  useEffect(() => {
    void hydrateUserSkins()
      .then(() => setThemes(themesForPicker(builtinOnly)))
      .catch((err) => {
        onError?.(recordAndSoftMessage(err, { tags: ['SkinPicker'] }))
      })
  }, [refreshToken, onError, builtinOnly])

  const choose = async (id: ThemeId) => {
    if (busy || disabled || id === active) {
      onSelected?.(id, null)
      return
    }
    setBusy(true)
    try {
      const warning = await selectTheme(id)
      setActive(id)
      onSelected?.(id, warning)
    } catch (err) {
      onError?.(recordAndSoftMessage(err, { tags: ['SkinPicker'] }))
    } finally {
      setBusy(false)
    }
  }

  const renderIcon = (theme: ThemeMeta) => (
    <span
      className="theme-swatch"
      style={{ background: theme.icon }}
      aria-hidden="true"
    />
  )

  if (variant === 'list') {
    return (
      <section
        className={`host-group${className ? ` ${className}` : ''}`}
        role="listbox"
        aria-label={t('settings.page.homeAppearance')}
      >
        {themes.map((theme) => {
          const selected = theme.id === active
          return (
            <button
              key={theme.id}
              type="button"
              role="option"
              aria-selected={selected}
              className={`host-cell${selected ? ' is-active' : ''}`}
              disabled={busy || disabled}
              onClick={() => void choose(theme.id)}
            >
              <span className="theme-cell-main">
                {renderIcon(theme)}
                <span>
                  <strong>
                    {theme.label}
                    {theme.kind === 'user' ? t('chrome.skin.customSuffix') : ''}
                  </strong>
                  <em className="host-cell-hint">{theme.description}</em>
                </span>
              </span>
              {selected ? (
                <span className="host-cell-meta">{t('chrome.common.inUse')}</span>
              ) : null}
            </button>
          )
        })}
      </section>
    )
  }

  return (
    <div
      className={`home-preset-grid${className ? ` ${className}` : ''}`}
      role="listbox"
      aria-label={t('settings.page.homeAppearance')}
    >
      {themes.map((theme) => {
        const selected = theme.id === active
        return (
          <button
            key={theme.id}
            type="button"
            role="option"
            aria-selected={selected}
            className={`home-preset-card${selected ? ' is-active' : ''}`}
            disabled={busy || disabled}
            onClick={() => void choose(theme.id)}
          >
            {renderIcon(theme)}
            <strong>
              {theme.label}
              {theme.kind === 'user' ? t('chrome.skin.customSuffix') : ''}
            </strong>
            <span>{theme.description}</span>
            {selected ? <em>{t('chrome.common.inUse')}</em> : null}
          </button>
        )
      })}
    </div>
  )
}
