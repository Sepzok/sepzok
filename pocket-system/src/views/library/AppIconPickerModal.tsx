import { useEffect, useMemo, useRef, useState } from 'react'
import { AppIconBadge } from '../../components/AppIconBadge'
import { Field, TextInput } from '../../components/Field'
import { Modal } from '../../components/Modal'
import { DEFAULT_APP_ICON_ID, listAppIcons } from '../../lib/appIcons/catalog.ts'
import { ensureIconPaths, searchIconifyIcons } from '../../lib/appIcons/iconCache.ts'
import {
  APP_ICON_PAINT_PRESETS,
  contrastInkForBackground,
  defaultPaintPreset,
  normalizeIconPaintHex,
} from '../../lib/appIcons/paintPresets.ts'
import { useT } from '../../lib/i18n/react'
import type { AppIcon } from '../../types'

type PickableIcon = {
  id: string
  title: string
}

function initialPickerState(
  current: AppIcon | null | undefined,
  seeds: PickableIcon[],
): {
  id: string
  color: string
  background: string
} {
  const preset = defaultPaintPreset()
  const fallbackId = seeds[0]?.id ?? DEFAULT_APP_ICON_ID
  const id =
    current?.kind === 'catalog' && current.id.trim() ? current.id : fallbackId
  const background =
    normalizeIconPaintHex(current?.background) ?? preset.background
  const fromCurrent = normalizeIconPaintHex(current?.color)
  const matched = APP_ICON_PAINT_PRESETS.find((row) => row.background === background)
  const color = fromCurrent ?? matched?.color ?? contrastInkForBackground(background)
  return { id, color, background }
}

export function AppIconPickerModal({
  current,
  busy = false,
  onCancel,
  onPick,
}: {
  current?: AppIcon | null
  busy?: boolean
  onCancel: () => void
  onPick: (icon: AppIcon) => void
}) {
  const t = useT()
  const seeds = useMemo(() => listAppIcons(), [])
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<PickableIcon[] | null>(null)
  const [searching, setSearching] = useState(false)
  const confirming = useRef(false)
  const initial = useRef(initialPickerState(current, seeds)).current

  const [selectedId, setSelectedId] = useState(initial.id)
  const [color, setColor] = useState(initial.color)
  const [background, setBackground] = useState(initial.background)

  const colorHex = normalizeIconPaintHex(color)
  const backgroundHex = normalizeIconPaintHex(background)
  const canConfirm = Boolean(selectedId && colorHex && backgroundHex && !busy)

  useEffect(() => {
    if (!busy) confirming.current = false
  }, [busy])

  useEffect(() => {
    const q = query.trim()
    if (!q) {
      setHits(null)
      setSearching(false)
      return
    }
    let cancelled = false
    setSearching(true)
    const timer = window.setTimeout(() => {
      void searchIconifyIcons(q)
        .then((rows) => {
          if (cancelled) return
          setHits(rows.map((row) => ({ id: row.id, title: row.id })))
          for (const row of rows) void ensureIconPaths(row.id)
        })
        .catch(() => {
          if (cancelled) return
          setHits([])
        })
        .finally(() => {
          if (!cancelled) setSearching(false)
        })
    }, 200)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [query])

  const icons = hits ?? seeds
  const empty = Boolean(query.trim()) && !searching && icons.length === 0

  const previewIcon: AppIcon = {
    kind: 'catalog',
    id: selectedId || seeds[0]?.id || 'calendar',
    color: colorHex ?? color,
    background: backgroundHex ?? background,
  }

  const handlePairPick = (backgroundHexValue: string, colorHexValue: string) => {
    const plate = normalizeIconPaintHex(backgroundHexValue)
    const ink = normalizeIconPaintHex(colorHexValue)
    if (!plate || !ink) return
    setBackground(plate)
    setColor(ink)
  }

  const handleConfirm = () => {
    if (!canConfirm || confirming.current) return
    confirming.current = true
    onPick({
      kind: 'catalog',
      id: selectedId,
      color: colorHex!,
      background: backgroundHex!,
    })
  }

  return (
    <Modal
      title={t('library.iconPicker.title')}
      busy={busy}
      className="app-icon-picker-modal"
      confirmLabel={t('library.iconPicker.confirm')}
      confirmDisabled={!canConfirm}
      onConfirm={handleConfirm}
      onCancel={onCancel}
    >
      <div
        className="app-icon-picker-preview"
        aria-label={t('library.iconPicker.previewAria')}
      >
        <AppIconBadge icon={previewIcon} name={selectedId} size={56} />
      </div>
      <Field label={t('library.iconPicker.background')}>
        <div
          className="app-icon-picker-swatch-row"
          role="listbox"
          aria-label={t('library.iconPicker.background')}
        >
          {APP_ICON_PAINT_PRESETS.map((row) => {
            const hex = normalizeIconPaintHex(row.background) ?? row.background
            const selected = backgroundHex === hex
            return (
              <button
                key={row.id}
                type="button"
                role="option"
                aria-selected={selected}
                className={`app-icon-picker-swatch${selected ? ' is-selected' : ''}`}
                style={{ backgroundColor: hex }}
                disabled={busy}
                aria-label={t('library.iconPicker.swatchBackground', { hex })}
                onClick={() => handlePairPick(row.background, row.color)}
              />
            )
          })}
        </div>
      </Field>
      <Field label={t('library.iconPicker.search')}>
        <TextInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          autoFocus
          aria-label={t('library.iconPicker.searchAria')}
        />
      </Field>
      {empty ? (
        <p className="app-icon-picker-empty">{t('library.iconPicker.empty')}</p>
      ) : (
        <div className="app-icon-picker-grid" role="listbox" aria-label={t('library.iconPicker.gridAria')}>
          {icons.map((icon) => {
            const selected = icon.id === selectedId
            return (
              <button
                key={icon.id}
                type="button"
                role="option"
                aria-selected={selected}
                className={`app-icon-picker-cell${selected ? ' is-selected' : ''}`}
                disabled={busy}
                aria-label={icon.title}
                onClick={() => setSelectedId(icon.id)}
              >
                <AppIconBadge
                  icon={{
                    kind: 'catalog',
                    id: icon.id,
                    color: colorHex ?? color,
                    background: backgroundHex ?? background,
                  }}
                  name={icon.title}
                  size={40}
                />
              </button>
            )
          })}
        </div>
      )}
    </Modal>
  )
}