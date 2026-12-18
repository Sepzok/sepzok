import type { AppFileMap } from '../../types'
import indexHtml from './webgl-scene-royale/index.html?raw'
import mainJs from './webgl-scene-royale/main.js?raw'
import stylesCss from './webgl-scene-royale/styles.css?raw'
import { characterKitJs } from './webgl-shared/characterKitBundle.ts'
import prettyPipelineJs from './webgl-shared/prettyPipeline.js?raw'
import sfxAssetsJs from './webgl-shared/sfxAssets.js?raw'
import starterAssetsJs from './webgl-shared/starterAssets.js?raw'
import threeMinJs from './webgl-shared/three.min.js?raw'

export const WEBGL_SCENE_ROYALE_META = {
  name: '荒岛突围',
  description:
    '大逃杀：暮色荒岛、毒圈、搜刮与开火（立体 3D，横屏）。',
  entry: 'index.html',
  preferredOrientation: 'landscape' as const,
  themeColor: '#050b12',
  colorScheme: 'dark' as const,
} as const

export function getWebglSceneRoyaleFiles(): AppFileMap {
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
