import { createElement, lazy, type ComponentType } from 'react'
import type { EnginePanelProps } from '../../../src/lib/capability/contributions.ts'

const LazySpeechSettingsPanel = lazy(() =>
  import('../../speech-capture/web/SpeechSettingsPanel.tsx').then((m) => ({
    default: m.SpeechSettingsPanel,
  })),
)

export const SpeechEnginePanel: ComponentType<EnginePanelProps> = (props) =>
  createElement(LazySpeechSettingsPanel, {
    section: 'engine',
    onNavigate: props.onNavigate,
    onBack: props.onBack,
    onMessage: props.onMessage,
  })