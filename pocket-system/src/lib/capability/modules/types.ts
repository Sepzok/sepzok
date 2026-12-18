import type { ComponentType } from 'react'
import type { EnginePanelProps } from '../contributions.ts'

export type CapabilityModuleSlot = 'asr' | 'tts' | 'llm' | 'image' | 'ocr' | 'detect' | 'decision' | 'video'

export type CapabilityModuleSource = 'official' | 'runtime'

export type CapabilityModuleInstall = 'none' | 'pack'

export type CapabilityModule = {
  id: string
  slot: CapabilityModuleSlot
  titleKey: string
  install: CapabilityModuleInstall
  packId?: string
  source: CapabilityModuleSource
  dependsOnPackIds?: string[]
  /** Hidden until this returns true (e.g. imported model). */
  visible?: () => boolean
  /** Cloud or official transport rows that need a signed-in session when enabled. */
  needsSignIn?: boolean | (() => boolean)
  /** Settings body for this module. Absent means the slot or default page renders. */
  settingsPanel?: ComponentType<EnginePanelProps>
}

export type CapabilityModuleGroupId = 'asr' | 'tts' | 'llm' | 'image' | 'ocr' | 'detect' | 'decision' | 'video'
