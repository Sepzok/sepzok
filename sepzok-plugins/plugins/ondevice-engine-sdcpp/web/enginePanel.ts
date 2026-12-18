import { createElement, lazy, type ComponentType } from 'react'
import type { EnginePanelProps } from '../../../src/lib/capability/contributions.ts'

const LazyOnDeviceImagePanel = lazy(() =>
  import('../../../src/components/OnDeviceImagePanel.tsx').then((m) => ({
    default: m.OnDeviceImagePanel,
  })),
)

export const ImageEnginePanel: ComponentType<EnginePanelProps> = () =>
  createElement(LazyOnDeviceImagePanel)