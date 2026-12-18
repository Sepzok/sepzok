import { useEffect, useId, useRef, useState } from 'react'
import { useT } from '../lib/i18n/react'
import { legalDocsVersion, type LegalDocId } from '../lib/legal/docs.ts'
import { legalChangesKey, type LegalPromptVariant } from '../lib/legal/consentPrompt.ts'
import {
  readFeatureLegalPrompt,
  readLaunchLegalPrompt,
} from '../lib/legal/consentPromptLive.ts'
import { publishLegalPromptVisible } from '../lib/legal/legalPromptVisibility.ts'
import { bindLegalConsentHost } from '../lib/legal/reconsent.ts'
import { enterExperienceMode } from '../lib/legal/experienceMode.ts'
import { setLegalAccepted } from '../lib/cloud/serviceProfile.ts'
import { pushOverlayBack } from '../lib/overlayBack.ts'
import { LegalDocLinks } from './LegalConsentRow'
import { LegalDocViewer } from './LegalDocViewer'
import { Button } from './Button'
import '../styles/legal-prompt.css'

type Prompt = {
  variant: LegalPromptVariant
  /** Online features waiting on this answer; empty for a launch prompt. */
  waiting: Array<(ok: boolean) => void>
}

/**
 * The agreement dialog: first run, updated agreements, and consent asked
 * by an online feature all use this one blocking card.
 *
 * Agree persists the single `legalAcceptedVersion`. Disagree is an equally
 * weighted way in: it enters experience mode, where the app keeps every
 * basic feature and asks again only when an online feature is used. There is
 * no backdrop dismiss and no exit.
 */
export function LegalConsentPrompt() {
  const t = useT()
  const titleId = useId()
  const bodyId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const [prompt, setPrompt] = useState<Prompt | null>(() => {
    const variant = readLaunchLegalPrompt()
    return variant ? { variant, waiting: [] } : null
  })
  const [docId, setDocId] = useState<LegalDocId | null>(null)
  const docOpenRef = useRef(false)
  docOpenRef.current = docId !== null
  const visible = prompt !== null

  useEffect(() => {
    bindLegalConsentHost((resolve) => {
      setDocId(null)
      setPrompt((prev) => ({
        variant: readFeatureLegalPrompt(),
        waiting: [...(prev?.waiting ?? []), resolve],
      }))
    })
    return () => bindLegalConsentHost(null)
  }, [])

  useEffect(() => {
    publishLegalPromptVisible(visible)
    return () => publishLegalPromptVisible(false)
  }, [visible])

  useEffect(() => {
    if (!visible) return undefined
    const release = pushOverlayBack(() => true, 'legal-prompt')
    const panel = panelRef.current
    panel
      ?.querySelector<HTMLElement>('[data-testid="legal-prompt-agree"]')
      ?.focus({ preventScroll: true })
    const onKey = (event: KeyboardEvent) => {
      // The document viewer on top owns the keyboard while it is open.
      if (docOpenRef.current) return
      if (event.key === 'Escape') {
        event.preventDefault()
        return
      }
      if (event.key !== 'Tab' || !panel) return
      const focusables = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button, [href], input, [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => !el.hasAttribute('disabled'))
      if (focusables.length === 0) return
      const firstEl = focusables[0]
      const lastEl = focusables[focusables.length - 1]
      const active = document.activeElement as HTMLElement | null
      if (event.shiftKey && (active === firstEl || !panel.contains(active))) {
        event.preventDefault()
        lastEl.focus()
      } else if (!event.shiftKey && (active === lastEl || !panel.contains(active))) {
        event.preventDefault()
        firstEl.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      release()
    }
  }, [visible])

  if (!prompt) return null

  const finish = (agreed: boolean) => {
    if (agreed) setLegalAccepted(true)
    else enterExperienceMode()
    for (const resolve of prompt.waiting) resolve(agreed)
    setDocId(null)
    setPrompt(null)
  }

  const updated = prompt.variant === 'updated'
  const lead = updated
    ? t(legalChangesKey(legalDocsVersion()))
    : t(
        prompt.waiting.length > 0
          ? 'settings.online.legal.featureLead'
          : 'settings.online.legal.launchLead',
      )

  return (
    <div
      className="legal-prompt"
      role="presentation"
      data-testid="legal-prompt"
      data-variant={prompt.variant}
    >
      <div
        ref={panelRef}
        className="legal-prompt-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id={titleId} className="legal-prompt-title">
          {t(
            updated
              ? 'settings.online.legal.reconsentTitle'
              : 'settings.online.legal.launchTitle',
          )}
        </h2>
        <div className="legal-prompt-body">
          <p id={bodyId} className="legal-prompt-lead">
            {lead}
          </p>
          <p className="legal-prompt-docs">
            <LegalDocLinks onOpenDoc={setDocId} />
          </p>
          <p className="legal-prompt-hint">{t('settings.online.legal.launchHint')}</p>
        </div>
        <div className="legal-prompt-actions">
          {/* Two choices of equal weight: agreeing is not the only way in. */}
          <Button
            variant="primary"
            onClick={() => finish(true)}
            data-testid="legal-prompt-agree"
          >
            {t('settings.online.legal.launchAgree')}
          </Button>
          <Button
            variant="ghost"
            onClick={() => finish(false)}
            data-testid="legal-prompt-decline"
          >
            {t('settings.online.legal.launchExperience')}
          </Button>
        </div>
      </div>
      <LegalDocViewer docId={docId} onClose={() => setDocId(null)} />
    </div>
  )
}
