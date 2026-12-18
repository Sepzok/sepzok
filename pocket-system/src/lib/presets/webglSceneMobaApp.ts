import type { AppFileMap } from '../../types'
import indexHtml from './webgl-scene-moba/index.html?raw'
import mainJs from './webgl-scene-moba/main.js?raw'
import stylesCss from './webgl-scene-moba/styles.css?raw'
import { characterKitJs } from './webgl-shared/characterKitBundle.ts'
import prettyPipelineJs from './webgl-shared/prettyPipeline.js?raw'
import sfxAssetsJs from './webgl-shared/sfxAssets.js?raw'
import starterAssetsJs from './webgl-shared/starterAssets.js?raw'
import threeMinJs from './webgl-shared/three.min.js?raw'

export const WEBGL_SCENE_MOBA_META = {
  name: '棱光峡谷',
  description:
    '三路推塔、兵线、技能、军械库与人机（立体 3D，横屏）。',
  entry: 'index.html',
  preferredOrientation: 'landscape' as const,
  themeColor: '#141815',
  colorScheme: 'dark' as const,
} as const

export function getWebglSceneMobaFiles(): AppFileMap {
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
