import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { resolveAssemblyRoot } from '../../../../packages/plugin-tools/assembly-root.mjs'
import {
  LLM_ENGINE_ARCHIVE,
  LLM_ENGINE_BYTES,
  LLM_ENGINE_PACK_ID,
  LLM_ENGINE_SHA256,
  LLM_ENGINE_URL,
  LLM_ENGINE_VERSION,
  formatLlmEngineMb,
  isLlmEnginePackId,
} from './engine.ts'
import {
  NATIVE_LLM_ENGINE_PACKS,
  isNativeLlmEnginePackId,
  isOnDeviceLlmNativeEnginePackId,
  nativeLlmEnginePack,
} from './nativeEngines.ts'

const nativeRow = nativeLlmEnginePack('needle-engine-ondevice')
const NATIVE_TEST_PACK_ID = 'needle-engine-ondevice'

const here = dirname(fileURLToPath(import.meta.url))
const kotlinLlm = readFileSync(
  join(
    here,
    '../../../../plugins/ondevice-engine-llamacpp/android/src/main/kotlin/app/sepzok/runtime/llm/LlmEngineManifest.kt',
  ),
  'utf8',
)
const kotlinNeedle = readFileSync(
  join(
    here,
    '../../../../plugins/ondevice-engine-needle/android/src/main/kotlin/app/sepzok/runtime/llm/NeedleEngineManifest.kt',
  ),
  'utf8',
)
const gradle = readFileSync(
  join(here, '../../../../apps/mobile-shell/android/app/build.gradle.kts'),
  'utf8',
)
const llamaBackend = readFileSync(
  join(
    here,
    '../../../../plugins/ondevice-engine-llamacpp/android/src/main/kotlin/app/sepzok/runtime/llm/LlamaCppBackend.kt',
  ),
  'utf8',
)
const needleBackend = readFileSync(
  join(
    here,
    '../../../../plugins/ondevice-engine-needle/android/src/main/kotlin/app/sepzok/runtime/llm/NeedleBackend.kt',
  ),
  'utf8',
)
const core = readFileSync(
  join(
    here,
    '../../../../plugins/ondevice-engine-llamacpp/android/src/main/kotlin/app/sepzok/runtime/llm/LlmOnDeviceCore.kt',
  ),
  'utf8',
)
const panel = readFileSync(join(here, '../../../components/OnDeviceLlmPanel.tsx'), 'utf8')

