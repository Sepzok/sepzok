import { createElement, useEffect, useState, type ReactElement } from 'react'
import { SettingsGroup } from '../../../src/components/SettingsGroup'
import { SettingsToggleRow } from '../../../src/components/SettingsToggleRow'
import { useT } from '../../../src/lib/i18n/react'
import { loadMineHostSharePrefs, saveMineHostSharePrefs } from '../../../src/lib/meshBridge.ts'

/** Body of the `plugin:node-mesh-data` settings section (数据方向). */
export function DataDirectionSettingsPage(): ReactElement {
  const t = useT()
  const [allow, setAllow] = useState(false)
  useEffect(() => {
    setAllow(loadMineHostSharePrefs().allowSession)
  }, [])
  return createElement(
    'div',
    { className: 'settings-stack', 'data-testid': 'settings-plugin-node-mesh-data' },
    createElement(
      SettingsGroup,
      null,
      createElement(SettingsToggleRow, {
        testId: 'direction-share-session',
        title: t('settings.mineDevices.shareSession'),
        hint: t('settings.node.direction.data.hint'),
        checked: allow,
        onChange: (next: boolean) => {
          saveMineHostSharePrefs({ allowSession: next })
          setAllow(next)
        },
      }),
    ),
  )
}
