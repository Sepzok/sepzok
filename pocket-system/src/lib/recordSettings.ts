import type { PocketApp } from '../types.ts'

type Settings = Pick<PocketApp, 'recordContractVersion' | 'recordDeclaration' | 'requestedCapabilities'>
type Draft = Omit<Settings, 'requestedCapabilities'> & {
  requestedCapabilities?: Settings['requestedCapabilities'] | null
}

// A restored workspace may explicitly remove the v1 marker. Missing keys in
// ordinary partial events still mean that the corresponding value is unchanged.
export function settingsAtSave(current: Settings, draft: Draft): Settings {
  return {
    recordContractVersion: 'recordContractVersion' in draft
      ? draft.recordContractVersion : current.recordContractVersion,
    recordDeclaration: 'recordDeclaration' in draft ? draft.recordDeclaration : current.recordDeclaration,
    requestedCapabilities: draft.requestedCapabilities === null
      ? (draft.recordDeclaration === 'cleared' ? [] : undefined)
      : draft.requestedCapabilities ?? current.requestedCapabilities,
  }
}

export function restoredSettings(app: Settings): Draft {
  return {
    recordContractVersion: app.recordContractVersion,
    recordDeclaration: app.recordDeclaration,
    requestedCapabilities: app.requestedCapabilities ?? null,
  }
}
