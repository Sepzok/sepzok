/** Concatenated character kit = GLTFLoader + embeds + runtime (matches asset-kit package). */
import gltfLoaderJs from './GLTFLoader.js?raw'
import characterEmbedsJs from './characterEmbeds.generated.js?raw'
import characterKitBodyJs from './characterKit.js?raw'

export const characterKitJs = `${gltfLoaderJs}\n${characterEmbedsJs}\n${characterKitBodyJs}`
