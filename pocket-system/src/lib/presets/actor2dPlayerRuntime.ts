/**
 * Host import runtime for a user's .p2a bundle.
 * Do not import official player/studio presets from the SPA — those re-embed
 * demo sample bytes (anime breath) into the APK.
 */
import type { AppFileMap } from '../../types'
import indexHtml from './actor2d-player/indexFromBundle.html?raw'
import stylesCss from './actor2d-player/styles.css?raw'
import mainFromBundleJs from './actor2d-player/mainFromBundle.js?raw'
import actor2dPoseJs from './webgl-shared/actor2dPose.js?raw'
import actor2dCoreJs from './webgl-shared/actor2dCore.js?raw'
import threeMinJs from './webgl-shared/three.min.js?raw'

export function getActor2dPlayerRuntimeFiles(): AppFileMap {
  return {
    'index.html': indexHtml,
    'styles.css': stylesCss,
    'main.js': mainFromBundleJs,
    'lib/three.min.js': threeMinJs,
    'lib/actor2dCore.js': actor2dPoseJs + '\n' + actor2dCoreJs,
  }
}
