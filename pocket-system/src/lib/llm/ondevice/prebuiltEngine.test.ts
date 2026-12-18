import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '../../../..')
const JNI = join(
  ROOT,
  'apps/mobile-shell/android/app/src/main/jniLibs/arm64-v8a',
)
const MANIFEST = join(JNI, 'PREBUILT.json')

describe('prebuilt sepzok_llm engine', () => {
  it('Gradle still knows how to rebuild from source, but APK never ships the so', () => {
    const gradle = readFileSync(
      join(ROOT, 'apps/mobile-shell/android/app/build.gradle.kts'),
      'utf8',
    )
    assert.match(gradle, /POCKET_LLM_FROM_SOURCE/)
    assert.match(gradle, /listOf\("image", "llm", "needle"\)/)
    assert.match(gradle, /variant\.packaging\.jniLibs\.excludes\.add\("\*\*\/lib\*\_\$\{kind\}\.so"\)/)
    const cmake = readFileSync(
      join(ROOT, 'apps/mobile-shell/android/app/src/main/cpp/CMakeLists.txt'),
      'utf8',
    )
    assert.match(cmake, /BUILD_SHARED_LIBS OFF/)
    assert.match(cmake, /add_library\(sepzok_llm SHARED sepzok_llm_jni\.cpp\)/)
  })

  it('loads libsepzok_llm via LlmEngineLoader System.load, never loadLibrary', () => {
    const backend = readFileSync(
      join(
        ROOT,
        'plugins/ondevice-engine-llamacpp/android/src/main/kotlin/app/sepzok/runtime/llm/LlamaCppBackend.kt',
      ),
      'utf8',
    )
    const loader = readFileSync(
      join(
        ROOT,
        'plugins/ondevice-engine-llamacpp/android/src/main/kotlin/app/sepzok/runtime/llm/LlmEngineLoader.kt',
      ),
      'utf8',
    )
    assert.match(loader, /System\.load\(file\.absolutePath\)/)
    assert.doesNotMatch(backend, /System\.loadLibrary\(/)
    assert.doesNotMatch(loader, /System\.loadLibrary\(/)
  })

  it('PREBUILT.json still pins llama tag when present', () => {
    if (!existsSync(MANIFEST)) return
    const meta = JSON.parse(readFileSync(MANIFEST, 'utf8')) as {
      lib: string
      llamaTag: string
      ndk: string
      abi: string
    }
    assert.equal(meta.lib, 'libsepzok_llm.so')
    assert.equal(meta.abi, 'arm64-v8a')
    assert.equal(meta.llamaTag, 'b9222')
    assert.equal(meta.ndk, '27.2.12479018')
  })
})

describe('prebuilt sepzok_needle engine', () => {
  it('Gradle excludes Needle so and does not fail closed', () => {
    const gradle = readFileSync(
      join(ROOT, 'apps/mobile-shell/android/app/build.gradle.kts'),
      'utf8',
    )
    assert.match(gradle, /listOf\("image", "llm", "needle"\)/)
    assert.match(gradle, /variant\.packaging\.jniLibs\.excludes\.add\("\*\*\/lib\*\_\$\{kind\}\.so"\)/)
    assert.doesNotMatch(gradle, /Missing prebuilt libsepzok_needle/)
    const cmake = readFileSync(
      join(ROOT, 'apps/mobile-shell/android/app/src/main/cpp/needle/CMakeLists.txt'),
      'utf8',
    )
    assert.match(cmake, /add_library\(sepzok_needle SHARED sepzok_needle_jni\.cpp\)/)
  })

  it('loads libsepzok_needle via NeedleEngineLoader System.load, never loadLibrary', () => {
    const needleKotlin = join(
      ROOT,
      'plugins/ondevice-engine-needle/android/src/main/kotlin/app/sepzok/runtime/llm',
    )
    const backend = readFileSync(join(needleKotlin, 'NeedleBackend.kt'), 'utf8')
    const loader = readFileSync(join(needleKotlin, 'NeedleEngineLoader.kt'), 'utf8')
    assert.match(loader, /System\.load\(file\.absolutePath\)/)
    assert.doesNotMatch(backend, /System\.loadLibrary\(/)
    assert.doesNotMatch(loader, /System\.loadLibrary\(/)
  })
})
