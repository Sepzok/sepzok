import type { AppFileMap } from '../../types'
import indexHtml from './webgl-model-studio/index.html?raw'
import mainJs from './webgl-model-studio/main.js?raw'
import stylesCss from './webgl-model-studio/styles.css?raw'
import modelExportJs from './webgl-model-studio/lib/modelExport.js?raw'
import prettyPipelineJs from './webgl-shared/prettyPipeline.js?raw'
import starterAssetsJs from './webgl-shared/starterAssets.js?raw'
import threeMinJs from './webgl-shared/three.min.js?raw'

export const WEBGL_MODEL_STUDIO_META = {
  name: '道具工坊',
  description:
    '用积木搭低模道具，导出给其他游戏当 3D 资源（立体 3D）。',
  entry: 'index.html',
  preferredOrientation: 'landscape' as const,
  themeColor: '#f4f6fa',
  colorScheme: 'light' as const,
} as const

export function getWebglModelStudioFiles(): AppFileMap {
  return {
    'index.html': indexHtml,
    'styles.css': stylesCss,
    'lib/three.min.js': threeMinJs,
    'lib/starterAssets.js': starterAssetsJs,
    'lib/prettyPipeline.js': prettyPipelineJs,
    'lib/modelExport.js': modelExportJs,
    'main.js': mainJs,
  }
}
