import { useEffect, useId, useRef, useState } from 'react'
import {
  isStandaloneHarnessId,
  isSuiteHarnessId,
  type StudioHarnessPack,
} from '../../../src/lib/agent/harnessPacks/index.ts'
import { useT } from '../../../src/lib/i18n/react'

export function officialPackTitle(
  t: (key: string) => string,
  pack: StudioHarnessPack,
): string {
  if (!pack.official) return pack.title
  if (isSuiteHarnessId(pack.id)) return t('settings.studioHarness.pack.suite')
  if (isStandaloneHarnessId(pack.id)) {
    return t('settings.studioHarness.pack.standalone')
  }
  return t(`settings.studioHarness.pack.${pack.domain}`)
}

export function officialPackHint(
  t: (key: string) => string,
  pack: StudioHarnessPack,
): string {
  if (!pack.official) return ''
  if (isSuiteHarnessId(pack.id)) return t('settings.studioHarness.packHint.suite')
  if (isStandaloneHarnessId(pack.id)) {
    return t('settings.studioHarness.packHint.standalone')
  }
  return t(`settings.studioHarness.packHint.${pack.domain}`)
}

export function StudioHarnessPackPicker({
  value,
  packs,
  allowEmpty,
  emptyLabel,
  onChange,
  compact,
}: {
  value: string
  packs: StudioHarnessPack[]
  allowEmpty?: boolean
  emptyLabel?: string
  onChange: (id: string | undefined) => void
  compact?: boolean
}) {
  const t = useT()
  const listId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const selected = packs.find((p) => p.id === value)
  const followLabel = emptyLabel ?? t('settings.studioHarness.followDefault')

  useEffect(() => {
    if (!open) return
    const onDoc = (ev: MouseEvent) => {
      if (!rootRef.current?.contains(ev.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  return (
    <div
      className={
        compact
          ? 'harness-audience-picker is-compact'
          : 'harness-audience-picker'
      }
      ref={rootRef}
    >
      <button
        type="button"
        className={
          compact
            ? 'harness-audience-trigger is-compact'
            : 'harness-audience-trigger'
        }
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((v) => !v)}
      >
        {selected ? officialPackTitle(t, selected) : followLabel}
      </button>
      {open ? (
        <ul id={listId} role="listbox" className="harness-audience-menu">
          {allowEmpty ? (
            <li>
              <button
                type="button"
                role="option"
                aria-selected={!value}
                className={
                  !value
                    ? 'harness-audience-option is-active'
                    : 'harness-audience-option'
                }
                onClick={() => {
                  onChange(undefined)
                  setOpen(false)
                }}
              >
                {followLabel}
              </button>
            </li>
          ) : null}
          {packs.map((pack) => (
            <li key={pack.id}>
              <button
                type="button"
                role="option"
                aria-selected={pack.id === value}
                className={
                  pack.id === value
                    ? 'harness-audience-option is-active'
                    : 'harness-audience-option'
                }
                onClick={() => {
                  onChange(pack.id)
                  setOpen(false)
                }}
              >
                {officialPackTitle(t, pack)}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
