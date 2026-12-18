import { createElement, lazy, type ComponentType } from 'react'
import type { EnginePanelProps } from '../../../src/lib/capability/contributions.ts'

const LazyOnDeviceOcrPanel = lazy(() =>
  import('../../../src/components/OnDeviceOcrPanel.tsx').then((m) => ({
    default: m.OnDeviceOcrPanel,
  })),
)

export const OcrEnginePanel: ComponentType<EnginePanelProps> = () =>
  createElement(LazyOnDeviceOcrPanel)