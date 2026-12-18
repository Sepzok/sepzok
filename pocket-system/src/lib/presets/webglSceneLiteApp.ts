import type { AppFileMap } from '../../types'
import indexHtml from './webgl-scene-lite/index.html?raw'
import mainJs from './webgl-scene-lite/main.js?raw'
import stylesCss from './webgl-scene-lite/styles.css?raw'
import prettyPipelineJs from './webgl-shared/prettyPipeline.js?raw'
import starterAssetsJs from './webgl-shared/starterAssets.js?raw'
import threeMinJs from './webgl-shared/three.min.js?raw'

export const WEBGL_SCENE_LITE_META = {
  name: '3D 轻量场景演示',
  description:
    '简易演示：天空盒、光照与阴影（立体 3D）。',
  entry: 'index.html',
} as const

export function getWebglSceneLiteFiles(): AppFileMap {
  return {
    'index.html': indexHtml,
    'styles.css': stylesCss,
    'lib/three.min.js': threeMinJs,
    'lib/starterAssets.js': starterAssetsJs,
    'lib/prettyPipeline.js': prettyPipelineJs,
    'main.js': mainJs,
  }
}
