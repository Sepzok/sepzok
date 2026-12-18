import type { AppFileMap } from '../../types'
import indexHtml from './webgl-asset-showcase/index.html?raw'
import mainJs from './webgl-asset-showcase/main.js?raw'
import stylesCss from './webgl-asset-showcase/styles.css?raw'
import bgmKitJs from './webgl-shared/bgmKit.js?raw'
import { characterKitJs } from './webgl-shared/characterKitBundle.ts'
import gltfLoaderJs from './webgl-shared/GLTFLoader.js?raw'
import prettyPipelineJs from './webgl-shared/prettyPipeline.js?raw'
import propsKitJs from './webgl-shared/propsKit.js?raw'
import enemyKitJs from './webgl-shared/enemyKit.js?raw'
import envKitJs from './webgl-shared/envKit.js?raw'
import sfxAssetsJs from './webgl-shared/sfxAssets.js?raw'
import starterAssetsJs from './webgl-shared/starterAssets.js?raw'
import threeMinJs from './webgl-shared/three.min.js?raw'

export const WEBGL_ASSET_SHOWCASE_META = {
  name: 'Asset Kit 基础演示',
  description:
    '贴图、音效、角色动画、道具与场景一页抽样（立体 3D）。',
  entry: 'index.html',
} as const

export function getWebglAssetShowcaseFiles(): AppFileMap {
  return {
    'index.html': indexHtml,
    'styles.css': stylesCss,
    'lib/three.min.js': threeMinJs,
    'lib/starterAssets.js': starterAssetsJs,
    'lib/prettyPipeline.js': prettyPipelineJs,
    'lib/sfxAssets.js': sfxAssetsJs,
    'lib/bgmKit.js': bgmKitJs,
    'lib/propsKit.js': propsKitJs,
    'lib/enemyKit.js': enemyKitJs,
    'lib/envKit.js': envKitJs,
    'lib/GLTFLoader.js': gltfLoaderJs,
    'lib/characterKit.js': characterKitJs,
    'main.js': mainJs,
  }
}
