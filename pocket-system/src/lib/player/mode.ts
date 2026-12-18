/** Compile-time player package: the channel turns on player.boot. */

import { capabilityOn } from '../capability/query.ts'

export function isPlayerBuild(_env?: ImportMetaEnv): boolean {
  return capabilityOn('player.boot')
}
