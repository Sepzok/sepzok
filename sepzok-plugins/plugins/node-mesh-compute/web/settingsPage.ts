import { createElement, useEffect, useState, type ReactElement } from 'react'
import { SettingsGroup } from '../../../src/components/SettingsGroup'
import { SettingsToggleRow } from '../../../src/components/SettingsToggleRow'
import { useT } from '../../../src/lib/i18n/react'
import { loadMineHostSharePrefs, saveMineHostSharePrefs } from '../../../src/lib/meshBridge.ts'

/** Body of the `plugin:node-mesh-compute` settings section (算力方向). */
export function ComputeDirectionSettingsPage(): ReactElement {
  const t = useT()
  const [allow, setAllow] = useState(false)
  useEffect(() => {
    setAllow(loadMineHostSharePrefs().allowCompute)
  }, [])
  return createElement(
    'div',
    { className: 'settings-stack', 'data-testid': 'settings-plugin-node-mesh-compute' },
    createElement(
      SettingsGroup,
      null,
      createElement(SettingsToggleRow, {
        testId: 'direction-share-compute',
        title: t('settings.mineDevices.shareCompute'),
        hint: t('settings.node.direction.compute.hint'),
        checked: allow,
        onChange: (next: boolean) => {
          saveMineHostSharePrefs({ allowCompute: next })
          setAllow(next)
        },
      }),
    ),
  )
}
