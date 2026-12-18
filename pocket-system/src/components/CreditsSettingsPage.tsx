import { SettingsGroup } from './SettingsGroup'
import { SettingsGroupItem } from './SettingsGroupItem'
import { useLocale, useT } from '../lib/i18n/react'
import {
  creditCopy,
  THIRD_PARTY_CREDITS,
} from '../lib/credits/thirdPartyCredits.ts'

export function CreditsSettingsPage() {
  const t = useT()
  const locale = useLocale()

  return (
    <div className="settings-stack">
      {THIRD_PARTY_CREDITS.map((credit, index) => (
        <SettingsGroup
          key={credit.id}
          title={credit.siteLabel}
          footer={
            <>
              <p>{`${credit.author} · ${credit.license}`}</p>
              {index === 0 ? <p>{t('settings.credits.hint')}</p> : null}
            </>
          }
        >
          <SettingsGroupItem className="credits-item">
            <p className="credits-used">{creditCopy(credit.usedIn, locale)}</p>
            <ul className="credits-works">
              {credit.works.map((work) => (
                <li key={work.url} className="credits-work">
                  <p className="credits-work-title">{work.title}</p>
                  <p className="credits-work-use">
                    {creditCopy(work.usedFor, locale)}
                  </p>
                  <a
                    className="pack-source-link"
                    href={work.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {t('settings.credits.source')}
                  </a>
                </li>
              ))}
            </ul>
            <div className="pack-source-links credits-item-links">
              <a
                className="pack-source-link"
                href={credit.site}
                target="_blank"
                rel="noreferrer"
              >
                {credit.siteLabel}
              </a>
              <a
                className="pack-source-link"
                href={credit.licenseUrl}
                target="_blank"
                rel="noreferrer"
              >
                {credit.license}
              </a>
            </div>
          </SettingsGroupItem>
        </SettingsGroup>
      ))}
    </div>
  )
}
