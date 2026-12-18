import type { AppFileMap } from '../../types'
import indexHtml from './webgl-scene-game/index.html?raw'
import mainJs from './webgl-scene-game/main.js?raw'
import stylesCss from './webgl-scene-game/styles.css?raw'
import { characterKitJs } from './webgl-shared/characterKitBundle.ts'
import prettyPipelineJs from './webgl-shared/prettyPipeline.js?raw'
import sfxAssetsJs from './webgl-shared/sfxAssets.js?raw'
import starterAssetsJs from './webgl-shared/starterAssets.js?raw'
import threeMinJs from './webgl-shared/three.min.js?raw'

export const WEBGL_SCENE_GAME_META = {
  name: '3D 水晶庭院',
  description:
    '第三人称收集：摇杆、视角、碰撞、音效与最高分（立体 3D）。',
  entry: 'index.html',
  preferredOrientation: 'landscape' as const,
  themeColor: '#041016',
  colorScheme: 'dark' as const,
}

export function getWebglSceneGameFiles(): AppFileMap {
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
