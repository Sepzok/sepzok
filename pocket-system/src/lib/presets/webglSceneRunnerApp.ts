import type { AppFileMap } from '../../types'
import indexHtml from './webgl-scene-runner/index.html?raw'
import mainJs from './webgl-scene-runner/main.js?raw'
import stylesCss from './webgl-scene-runner/styles.css?raw'
import prettyPipelineJs from './webgl-shared/prettyPipeline.js?raw'
import sfxAssetsJs from './webgl-shared/sfxAssets.js?raw'
import starterAssetsJs from './webgl-shared/starterAssets.js?raw'
import threeMinJs from './webgl-shared/three.min.js?raw'

export const WEBGL_SCENE_RUNNER_META = {
  name: '日光轨道',
  description:
    '三轨跑酷：换道跳跃、障碍与晶币（立体 3D，横屏）。',
  entry: 'index.html',
  preferredOrientation: 'landscape' as const,
  themeColor: '#1a0f08',
  colorScheme: 'dark' as const,
}

export function getWebglSceneRunnerFiles(): AppFileMap {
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
