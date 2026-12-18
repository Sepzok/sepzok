import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { resolveAssemblyRoot } from '../../../../packages/plugin-tools/assembly-root.mjs'
import {
  IMAGE_ENGINE_ARCHIVE,
  IMAGE_ENGINE_BYTES,
  IMAGE_ENGINE_PACK_ID,
  IMAGE_ENGINE_SHA256,
  IMAGE_ENGINE_URL,
  IMAGE_ENGINE_VERSION,
  formatImageEngineMb,
  isImageEnginePackId,
} from './engine.ts'

const here = dirname(fileURLToPath(import.meta.url))
const kotlinManifest = readFileSync(
  join(
    here,
    '../../../../plugins/ondevice-engine-sdcpp/android/src/main/kotlin/app/sepzok/runtime/image/ImageEngineManifest.kt',
  ),
  'utf8',
)
const gradle = readFileSync(
  join(here, '../../../../apps/mobile-shell/android/app/build.gradle.kts'),
  'utf8',
)
const backend = readFileSync(
  join(
    here,
    '../../../../plugins/ondevice-engine-sdcpp/android/src/main/kotlin/app/sepzok/runtime/image/SdCppBackend.kt',
  ),
  'utf8',
)
const core = readFileSync(
  join(
    here,
    '../../../../plugins/ondevice-engine-sdcpp/android/src/main/kotlin/app/sepzok/runtime/image/ImageOnDeviceCore.kt',
  ),
  'utf8',
)
const panel = readFileSync(join(here, '../../../components/OnDeviceImagePanel.tsx'), 'utf8')
const imageBridge = readFileSync(
  join(
    here,
    '../../../../apps/mobile-shell/android/plugin-api/src/main/kotlin/app/sepzok/plugin/ImageEngine.kt',
  ),
  'utf8',
)

describe('image ondevice engine manifest', () => {
  it('pins hosted engine tarball and twins Kotlin', () => {
    assert.equal(IMAGE_ENGINE_PACK_ID, 'image-engine-ondevice')
    assert.equal(IMAGE_ENGINE_VERSION, 'be0e34480dad-p4')
    assert.equal(IMAGE_ENGINE_ARCHIVE, 'pocket-image-be0e34480dad-p4-arm64.tar.bz2')
    assert.equal(IMAGE_ENGINE_BYTES, 18_557_625)
    assert.equal(
      IMAGE_ENGINE_SHA256,
      'e0bec2b7c834cf54bea5e59530f6e05cf037ad529ab7a6d09c98714e8bd969a1',
    )
    assert.equal(IMAGE_ENGINE_URL, '')
    assert.match(kotlinManifest, /const val PACK_ID = ImageEngine\.PACK_ID/)
    assert.match(imageBridge, /const val PACK_ID = "image-engine-ondevice"/)
    assert.match(kotlinManifest, /const val VERSION = "be0e34480dad-p4"/)
    assert.match(kotlinManifest, /pocket-image-be0e34480dad-p4-arm64\.tar\.bz2/)
    assert.match(kotlinManifest, /18_557_625L/)
    assert.match(kotlinManifest, /e0bec2b7c834cf54bea5e59530f6e05cf037ad529ab7a6d09c98714e8bd969a1/)
    assert.match(kotlinManifest, /image-packs/)
    const imageBuild = readFileSync(
      join(here, '../../../../scripts/build-sepzok-image-prebuilt.sh'),
      'utf8',
    )
    assert.match(imageBuild, /ANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON/)
    assert.match(imageBuild, /check-elf-16kb-align\.sh/)
    const asmRoot = resolveAssemblyRoot()
    const imagePackPath = asmRoot
      ? join(asmRoot, 'private/scripts/pack-sepzok-image-engine.sh')
      : ''
    if (existsSync(imagePackPath)) {
      assert.match(readFileSync(imagePackPath, 'utf8'), /check-elf-16kb-align\.sh/)
    }
    const imageUploadPath = asmRoot
      ? join(asmRoot, 'private/scripts/upload-image-packs-hosting.sh')
      : ''
    if (imageUploadPath && existsSync(imageUploadPath)) {
      const imageUpload = readFileSync(imageUploadPath, 'utf8')
      assert.match(imageUpload, /be0e34480dad-p4/)
      assert.doesNotMatch(imageUpload, /pocket-image-\*-arm64\.tar\.bz2 \| head/)
    }
  })

  it('formats engine size for UI', () => {
    assert.equal(formatImageEngineMb(IMAGE_ENGINE_BYTES), 18)
  })

  it('recognizes only the engine pack id', () => {
    assert.equal(isImageEnginePackId(IMAGE_ENGINE_PACK_ID), true)
    assert.equal(isImageEnginePackId('image-ondevice-fast'), false)
  })
})

describe('image engine packaging', () => {
  it('excludes libsepzok_image.so from every flavor', () => {
    assert.match(
      gradle,
      /variant\.packaging\.jniLibs\.excludes\.add\("\*\*\/lib\*_\${kind}\.so"\)/,
    )
    assert.match(gradle, /listOf\("image", "llm", "needle"\)/)
  })

  it('does not fail the build when the prebuilt so is missing', () => {
    assert.doesNotMatch(gradle, /Missing prebuilt libsepzok_image/)
    assert.doesNotMatch(gradle, /POCKET_IMAGE_FROM_SOURCE/)
  })
})

