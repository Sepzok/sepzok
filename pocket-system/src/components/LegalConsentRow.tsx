import { type Ref, useId } from 'react'
import { useLocale, useT } from '../lib/i18n/react'
import { LEGAL_CONSENT_DOCS, type LegalDocId } from '../lib/legal/docs.ts'

export function LegalDocLinks({
  onOpenDoc,
  disabled = false,
}: {
  onOpenDoc: (id: LegalDocId) => void
  disabled?: boolean
}) {
  const t = useT()
  const locale = useLocale()
  const useBookMarks = locale.toLowerCase().startsWith('zh')
  const joiner = t('settings.online.legal.acceptJoiner')

  return (
    <>
      {LEGAL_CONSENT_DOCS.map((doc, index) => {
        const title = t(doc.titleKey)
        const label = useBookMarks ? `《${title}》` : title
        return (
          <span key={doc.id} className="legal-consent-link-chunk">
            <button
              type="button"
              className="legal-consent-link"
              disabled={disabled}
              onClick={(event) => {
                event.preventDefault()
                event.stopPropagation()
                onOpenDoc(doc.id)
              }}
            >
              {label}
            </button>
            {index < LEGAL_CONSENT_DOCS.length - 1 ? joiner : null}
          </span>
        )
      })}
    </>
  )
}

export type LegalConsentRowProps = {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  onOpenDoc: (id: LegalDocId) => void
  disabled?: boolean
  /** Highlights the row after a sign-in attempt without acceptance. */
  attention?: boolean
  rowRef?: Ref<HTMLDivElement>
}

export function LegalConsentRow({
  checked,
  onCheckedChange,
  onOpenDoc,
  disabled = false,
  attention = false,
  rowRef,
}: LegalConsentRowProps) {
  const t = useT()
  const inputId = useId()

  return (
    <div
      ref={rowRef}
      className={`settings-check-row legal-consent-row${disabled ? ' is-disabled' : ''}${
        attention ? ' is-attention' : ''
      }`}
      data-testid="legal-consent-required"
      onClick={(event) => {
        if (disabled) return
        const target = event.target
        if (!(target instanceof Element)) return
        if (target.closest('button, a, input, label')) return
        onCheckedChange(!checked)
      }}
    >
      <input
        id={inputId}
        type="checkbox"
        className="legal-consent-checkbox"
        checked={checked}
        disabled={disabled}
        aria-required="true"
        onChange={(event) => onCheckedChange(event.target.checked)}
        data-testid="legal-consent-checkbox"
      />
      <span className="legal-consent-text">
        <label htmlFor={inputId} className="legal-consent-prefix">
          {t('settings.online.legal.acceptPrefix')}
        </label>
        <LegalDocLinks onOpenDoc={onOpenDoc} disabled={disabled} />
      </span>
    </div>
  )
}
