/**
 * Official cloud player files, including demo samples.
 * Pack / Node only — do not import from the SPA entry.
 */
import type { AppFileMap } from '../../types'
import indexHtml from './actor2d-player/index.html?raw'
import mainJs from './actor2d-player/main.js?raw'
import stylesCss from './actor2d-player/styles.css?raw'
import actor2dPoseJs from './webgl-shared/actor2dPose.js?raw'
import actor2dCoreJs from './webgl-shared/actor2dCore.js?raw'
import actor2dSampleJs from './webgl-shared/actor2dSample.generated.js?raw'
import actor2dAnimeBreathJs from './webgl-shared/actor2dAnimeBreath.generated.js?raw'
import threeMinJs from './webgl-shared/three.min.js?raw'

export const ACTOR2D_PLAYER_META = {
  name: '2D 角色播放器',
  description:
    '拖一拖会看过来，点一下有反应。可以打开角色，也可以换样例。',
  entry: 'index.html',
  preferredOrientation: 'portrait' as const,
} as const

export function getActor2dPlayerFiles(): AppFileMap {
  return {
    'index.html': indexHtml,
    'styles.css': stylesCss,
    'main.js': mainJs,
    'lib/three.min.js': threeMinJs,
    'lib/actor2dCore.js': actor2dPoseJs + '\n' + actor2dCoreJs,
    'lib/actor2dSample.js': actor2dSampleJs,
    'lib/actor2dAnimeBreath.js': actor2dAnimeBreathJs,
  }
}