describe('image engine load path', () => {
  it('JNI symbols match app.sepzok.runtime and never the old pocket package', () => {
    const imageJni = readFileSync(
      join(
        here,
        '../../../../apps/mobile-shell/android/app/src/main/cpp/image/sepzok_image_jni.cpp',
      ),
      'utf8',
    )
    assert.match(imageJni, /Java_app_sepzok_runtime_image_SdCppBackend_nativeLoad/)
    assert.doesNotMatch(imageJni, /Java_app_pocket_runtime_/)
    assert.match(backend, /package app\.sepzok\.runtime\.image/)
  })

  it('loads via ImageEngineLoader.ensureLoaded and never System.loadLibrary', () => {
    assert.match(core, /ImageEngine\.ensureReady/)
    assert.match(core, /"downloadEngine"/)
    assert.match(core, /ensureEngineReady/)
    const loadFn = core.slice(core.indexOf('private fun loadPack('))
    const loadNext = loadFn.search(/\n    private fun (?!loadPack)/)
    const loadBody = loadNext >= 0 ? loadFn.slice(0, loadNext) : loadFn
    assert.match(loadBody, /ensureEngineReady\(\)/)
    assert.doesNotMatch(loadBody, /ImageEngine\.ensureReady/)
    assert.doesNotMatch(backend, /System\.loadLibrary\("pocket_image"\)/)
    assert.doesNotMatch(core + backend, /image_engine_missing|engine_not_installed|engine_missing/)
    assert.match(core + backend, /img_native_not_installed|img_native_missing/)
    assert.match(backend, /ImageEngineLoader\.isLoaded\(\)/)
    const generateFn = core.slice(core.indexOf('private fun generateParsed('))
    const nextFn = generateFn.search(/\n    private fun (?!generateParsed)/)
    const body = nextFn >= 0 ? generateFn.slice(0, nextFn) : generateFn
    assert.match(body, /ImageEngine\.ensureReady/)
    assert.match(body, /synchronized\(lock\) \{ loadedPackId \}/)
    assert.doesNotMatch(body, /loadPack\(/)
  })

  it('available does not require the engine to be linked', () => {
    assert.match(
      core,
      /ImageHost\.requireCap\(\) && arm64/,
    )
    assert.match(core, /\.put\("engineInstalled", ImageEngine\.isInstalled/)
  })
})

describe('image engine generation params', () => {
  it('JNI takes steps, cfg, seed, and negative prompt instead of hardcoding cfg=0 steps=1', () => {
    const imageJni = readFileSync(
      join(
        here,
        '../../../../apps/mobile-shell/android/app/src/main/cpp/image/sepzok_image_jni.cpp',
      ),
      'utf8',
    )
    assert.match(imageJni, /sample_params\.sample_steps = steps/)
    assert.match(imageJni, /EULER_A_SAMPLE_METHOD/)
    assert.match(imageJni, /DISCRETE_SCHEDULER/)
    assert.doesNotMatch(imageJni, /LCM_SAMPLE_METHOD/)
    assert.match(imageJni, /guidance\.txt_cfg = cfg/)
    assert.match(imageJni, /negative_prompt/)
    assert.match(imageJni, /sd_set_preview_callback/)
    assert.match(imageJni, /PREVIEW_PROJ/)
    assert.doesNotMatch(imageJni, /sample_steps = 1/)
    assert.doesNotMatch(imageJni, /txt_cfg = 0/)
    assert.match(imageJni, /steps > 20/)
    assert.doesNotMatch(imageJni, /steps > 8/)
    assert.match(backend, /onNativePreview/)
    assert.match(backend, /nativeGenerate\(/)
    assert.match(core, /"generateAsync"/)
    assert.match(core, /ImageGenParams\.parse/)
  })
})

describe('image engine settings panel', () => {
  it('shows txt2img params and live step preview', () => {
    assert.match(panel, /ondevice-image-studio/)
    assert.match(panel, /settings\.ondeviceImage\.steps/)
    assert.match(panel, /settings\.ondeviceImage\.cfg/)
    assert.match(panel, /settings\.ondeviceImage\.seed/)
    assert.match(panel, /settings\.ondeviceImage\.negativePrompt/)
    assert.match(panel, /settings\.ondeviceImage\.size/)
    assert.match(panel, /onStep/)
    assert.match(panel, /setPreviewSrc/)
    assert.match(panel, /SettingsSlider/)
    assert.doesNotMatch(panel, /generateOnDeviceImage\(\{\s*prompt,\s*size: 512/)
  })

  it('wires engine download separately from the model pack', () => {
    assert.match(panel, /startOnDevicePackDownload|queueOnDevicePackDownload/)
    assert.match(panel, /isImageEnginePackId/)
    assert.match(panel, /IMAGE_ENGINE_PACK_ID/)
    assert.match(panel, /settings\.ondeviceImage\.engineDownloadMb/)
    assert.match(panel, /if \(isImageEnginePackId\(ev\.packId\)\)/)
    assert.match(panel, /noteModuleInstalled\(pack\.id\)/)
    assert.doesNotMatch(panel, /if \(pack\) setPrefs\(markOnDeviceImagePackInstalled\(pack\.id\)\)/)
  })
})
