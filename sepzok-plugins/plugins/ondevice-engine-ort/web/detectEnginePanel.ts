import { createElement, lazy, type ComponentType } from 'react'
import type { EnginePanelProps } from '../../../src/lib/capability/contributions.ts'

const LazyOnDeviceDetectPanel = lazy(() =>
  import('../../../src/components/OnDeviceDetectPanel.tsx').then((m) => ({
    default: m.OnDeviceDetectPanel,
  })),
)

export const DetectEnginePanel: ComponentType<EnginePanelProps> = () =>
  createElement(LazyOnDeviceDetectPanel)