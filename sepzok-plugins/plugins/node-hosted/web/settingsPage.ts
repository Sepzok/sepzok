import {
  createElement,
  useEffect,
  useState,
  type ComponentType,
  type ReactElement,
} from 'react'
import { SettingsGroup } from '../../../src/components/SettingsGroup.tsx'
import { useT } from '../../../src/lib/i18n/react.tsx'
import {
  listMineHomePeerDevices,
  subscribeMineDevices,
} from '../../../src/lib/mineBridge.ts'

/**
 * Body of the plugin section `plugin:node-hosted`. The always-on list is
 * loaded lazily; with no hosted node the page shows the empty state.
 */
export function HostedSettingsPage(): ReactElement {
  const t = useT()
  const [, setTick] = useState(0)
  const [List, setList] = useState<ComponentType<{ showScanCard: boolean }> | null>(null)
  useEffect(() => subscribeMineDevices(() => setTick((n) => n + 1)), [])
  useEffect(() => {
    let gone = false
    void import('./components/OfficialNodesScanSection.tsx').then((mod) => {
      if (!gone) setList(() => mod.OfficialNodesScanSection)
    })
    return () => {
      gone = true
    }
  }, [])
  const hasHosted = listMineHomePeerDevices().some((d) => d.ownerBind === true)
  return createElement(
    'div',
    { className: 'settings-stack', 'data-testid': 'settings-plugin-node-hosted' },
    hasHosted
      ? List
        ? createElement(List, { showScanCard: false })
        : null
      : createElement(
          SettingsGroup,
          null,
          createElement(
            'p',
            {
              className: 'settings-section-preview',
              'data-testid': 'settings-node-hosted-empty',
            },
            t('settings.node.hosted.empty'),
          ),
        ),
  )
}
