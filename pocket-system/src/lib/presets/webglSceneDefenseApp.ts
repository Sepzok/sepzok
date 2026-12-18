import type { AppFileMap } from '../../types'
import indexHtml from './webgl-scene-defense/index.html?raw'
import mainJs from './webgl-scene-defense/main.js?raw'
import stylesCss from './webgl-scene-defense/styles.css?raw'
import prettyPipelineJs from './webgl-shared/prettyPipeline.js?raw'
import sfxAssetsJs from './webgl-shared/sfxAssets.js?raw'
import starterAssetsJs from './webgl-shared/starterAssets.js?raw'
import threeMinJs from './webgl-shared/three.min.js?raw'

export const WEBGL_SCENE_DEFENSE_META = {
  name: '铁格塔防',
  description:
    '格子塔防：沿路径刷怪、建塔升级、守住核心（立体 3D，横屏）。',
  entry: 'index.html',
  preferredOrientation: 'landscape' as const,
  themeColor: '#0c1418',
  colorScheme: 'dark' as const,
}

export function getWebglSceneDefenseFiles(): AppFileMap {
  return {
    'index.html': indexHtml,
    'styles.css': stylesCss,
    'lib/three.min.js': threeMinJs,
    'lib/starterAssets.js': starterAssetsJs,
    'lib/prettyPipeline.js': prettyPipelineJs,
    'lib/sfxAssets.js': sfxAssetsJs,
    'main.js': mainJs,
  }
}
