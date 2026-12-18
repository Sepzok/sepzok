/**
 * Official cloud studio files, including the anime breath starter.
 * Pack / Node only — do not import from the SPA entry.
 */
import type { AppFileMap } from '../../types'
import indexHtml from './actor2d-studio/index.html?raw'
import mainJs from './actor2d-studio/main.js?raw'
import stylesCss from './actor2d-studio/styles.css?raw'
import p2aPackJs from './actor2d-studio/lib/p2aPack.js?raw'
import p2aSchemaJs from './actor2d-studio/lib/p2aSchema.js?raw'
import motionEditJs from './actor2d-studio/lib/motionEdit.js?raw'
import paramEditJs from './actor2d-studio/lib/paramEdit.js?raw'
import expressionEditJs from './actor2d-studio/lib/expressionEdit.js?raw'
import physicsEditJs from './actor2d-studio/lib/physicsEdit.js?raw'
import lipEditJs from './actor2d-studio/lib/lipEdit.js?raw'
import deformEditJs from './actor2d-studio/lib/deformEdit.js?raw'
import studioMakeJs from './actor2d-studio/lib/studioMake.js?raw'
import actor2dPoseJs from './webgl-shared/actor2dPose.js?raw'
import actor2dCoreJs from './webgl-shared/actor2dCore.js?raw'
import actor2dAnimeBreathJs from './webgl-shared/actor2dAnimeBreath.generated.js?raw'
import threeMinJs from './webgl-shared/three.min.js?raw'

export const ACTOR2D_STUDIO_META = {
  name: '2D 角色工坊',
  description:
    '导入分层图、绑到骨骼，工坊里就能播放。改好名字再导出。',
  entry: 'index.html',
  preferredOrientation: 'portrait' as const,
  themeColor: '#000000',
  colorScheme: 'dark' as const,
} as const

export function getActor2dStudioFiles(): AppFileMap {
  return {
    'index.html': indexHtml,
    'styles.css': stylesCss,
    'lib/three.min.js': threeMinJs,
    'lib/actor2dCore.js': actor2dPoseJs + '\n' + actor2dCoreJs,
    'lib/actor2dAnimeBreath.js': actor2dAnimeBreathJs,
    'lib/p2aPack.js':
      p2aPackJs +
      '\n' +
      p2aSchemaJs +
      '\n' +
      motionEditJs +
      '\n' +
      paramEditJs +
      '\n' +
      expressionEditJs +
      '\n' +
      physicsEditJs +
      '\n' +
      lipEditJs +
      '\n' +
      deformEditJs,
    'main.js': mainJs + '\n' + studioMakeJs,
  }
}