describe('llm ondevice engine manifest', () => {
  it('pins hosted engine tarball and twins Kotlin', () => {
    assert.equal(LLM_ENGINE_PACK_ID, 'llm-engine-ondevice')
    assert.equal(LLM_ENGINE_VERSION, 'b9222')
    assert.equal(LLM_ENGINE_ARCHIVE, 'zaoget-llm-b9222-arm64.tar.bz2')
    assert.equal(LLM_ENGINE_BYTES, 2_188_533)
    assert.equal(
      LLM_ENGINE_SHA256,
      '774cfc01a041d05db7818232a28e39b6257539d5203bb6dde5d205abaf08c207',
    )
    assert.equal(LLM_ENGINE_URL, '')
    const chatEngine = readFileSync(
      join(
        here,
        '../../../../apps/mobile-shell/android/plugin-api/src/main/kotlin/app/sepzok/plugin/ChatEngine.kt',
      ),
      'utf8',
    )
    assert.match(chatEngine, /const val PACK_ID = "llm-engine-ondevice"/)
    assert.match(kotlinLlm, /const val PACK_ID = ChatEngine\.PACK_ID/)
    assert.match(kotlinLlm, /const val VERSION = "b9222"/)
    assert.match(kotlinLlm, /zaoget-llm-b9222-arm64\.tar\.bz2/)
    assert.match(kotlinLlm, /2_188_533L/)
    assert.match(kotlinLlm, /774cfc01a041d05db7818232a28e39b6257539d5203bb6dde5d205abaf08c207/)
    assert.match(kotlinLlm, /text != SHA256/)
    const installer = readFileSync(
      join(
        here,
        '../../../../plugins/ondevice-base/android/src/main/kotlin/app/sepzok/runtime/ondevice/OnDevicePackInstaller.kt',
      ),
      'utf8',
    )
    assert.match(installer, /fun installedMarkerMatches/)
    assert.match(installer, /marker\.readText\(\)\.trim\(\) == want/)
    assert.match(kotlinLlm, /llm-packs/)
    const llmBuild = readFileSync(
      join(here, '../../../../scripts/build-sepzok-llm-prebuilt.sh'),
      'utf8',
    )
    assert.match(llmBuild, /ANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON/)
    assert.match(llmBuild, /check-elf-16kb-align\.sh/)
    const assemblyRoot = resolveAssemblyRoot()
    const llmPackPath = assemblyRoot
      ? join(assemblyRoot, 'private/scripts/pack-sepzok-llm-engine.sh')
      : ''
    if (existsSync(llmPackPath)) {
      assert.match(readFileSync(llmPackPath, 'utf8'), /check-elf-16kb-align\.sh/)
    }
  })

  it('applies the MiniCPM5 vocab patch onto llama.cpp b9222', () => {
    const patch = readFileSync(
      join(here, '../../../../scripts/patches/llama-b9222-minicpm5-vocab.patch'),
      'utf8',
    )
    const vendor = readFileSync(
      join(here, '../../../../scripts/vendor-llamacpp.sh'),
      'utf8',
    )
    assert.match(patch, /LLAMA_VOCAB_PRE_TYPE_MINICPM5/)
    assert.match(patch, /tokenizer_pre == "minicpm5"/)
    assert.match(patch, /ignore_merges = true/)
    assert.match(patch, /case LLAMA_VOCAB_PRE_TYPE_MINICPM5:/)
    assert.match(patch, /\\p\{N\}\{1,3\}/)
    assert.doesNotMatch(patch, /pre_type = LLAMA_VOCAB_PRE_TYPE_DEFAULT/)
    assert.match(vendor, /llama-b9222-minicpm5-vocab\.patch/)
    assert.match(vendor, /patch -d "\$DEST" -p1/)
    assert.doesNotMatch(vendor, /patch .* \|\| true/)
    assert.match(vendor, /MiniCPM5 vocab patch failed to apply/)
  })

  it('pins Needle engine tarball and twins Kotlin', () => {
    assert.ok(nativeRow)
    assert.equal(nativeRow.packId, NATIVE_TEST_PACK_ID)
    assert.equal(nativeRow.version, 'needle2')
    assert.equal(nativeRow.archive, 'sepzap-needle-needle2-arm64.tar.bz2')
    assert.equal(nativeRow.bytes, 14_765_564)
    assert.equal(
      nativeRow.sha256,
      '1f5bd2f010a9c040979b25b177884a551ab72b9a71f4505e3bca0d0b1b6db2dd',
    )
    assert.equal(nativeRow.modelRole, 'tool')
    assert.equal(nativeRow.titleKey, 'settings.ondevice.actionEngine')
    assert.equal(nativeRow.url, '')
    assert.equal(NATIVE_LLM_ENGINE_PACKS.length, 1)
    assert.match(kotlinNeedle, /const val PACK_ID = "needle-engine-ondevice"/)
    assert.match(kotlinNeedle, /14_765_564L/)
    assert.match(kotlinNeedle, /1f5bd2f010a9c040979b25b177884a551ab72b9a71f4505e3bca0d0b1b6db2dd/)
  })

  it('formats engine size for UI', () => {
    assert.equal(formatLlmEngineMb(LLM_ENGINE_BYTES), 2)
    assert.equal(formatLlmEngineMb(nativeRow?.bytes ?? 0), 14)
  })

  it('recognizes only the engine pack ids', () => {
    assert.equal(isLlmEnginePackId(LLM_ENGINE_PACK_ID), true)
    assert.equal(isNativeLlmEnginePackId(NATIVE_TEST_PACK_ID), true)
    assert.equal(isOnDeviceLlmNativeEnginePackId(LLM_ENGINE_PACK_ID), true)
    assert.equal(isOnDeviceLlmNativeEnginePackId(NATIVE_TEST_PACK_ID), true)
    assert.equal(isLlmEnginePackId('qwen35-08b'), false)
    assert.equal(isNativeLlmEnginePackId('needle2'), false)
  })
})

