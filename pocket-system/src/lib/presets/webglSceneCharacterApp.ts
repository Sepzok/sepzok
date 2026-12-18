import type { AppFileMap } from '../../types'
import indexHtml from './webgl-scene-character/index.html?raw'
import mainJs from './webgl-scene-character/main.js?raw'
import stylesCss from './webgl-scene-character/styles.css?raw'
import { characterKitJs } from './webgl-shared/characterKitBundle.ts'
import prettyPipelineJs from './webgl-shared/prettyPipeline.js?raw'
import sfxAssetsJs from './webgl-shared/sfxAssets.js?raw'
import starterAssetsJs from './webgl-shared/starterAssets.js?raw'
import threeMinJs from './webgl-shared/three.min.js?raw'

export const WEBGL_SCENE_CHARACTER_META = {
  name: '3D 角色与音效',
  description:
    '风格化英雄六动画、音效与草地天空（立体 3D）。',
  entry: 'index.html',
} as const

export function getWebglSceneCharacterFiles(): AppFileMap {
  return {
    'index.html': indexHtml,
    'styles.css': stylesCss,
    'lib/three.min.js': threeMinJs,
    'lib/starterAssets.js': starterAssetsJs,
    'lib/prettyPipeline.js': prettyPipelineJs,
    'lib/sfxAssets.js': sfxAssetsJs,
    'lib/characterKit.js': characterKitJs,
    'main.js': mainJs,
  }
}
