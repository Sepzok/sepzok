import { createElement, lazy, type ComponentType } from 'react'
import type { EnginePanelProps } from '../../../src/lib/capability/contributions.ts'

const LazyOnDeviceLlmPanel = lazy(() =>
  import('../../../src/components/OnDeviceLlmPanel.tsx').then((m) => ({
    default: m.OnDeviceLlmPanel,
  })),
)

export const LlmEnginePanel: ComponentType<EnginePanelProps> = (props) =>
  createElement(LazyOnDeviceLlmPanel, {
    section: 'hub',
    onNavigate: props.onNavigate,
    onBack: props.onBack,
    onMessage: props.onMessage,
    onError: props.onError,
  })