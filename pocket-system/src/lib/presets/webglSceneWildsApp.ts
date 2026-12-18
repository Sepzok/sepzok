import type { AppFileMap } from '../../types'
import indexHtml from './webgl-scene-wilds/index.html?raw'
import mainJs from './webgl-scene-wilds/main.js?raw'
import stylesCss from './webgl-scene-wilds/styles.css?raw'
import wildsAssetsJs from './webgl-scene-wilds/lib/wildsAssets.js?raw'
import { characterKitJs } from './webgl-shared/characterKitBundle.ts'
import prettyPipelineJs from './webgl-shared/prettyPipeline.js?raw'
import sfxAssetsJs from './webgl-shared/sfxAssets.js?raw'
import starterAssetsJs from './webgl-shared/starterAssets.js?raw'
import threeMinJs from './webgl-shared/three.min.js?raw'
import worldKitJs from './webgl-shared/worldKit.js?raw'
import enemyKitJs from './webgl-shared/enemyKit.js?raw'

export const WEBGL_SCENE_WILDS_META = {
  name: '双域漫游',
  description:
    '开放世界探索：翡翠高地与霓虹遗迹、地标、收集与轻任务（立体 3D，横屏离线）。',
  entry: 'index.html',
  preferredOrientation: 'landscape' as const,
  themeColor: '#0a1a16',
  colorScheme: 'dark' as const,
} as const

export function getWebglSceneWildsFiles(): AppFileMap {
  return {
    'index.html': indexHtml,
    'styles.css': stylesCss,
    'lib/three.min.js': threeMinJs,
    'lib/starterAssets.js': starterAssetsJs,
    'lib/prettyPipeline.js': prettyPipelineJs,
    'lib/sfxAssets.js': sfxAssetsJs,
    'lib/characterKit.js': characterKitJs,
    'lib/enemyKit.js': enemyKitJs,
    'lib/worldKit.js': worldKitJs,
    'lib/wildsAssets.js': wildsAssetsJs,
    'main.js': mainJs,
  }
}
