import { useState } from 'react'
import { LegalConsentRow } from '../LegalConsentRow'
import { ExperienceConsentRow } from '../ExperienceConsentRow'
import { SettingsGroup } from '../SettingsGroup'
import { SettingsNavRow } from '../SettingsNavRow'
import { useLocale, useT } from '../../lib/i18n/react'
import { listSettingsPageSections } from '../../lib/capability/contributions.ts'
import { collectHostRuntimeInput } from '../../lib/capability/input.ts'
import {
  hasLegalAccepted,
  isExperienceImproveEnabled,
  setExperienceImproveEnabled,
  setLegalAccepted,
} from '../../lib/cloud/serviceProfile.ts'
import { LEGAL_DOCS, legalDocPath, type LegalDocId } from '../../lib/legal/docs.ts'
import type { SettingsPage } from '../../lib/settingsNav'

export function OnlineLegalPage({
  onNavigate,
}: {
  onNavigate: (page: SettingsPage, opts?: { legalDocId?: LegalDocId }) => void
}) {
  const t = useT()
  const legalSections = listSettingsPageSections(collectHostRuntimeInput(), 'online-legal')
  const [legalOk, setLegalOk] = useState(() => hasLegalAccepted())
  const [experienceOk, setExperienceOk] = useState(() =>
    isExperienceImproveEnabled(),
  )

  return (
    <div className="settings-stack">
      <SettingsGroup footer={t('settings.online.legal.hint')}>
        {!legalOk ? (
          <LegalConsentRow
            checked={legalOk}
            onCheckedChange={(checked) => {
              setLegalAccepted(checked)
              setLegalOk(checked)
            }}
            onOpenDoc={(id) => onNavigate('legal-doc', { legalDocId: id })}
          />
        ) : (
          <div className="field" role="status">
            <p className="settings-section-preview">
              {t('settings.online.legal.accepted')}
            </p>
          </div>
        )}
        <ExperienceConsentRow
          checked={experienceOk}
          onCheckedChange={(checked) => {
            setExperienceImproveEnabled(checked)
            setExperienceOk(checked)
          }}
        />
      </SettingsGroup>
      {legalSections.map((row) => {
        const Section = row.Section
        return <Section key={row.id} />
      })}
      <SettingsGroup>
        {LEGAL_DOCS.map((doc) => (
          <SettingsNavRow
            key={doc.id}
            title={t(doc.titleKey)}
            onClick={() => onNavigate('legal-doc', { legalDocId: doc.id })}
          />
        ))}
      </SettingsGroup>
    </div>
  )
}

export function OnlineLegalDocPage({ legalDocId }: { legalDocId?: LegalDocId }) {
  const t = useT()
  const locale = useLocale()
  const doc = LEGAL_DOCS.find((d) => d.id === legalDocId)
  const path = doc ? legalDocPath(doc.id, locale) : ''
  return (
    <div className="settings-stack settings-stack--legal-doc">
      <iframe
        title={doc ? t(doc.titleKey) : 'legal'}
        src={path}
        className="legal-doc-frame"
      />
    </div>
  )
}
