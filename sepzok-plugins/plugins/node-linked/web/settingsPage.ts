import { createElement, type ReactElement } from 'react'
import { SettingsActionRow } from '../../../src/components/SettingsActionRow.tsx'
import { SettingsGroup } from '../../../src/components/SettingsGroup.tsx'
import { useT } from '../../../src/lib/i18n/react.tsx'
import { requestLinkedConnectOther } from '../../../src/lib/linkedBridge.ts'

/** Body of the plugin section `plugin:node-linked`; the 设备与互联 hub is a kernel page. */
export function LinkedSettingsPage(): ReactElement {
  const t = useT()
  return createElement(
    'div',
    { className: 'settings-stack', 'data-testid': 'settings-plugin-node-linked' },
    createElement(
      SettingsGroup,
      {
        title: t('settings.node.linked.connectTitle'),
        footer: t('settings.node.linked.hint'),
      },
      createElement(SettingsActionRow, {
        testId: 'mine-devices-open-linked',
        title: t('settings.mineDevices.openLinkedConnect'),
        onClick: () => {
          requestLinkedConnectOther()
        },
      }),
    ),
  )
}
