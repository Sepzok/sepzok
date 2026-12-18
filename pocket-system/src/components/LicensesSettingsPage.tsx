import { SettingsGroup } from './SettingsGroup'
import { SettingsGroupItem } from './SettingsGroupItem'
import { useLocale, useT } from '../lib/i18n/react'
import { creditCopy } from '../lib/credits/thirdPartyCredits.ts'
import {
  LICENSE_GROUPS,
  licensesInGroup,
} from '../lib/credits/openSourceLicenses.ts'

export function LicensesSettingsPage() {
  const t = useT()
  const locale = useLocale()

  return (
    <div className="settings-stack">
      {LICENSE_GROUPS.map((group, index) => (
        <SettingsGroup
          key={group.id}
          title={creditCopy(group.title, locale)}
          footer={index === 0 ? t('settings.licenses.hint') : undefined}
        >
          {licensesInGroup(group.id).map((item) => (
            <SettingsGroupItem key={item.id} className="credits-item">
              <p className="credits-work-title">{item.name}</p>
              <p className="credits-used">{creditCopy(item.usedIn, locale)}</p>
              <div className="pack-source-links credits-item-links">
                <a
                  className="pack-source-link"
                  href={item.homepage}
                  target="_blank"
                  rel="noreferrer"
                >
                  {t('settings.licenses.homepage')}
                </a>
                <a
                  className="pack-source-link"
                  href={item.licenseUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  {item.license}
                </a>
              </div>
            </SettingsGroupItem>
          ))}
        </SettingsGroup>
      ))}
    </div>
  )
}
