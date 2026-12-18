import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { resolveAssemblyRoot } from '../../../../packages/plugin-tools/assembly-root.mjs'
import {
  SPEECH_ENGINE_ARCHIVE,
  SPEECH_ENGINE_BYTES,
  SPEECH_ENGINE_PACK_ID,
  SPEECH_ENGINE_SHA256,
  SPEECH_ENGINE_URL,
  SPEECH_ENGINE_VERSION,
  formatSpeechEngineMb,
} from '../../../../plugins/ondevice-engine-sherpa/web/ondevice/engine.ts'

const here = dirname(fileURLToPath(import.meta.url))
const kotlin = readFileSync(
  join(
    here,
    '../../../../plugins/ondevice-engine-sherpa/android/src/main/kotlin/app/sepzok/runtime/speech/SpeechEngineManifest.kt',
  ),
  'utf8',
)
const generatedKotlin = readFileSync(
  join(
    here,
    '../../../../plugins/ondevice-engine-sherpa/android/src/main/kotlin/app/sepzok/runtime/speech/SpeechEngineManifestGenerated.kt',
  ),
  'utf8',
)
const engineSource = readFileSync(join(here, '../../../../plugins/ondevice-engine-sherpa/web/ondevice/engine.ts'), 'utf8')
const bridge = readFileSync(
  join(
    here,
    '../../../../apps/mobile-shell/android/plugin-api/src/main/kotlin/app/sepzok/plugin/SpeechEngine.kt',
  ),
  'utf8',
)
const assemblyRoot = resolveAssemblyRoot()
const packScriptPath = assemblyRoot
  ? join(assemblyRoot, 'private/scripts/pack-sherpa-speech-engine.sh')
  : ''

describe('speech ondevice engine manifest', () => {
  it('pins hosted engine tarball and twins Kotlin', () => {
    assert.equal(SPEECH_ENGINE_PACK_ID, 'speech-engine-ondevice')
    assert.equal(SPEECH_ENGINE_VERSION, '1.13.5')
    assert.equal(SPEECH_ENGINE_ARCHIVE, 'sherpa-onnx-1.13.5-arm64.tar.bz2')
    assert.equal(SPEECH_ENGINE_BYTES, 10_788_519)
    assert.equal(
      SPEECH_ENGINE_SHA256,
      '20a769aa15923515860a008af530901b0e419b5d10ecdaf5c4fae5855a686fad',
    )
    assert.equal(SPEECH_ENGINE_URL, '')
    assert.match(kotlin, /const val PACK_ID = SpeechEngineManifestGenerated.PACK_ID/)
    assert.match(generatedKotlin, /const val PACK_ID = "speech-engine-ondevice"/)
    assert.match(bridge, /const val PACK_ID = "speech-engine-ondevice"/)
    assert.match(generatedKotlin, /10_788_519L/)
    assert.match(generatedKotlin, /20a769aa15923515860a008af530901b0e419b5d10ecdaf5c4fae5855a686fad/)
    assert.doesNotMatch(kotlin, /20a769aa15923515860a008af530901b0e419b5d10ecdaf5c4fae5855a686fad/)
    assert.doesNotMatch(kotlin, /10_788_519L/)
    assert.doesNotMatch(engineSource, /20a769aa15923515860a008af530901b0e419b5d10ecdaf5c4fae5855a686fad/)
    assert.doesNotMatch(engineSource, /10_788_519/)
    assert.doesNotMatch(generatedKotlin, /c694b617ed44e2278bedacf66de6b1906bd939a4a7bad8472f7f83001b853b08/)
    assert.doesNotMatch(generatedKotlin, /10_788_197L/)
    if (existsSync(packScriptPath)) {
      const packScript = readFileSync(packScriptPath, 'utf8')
      assert.match(packScript, /speech-engine-field\.sh/)
      assert.doesNotMatch(packScript, /:-1\.13\.5/)
    }
    const fetchScript = readFileSync(
      join(here, '../../../../scripts/fetch-sherpa-onnx-android.sh'),
      'utf8',
    )
    const extractScript = readFileSync(
      join(here, '../../../../scripts/extract-sherpa-onnx-jar.sh'),
      'utf8',
    )
    assert.match(fetchScript, /speech-engine-field\.sh/)
    assert.match(extractScript, /speech-engine-field\.sh/)
    assert.doesNotMatch(fetchScript, /:-1\.13\.5/)
    assert.doesNotMatch(extractScript, /:-1\.13\.5/)
  })

  it('packs without macOS AppleDouble so the hosted sha cannot drift again', {
    skip: !existsSync(packScriptPath),
  }, () => {
    const packScript = readFileSync(packScriptPath, 'utf8')
    assert.match(packScript, /COPYFILE_DISABLE=1/)
    assert.match(packScript, /COPY_EXTENDED_ATTRIBUTES_DISABLE=1/)
  })

  it('formats engine size for UI', () => {
    assert.equal(formatSpeechEngineMb(SPEECH_ENGINE_BYTES), 10)
  })
})
