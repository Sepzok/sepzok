import type { AppFileMap } from '../../types'
import indexHtml from './webgl-scene-full/index.html?raw'
import mainJs from './webgl-scene-full/main.js?raw'
import stylesCss from './webgl-scene-full/styles.css?raw'
import gltfLoaderJs from './webgl-shared/GLTFLoader.js?raw'
import prettyPipelineJs from './webgl-shared/prettyPipeline.js?raw'
import starterAssetsJs from './webgl-shared/starterAssets.js?raw'
import threeMinJs from './webgl-shared/three.min.js?raw'

export const WEBGL_SCENE_FULL_META = {
  name: '3D 完整教学场景',
  description:
    '标准应用：天空盒、多物件材质对比与动画（立体 3D）。',
  entry: 'index.html',
} as const

export function getWebglSceneFullFiles(): AppFileMap {
  // Insertion order matters: three → starterAssets → prettyPipeline → GLTFLoader → main.
  return {
    'index.html': indexHtml,
    'styles.css': stylesCss,
    'lib/three.min.js': threeMinJs,
    'lib/starterAssets.js': starterAssetsJs,
    'lib/prettyPipeline.js': prettyPipelineJs,
    'lib/GLTFLoader.js': gltfLoaderJs,
    'main.js': mainJs,
  }
}
