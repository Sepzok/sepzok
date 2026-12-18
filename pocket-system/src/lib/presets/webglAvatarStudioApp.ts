import type { AppFileMap } from '../../types'
import indexHtml from './webgl-avatar-studio/index.html?raw'
import mainJs from './webgl-avatar-studio/main.js?raw'
import stylesCss from './webgl-avatar-studio/styles.css?raw'
import { characterKitJs } from './webgl-shared/characterKitBundle.ts'
import prettyPipelineJs from './webgl-shared/prettyPipeline.js?raw'
import starterAssetsJs from './webgl-shared/starterAssets.js?raw'
import threeMinJs from './webgl-shared/three.min.js?raw'

export const WEBGL_AVATAR_STUDIO_META = {
  name: '捏脸工坊',
  description:
    '风格化英雄捏脸，并切换天空与地面（立体 3D）。',
  entry: 'index.html',
  preferredOrientation: 'landscape' as const,
  themeColor: '#f4f6fa',
  colorScheme: 'light' as const,
} as const

export function getWebglAvatarStudioFiles(): AppFileMap {
  return {
    'index.html': indexHtml,
    'styles.css': stylesCss,
    'lib/three.min.js': threeMinJs,
    'lib/starterAssets.js': starterAssetsJs,
    'lib/prettyPipeline.js': prettyPipelineJs,
    'lib/characterKit.js': characterKitJs,
    'main.js': mainJs,
  }
}
