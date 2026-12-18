/** Capability wrappers. Region and tier decisions stay out of this file. */

import { appUpdateEnabled as appUpdateOn } from './appUpdateCapabilityAbsent.ts'
import {
  byokCapabilityOn as byokOn,
  editionTag as editionLabel,
  hostModulesEnabled as hostModulesFlag,
  hostModulesOn as hostModulesFlagOn,
  onDeviceLocalToolsEnabled as onDeviceToolsOn,
  onDevicePluginsAllowed as enginePluginsAllowed,
  playerLocalToolsEnabled as playerToolsOn,
  webTierRestricted as webTierFlag,
} from '../capability/query.ts'

export function hostModulesOn(_env?: ImportMetaEnv): boolean {
  return hostModulesFlagOn()
}

export function byokCapabilityOn(_env?: ImportMetaEnv): boolean {
  return byokOn()
}

export function onDevicePluginsAllowed(_env?: ImportMetaEnv): boolean {
  return enginePluginsAllowed()
}

export function webTierRestricted(_env?: ImportMetaEnv): boolean {
  return webTierFlag()
}

export function editionTag(_env?: ImportMetaEnv): string {
  return editionLabel()
}

export function hostModulesEnabled(_env?: ImportMetaEnv): boolean {
  return hostModulesFlag()
}

export function appUpdateEnabled(_env?: ImportMetaEnv): boolean {
  return appUpdateOn()
}

export function playerLocalToolsEnabled(_env?: ImportMetaEnv): boolean {
  return playerToolsOn()
}

export function onDeviceLocalToolsEnabled(_env?: ImportMetaEnv): boolean {
  return onDeviceToolsOn()
}
