import { createElement, useEffect, useState, type ReactElement } from 'react'
import { SettingsGroup } from '../../../src/components/SettingsGroup'
import { SettingsToggleRow } from '../../../src/components/SettingsToggleRow'
import { useT } from '../../../src/lib/i18n/react'
import { loadMineHostSharePrefs, saveMineHostSharePrefs } from '../../../src/lib/meshBridge.ts'

/** Body of the `plugin:node-mesh-sensor` settings section (传感方向). */
export function SensorDirectionSettingsPage(): ReactElement {
  const t = useT()
  const [allow, setAllow] = useState(false)
  useEffect(() => {
    setAllow(loadMineHostSharePrefs().allowSensors)
  }, [])
  return createElement(
    'div',
    { className: 'settings-stack', 'data-testid': 'settings-plugin-node-mesh-sensor' },
    createElement(
      SettingsGroup,
      null,
      createElement(SettingsToggleRow, {
        testId: 'direction-share-sensors',
        title: t('settings.mineDevices.shareSensors'),
        hint: t('settings.node.direction.sensor.hint'),
        checked: allow,
        onChange: (next: boolean) => {
          saveMineHostSharePrefs({ allowSensors: next })
          setAllow(next)
        },
      }),
    ),
  )
}