describe('llm engine packaging', () => {
  it('excludes llama and Needle so from every flavor', () => {
    assert.match(
      gradle,
      /variant\.packaging\.jniLibs\.excludes\.add\("\*\*\/lib\*_\${kind}\.so"\)/,
    )
    assert.match(gradle, /listOf\("image", "llm", "needle"\)/)
    assert.doesNotMatch(gradle, /flavorName == "player"[\s\S]*libsepzok_llm/)
  })

  it('does not package Needle weights in the APK', () => {
    assert.doesNotMatch(gradle, /bundled-assets/)
    assert.doesNotMatch(gradle, /needle2\.cact/)
  })

  it('does not fail the build when the prebuilt so or cact is missing', () => {
    assert.doesNotMatch(gradle, /Missing prebuilt libsepzok_llm/)
    assert.doesNotMatch(gradle, /Missing prebuilt libsepzok_needle/)
    assert.doesNotMatch(gradle, /Missing bundled needle2\.cact/)
  })
})

describe('llm engine load path', () => {
  it('JNI symbols match app.sepzok.runtime and never the old pocket package', () => {
    const llmJni = readFileSync(
      join(here, '../../../../apps/mobile-shell/android/app/src/main/cpp/sepzok_llm_jni.cpp'),
      'utf8',
    )
    const needleJni = readFileSync(
      join(
        here,
        '../../../../apps/mobile-shell/android/app/src/main/cpp/needle/sepzok_needle_jni.cpp',
      ),
      'utf8',
    )
    assert.match(llmJni, /Java_app_sepzok_runtime_llm_LlamaCppBackend_nativeLoad/)
    assert.match(needleJni, /Java_app_sepzok_runtime_llm_NeedleBackend_nativeLoad/)
    assert.doesNotMatch(llmJni, /Java_app_pocket_runtime_/)
    assert.doesNotMatch(needleJni, /Java_app_pocket_runtime_/)
    assert.match(llamaBackend, /package app\.sepzok\.runtime\.llm/)
    assert.match(needleBackend, /package app\.sepzok\.runtime\.llm/)
  })

  it('loads via System.load absolute path and never System.loadLibrary', () => {
    assert.match(core, /ChatEngine\.ensureReady/)
    assert.match(core, /ToolModelBridge\.ensureReady/)
    assert.doesNotMatch(core, /LlmEngineLoader|LlamaCppBackend|LlmEngineManifest/)
    assert.doesNotMatch(core, /NeedleEngineLoader|NeedleEngineManifest|NeedleBackend/)
    const needleLoader = readFileSync(
      join(
        here,
        '../../../../plugins/ondevice-engine-needle/android/src/main/kotlin/app/sepzok/runtime/llm/NeedleEngineLoader.kt',
      ),
      'utf8',
    )
    assert.match(needleLoader, /fun ensureLoaded/)
    assert.match(needleLoader, /System\.load\(file\.absolutePath\)/)
    assert.match(core, /"downloadEngine"/)
    assert.match(core, /ensureLlmEngineReady/)
    assert.match(core, /ensureNeedleEngineReady/)
    assert.doesNotMatch(llamaBackend, /System\.loadLibrary\(/)
    assert.doesNotMatch(needleBackend, /System\.loadLibrary\(/)
    assert.match(llamaBackend, /LlmEngineLoader\.isLoaded\(\)/)
    assert.match(needleBackend, /NeedleEngineLoader\.isLoaded\(\)/)
  })

  it('available and recommend do not require the engine to be linked', () => {
    assert.match(core, /LlmHost\.requireCap\(\) && arm64/)
    const pocketApp = readFileSync(
      join(
        here,
        '../../../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/PocketApp.kt',
      ),
      'utf8',
    )
    assert.match(pocketApp, /LlmHost\.capOn = \{ EditionCaps\.on\("ondevice\.llm"\) \}/)
    assert.match(core, /\.put\("engineInstalled", ChatEngine\.isInstalled/)
    assert.doesNotMatch(core, /available".*engineLinked/)
  })

  it('vision-missing errors point at the official channel, not Sepzok', () => {
    assert.match(core, /或用随造官方通道/)
    assert.doesNotMatch(core, /Pocket 官方通道/)
  })

  it('gates native load on RAM and caps n_batch so a failed load cannot kill the process', () => {
    const llmJni = readFileSync(
      join(here, '../../../../apps/mobile-shell/android/app/src/main/cpp/sepzok_llm_jni.cpp'),
      'utf8',
    )
    const manifest = readFileSync(
      join(
        here,
        '../../../../plugins/ondevice-engine-llamacpp/android/src/main/kotlin/app/sepzok/runtime/llm/LlmModelManifest.kt',
      ),
      'utf8',
    )
    assert.match(core, /LlmModelManifest\.loadGateReason/)
    assert.match(core, /gate == "low_ram" \|\| gate == "low_avail"/)
    const loadFn = core.slice(core.indexOf('private fun loadModel'))
    const nativeCall = loadFn.indexOf('ChatEngine.loadModel(')
    const gateCall = loadFn.indexOf('loadGateReason')
    assert.ok(gateCall >= 0 && nativeCall > gateCall)
    assert.match(manifest, /LOAD_RUNTIME_MB = 120L/)
    assert.match(manifest, /DOWNLOAD_RUNTIME_MB = 400L/)
    assert.match(manifest, /MAX_N_BATCH = 512/)
    assert.match(llmJni, /n_batch_cap = 512/)
    assert.match(llmJni, /cparams\.n_batch = std::min/)
    assert.doesNotMatch(llmJni, /cparams\.n_batch = cparams\.n_ctx;/)
    assert.match(llmJni, /catch \(const std::exception/)
    assert.match(llmJni, /return env->NewStringUTF\("exception"\)/)
    assert.match(llmJni, /utf8_to_utf16_lossy/)
    assert.match(llmJni, /jstring new_jstring/)
    const chatFn = llmJni.slice(
      llmJni.indexOf('Java_app_sepzok_runtime_llm_LlamaCppBackend_nativeChat('),
    )
    const chatEnd = chatFn.indexOf('Java_app_sepzok_runtime_llm_LlamaCppBackend_nativeChatVision')
    const chatBody = chatEnd > 0 ? chatFn.slice(0, chatEnd) : chatFn
    assert.match(chatBody, /return new_jstring\(env, out\)/)
    assert.doesNotMatch(chatBody, /NewStringUTF\(out\.c_str\(\)\)/)
    const generate = llmJni.slice(llmJni.indexOf('std::string generate_locked'))
    const generateEnd = generate.indexOf('std::string generate_vision_locked')
    const generateBody = generateEnd > 0 ? generate.slice(0, generateEnd) : generate
    assert.match(generateBody, /prompt_too_long/)
    assert.match(generateBody, /nativeLastChatError|g_chat_error/)
    assert.match(generateBody, /llama_n_batch/)
    assert.match(generateBody, /for \(int pos = 0; pos < n_tok;/)
    assert.doesNotMatch(
      generateBody,
      /llama_batch_get_one\(\s*tokens\.data\(\)\s*,\s*n_tok\s*\)/,
    )
    assert.match(llmJni, /Java_app_sepzok_runtime_llm_LlamaCppBackend_nativeLastChatError/)
    assert.match(llamaBackend, /fromNativeEmpty\(nativeLastChatError/)
  })

  it('does not NewStringUTF model bytes in Needle or image load logs', () => {
    const needle = readFileSync(
      join(here, '../../../../apps/mobile-shell/android/app/src/main/cpp/needle/sepzok_needle_jni.cpp'),
      'utf8',
    )
    const image = readFileSync(
      join(here, '../../../../apps/mobile-shell/android/app/src/main/cpp/image/sepzok_image_jni.cpp'),
      'utf8',
    )
    assert.match(needle, /jstring new_jstring/)
    assert.match(needle, /return new_jstring\(env, out\)/)
    assert.doesNotMatch(needle, /NewStringUTF\(out\.c_str\(\)\)/)
    assert.match(image, /jstring new_jstring/)
    assert.match(image, /return new_jstring\(env, g_load_logs\)/)
    assert.doesNotMatch(image, /NewStringUTF\(g_load_logs\.c_str\(\)\)/)
  })

  it('persists every PocketBridge *Rpc through guardedRpc and NativeCrashLog', () => {
    const main = readFileSync(
      join(
        here,
        '../../../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/bridge/PocketBridge.kt',
      ),
      'utf8',
    )
    const guard = readFileSync(
      join(
        here,
        '../../../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/PocketBridgeGuard.kt',
      ),
      'utf8',
    )
    assert.match(guard, /NativeCrashLog\.write/)
    assert.match(guard, /OnDeviceRuntimeLog\.error/)
    assert.match(guard, /kind = "bridge"/)
    const rpcFns = [...main.matchAll(/fun (\w+Rpc)\(/g)].map((m) => m[1])
    assert.ok(rpcFns.length > 10, `expected many *Rpc methods, got ${rpcFns.length}`)
    for (const name of rpcFns) {
      if (name === 'guardedRpc') continue
      const start = main.indexOf(`fun ${name}(`)
      assert.ok(start >= 0, name)
      const next = main.indexOf('\n    fun ', start + 1)
      const slice = next > 0 ? main.slice(start, next) : main.slice(start)
      assert.match(
        slice,
        /guardedRpc\(|hostRpc\(|BridgeGateway\.handle\(|PocketBridgeGuard\.rpcEnvelope|SpeechBridgeGuard\./,
        `${name} must use guardedRpc or PocketBridgeGuard`,
      )
    }
    const shareAt = main.indexOf('fun shareOutbound(token: String?, json: String?): String')
    assert.ok(shareAt >= 0)
    const shareSlice = main.slice(shareAt, shareAt + 700)
    assert.match(shareSlice, /validHostBridgeToken\(token\)/)
    assert.match(shareSlice, /guardedRpc\(/)
    const replayAt = main.indexOf('fun setCreateReplayLab(token: String?, id: String?): String')
    assert.ok(replayAt >= 0)
    const replaySlice = main.slice(replayAt, replayAt + 700)
    assert.match(replaySlice, /validHostBridgeToken\(token\)/)
    assert.match(replaySlice, /guardedRpc\(/)
    assert.doesNotMatch(replaySlice, /catch \(e: Exception\)/)
  })
})

describe('llm engine settings panel', () => {
  it('wires llama engine download separately and ignores engine done for SLM bind', () => {
    assert.match(panel, /startOnDevicePackDownload|queueOnDevicePackDownload/)
    assert.match(panel, /isLlmEnginePackId/)
    assert.match(panel, /LLM_ENGINE_PACK_ID/)
    assert.match(panel, /settings\.ondevice\.engineDownloadMb/)
    assert.match(panel, /isOnDeviceLlmNativeEnginePackId\(packId\)/)
    assert.match(panel, /noteModuleInstalled\(packId\)/)
    assert.doesNotMatch(panel, /isChatOnDeviceModel\(packId\)/)
    assert.doesNotMatch(panel, /isBundledOnDeviceModel/)
    assert.doesNotMatch(panel, /bundledReady/)
  })

  it('does not repeat install or select on model details', () => {
    const start = panel.indexOf("if ((props.section || 'hub') === 'model')")
    const end = panel.lastIndexOf("return (\n    <div className=\"settings-groups\">")
    assert.ok(start > 0 && end > start)
    const item = panel.slice(start, end)
    assert.match(item, /settings\.ondevice\.load/)
    assert.match(item, /settings\.ai\.quickTest/)
    assert.doesNotMatch(item, /settings\.ondevice\.use/)
    assert.doesNotMatch(item, /settings\.ondevice\.download/)
    assert.doesNotMatch(item, /settings\.ondevice\.remove/)
    assert.doesNotMatch(item, /settings\.ondevice\.cancel/)
  })
})
