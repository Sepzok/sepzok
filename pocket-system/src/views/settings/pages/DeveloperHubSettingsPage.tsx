import { SettingsGroup } from '../../../components/SettingsGroup'
import {
  DEVELOPER_HUB_GROUP_TAGS,
  developerHubGroupTitleKey,
  developerHubNavIdsByGroup,
} from '../../../lib/settings/developerHubNav.ts'
import type { ToolSettingsPageContext } from '../toolPages.tsx'

export function renderDeveloperHubSettingsPage(
  ctx: Pick<
    ToolSettingsPageContext,
    | 't'
    | 'registryRows'
    | 'contributedNavRows'
    | 'runtimeInput'
    | 'registryRouteVisible'
  >,
) {
  const { t, registryRows, contributedNavRows, runtimeInput, registryRouteVisible } =
    ctx
  const groups = developerHubNavIdsByGroup(runtimeInput, registryRouteVisible)
  return (
    <div className="settings-stack" data-testid="settings-developer-hub">
      {DEVELOPER_HUB_GROUP_TAGS.map((tag) => {
        const pageIds = groups[tag]
        if (pageIds.length === 0) return null
        return (
          <SettingsGroup
            key={tag}
            title={t(developerHubGroupTitleKey(tag))}
            data-testid={`settings-developer-hub-${tag}`}
          >
            {registryRows('developer-hub', pageIds, {}, false)}
            {contributedNavRows(
              ['developer-hub'],
              (row) => row.settingsNav?.groupTag === tag,
              new Set(pageIds),
            )}
          </SettingsGroup>
        )
      })}
    </div>
  )
}