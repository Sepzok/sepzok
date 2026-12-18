import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { OFFICIAL_SPEECH_PACKS_BASE } from '../../cloud/officialEndpoints.ts'
import {
  MODELSCOPE_RESOLVE_BASE,
  SPEECH_PACKS,
  getSpeechPack,
  isSpeechPackPublished,
  modelScopeResolveUrl,
  resolveSpeechPackDownloadUrl,
  resolveSpeechPackSourceUrls,
} from '../../../../plugins/ondevice-engine-sherpa/web/ondevice/packs.ts'

const here = dirname(fileURLToPath(import.meta.url))
const kotlinCatalog = readFileSync(
  join(
    here,
    '../../../../plugins/ondevice-engine-sherpa/android/src/main/kotlin/app/sepzok/runtime/speech/SpeechPackManifestGenerated.kt',
  ),
  'utf8',
)
const kotlinManifest = readFileSync(
  join(
    here,
    '../../../../plugins/ondevice-engine-sherpa/android/src/main/kotlin/app/sepzok/runtime/speech/SpeechPackManifest.kt',
  ),
  'utf8',
)
const kotlinPaths = readFileSync(
  join(
    here,
    '../../../../plugins/ondevice-engine-sherpa/android/src/main/kotlin/app/sepzok/runtime/speech/SherpaPackPaths.kt',
  ),
  'utf8',
)
const kotlinIntegrity = readFileSync(
  join(
    here,
    '../../../../plugins/ondevice-engine-sherpa/android/src/main/kotlin/app/sepzok/runtime/speech/SpeechPackIntegrity.kt',
  ),
  'utf8',
)
const kotlinOnDevice = readFileSync(
  join(
    here,
    '../../../../plugins/ondevice-engine-sherpa/android/src/main/kotlin/app/sepzok/runtime/speech/SpeechOnDeviceCore.kt',
  ),
  'utf8',
)

describe('speech ondevice packs', () => {
  it('uses sherpa-onnx paraformer-small archive for zh ASR', () => {
    const zh = getSpeechPack('speech-asr-ondevice-zh')!
    assert.equal(zh.packLayout, 'archive')
    assert.equal(zh.modelScopeFile, 'sherpa-onnx-paraformer-zh-small-2024-03-09.tar.bz2')
    assert.equal(zh.sha256, 'da92b3db5218c5be53aad53e57d1b6e63e7fc98a0e054fbdd6dbe18e9c6b1450')
    assert.equal(zh.bytes, 77_920_048)
    assert.match(zh.sourceUrl, /sherpa-onnx-paraformer-zh-small-2024-03-09/)
  })

  it('modelScopeResolveUrl encodes file path', () => {
    const url = modelScopeResolveUrl(
      'iic/speech_paraformer-large_asr_nat-zh-cn-16k-common-vocab8404-onnx',
      'model_quant.onnx',
    )
    assert.ok(url.includes('resolve/master'))
    assert.match(url, /model_quant\.onnx/)
  })

  it('publishes the declared URL and leaves a hosted pack unpublished when the host is absent', () => {
    for (const id of ['speech-asr-ondevice-zh', 'speech-tts-ondevice-xiaoya']) {
      const pack = getSpeechPack(id)!
      assert.match(pack.sourceUrl, /^https:\/\//)
      assert.equal(isSpeechPackPublished(pack), true)
      const resolved = resolveSpeechPackDownloadUrl(pack)
      assert.deepEqual(resolved, { url: pack.sourceUrl })
    }
    const express = getSpeechPack('speech-tts-ondevice-express')!
    assert.equal(express.sourceUrl, '')
    assert.equal(isSpeechPackPublished(express), false)
    assert.deepEqual(resolveSpeechPackDownloadUrl(express), { unavailable: 'missing_source' })
  })

  it('does not fill a missing source from another URL', () => {
    const pack = getSpeechPack('speech-asr-ondevice-zh')!
    const blocked = {
      ...pack,
      sourceUrl: '',
      urlIntl: 'https://cdn.example.test/other.tar.bz2',
    }
    assert.equal(isSpeechPackPublished(blocked), false)
    assert.deepEqual(resolveSpeechPackDownloadUrl(blocked), { unavailable: 'missing_source' })
  })

  it('intl TTS xiaoya uses verified sherpa-onnx G2PW tarball', () => {
    const pack = getSpeechPack('speech-tts-ondevice-xiaoya')!
    assert.equal(isSpeechPackPublished(pack), true)
    const resolved = resolveSpeechPackDownloadUrl(pack)
    assert.equal('url' in resolved, true)
    if ('url' in resolved) {
      assert.match(resolved.url, /vits-piper-zh_CN-xiao_ya-medium\.tar\.bz2/)
    }
    assert.equal(pack.sha256, '9396a3dffbb95b037acaa18094500f58d0db9a7c4f2689554e2539717cf0db65')
    assert.equal(pack.bytes, 60_462_944)
    assert.match(kotlinCatalog, /speech-tts-ondevice-xiaoya/)
    assert.match(kotlinCatalog, /9396a3dffbb95b037acaa18094500f58d0db9a7c4f2689554e2539717cf0db65/)
    assert.match(kotlinCatalog, /nativeLayout = "piper"/)
    assert.match(kotlinCatalog, /zh_CN-xiao_ya-medium\.onnx/)
    assert.doesNotMatch(kotlinPaths, /speech-tts-ondevice-xiaoya/)
    assert.doesNotMatch(kotlinPaths, /zh_CN-xiao_ya-medium\.onnx/)
  })

  it('intl zh ASR uses sherpa-onnx paraformer-small tarball', () => {
    const pack = getSpeechPack('speech-asr-ondevice-zh')!
    assert.equal(isSpeechPackPublished(pack), true)
    const resolved = resolveSpeechPackDownloadUrl(pack)
    assert.equal('url' in resolved, true)
    if ('url' in resolved) {
      assert.match(resolved.url, /sherpa-onnx-paraformer-zh-small-2024-03-09\.tar\.bz2/)
    }
  })

  it('resolveSpeechPackSourceUrls exposes pocket and original links', () => {
    const xiaoya = getSpeechPack('speech-tts-ondevice-xiaoya')!
    const urls = resolveSpeechPackSourceUrls(xiaoya)
    assert.equal(urls.pocket, '')
    assert.match(urls.original, /vits-piper-zh_CN-xiao_ya-medium/)
    const zh = getSpeechPack('speech-asr-ondevice-zh')!
    const zhUrls = resolveSpeechPackSourceUrls(zh)
    assert.equal(zhUrls.pocket, '')
    assert.match(zhUrls.original, /sherpa-onnx-paraformer-zh-small-2024-03-09/)
  })

  it('Kotlin manifest mirrors TS pack ids and paraformer archive', () => {
    for (const pack of SPEECH_PACKS) {
      assert.match(kotlinCatalog, new RegExp(`id = "${pack.id}"`))
    }
    assert.match(kotlinCatalog, /sherpa-onnx-paraformer-zh-small-2024-03-09\.tar\.bz2/)
    assert.match(kotlinCatalog, /da92b3db5218c5be53aad53e57d1b6e63e7fc98a0e054fbdd6dbe18e9c6b1450/)
    assert.match(kotlinManifest, /modelScopeResolveUrl/)
    assert.match(kotlinCatalog, /9396a3dffbb95b037acaa18094500f58d0db9a7c4f2689554e2539717cf0db65/)
    assert.match(kotlinCatalog, /c46116994e539aa165266d96b325252728429c12535eb9d8b6a2b10f129e66b1/)
    assert.match(kotlinCatalog, /kokoro-multi-lang-v1_1\.tar\.bz2/)
    assert.match(kotlinCatalog, /a3f4c73d043860e3fd2e5b06f36795eb81de0fc8e8de6df703245edddd87dbad/)
    assert.match(kotlinCatalog, /speech-asr-ondevice-multilang/)
    assert.match(kotlinManifest, /SPEECH_PACK_HOST_BASE/)
    assert.match(kotlinManifest, /pocketHostedUrl\(row\.id, row\.fileName\)/)
  })

  it('quality TTS pack is unquantized Kokoro v1.1', () => {
    const pack = getSpeechPack('speech-tts-ondevice-quality')!
    assert.equal(pack.modelScopeFile, 'kokoro-multi-lang-v1_1.tar.bz2')
    assert.equal(pack.sha256, 'a3f4c73d043860e3fd2e5b06f36795eb81de0fc8e8de6df703245edddd87dbad')
    assert.equal(pack.bytes, 364_816_464)
    assert.equal(pack.minAvailMb, 1800)
    assert.match(pack.sourceUrl, /kokoro-multi-lang-v1_1\.tar\.bz2/)
    assert.equal(pack.modelScopeFile.includes('int8'), false)
  })

  it('does not restamp leftover Kokoro int8 quality installs', () => {
    assert.match(kotlinIntegrity, /fun isRetiredQualityInt8/)
    assert.match(kotlinIntegrity, /kokoro-int8-multi-lang-v1_1\/model\.int8\.onnx/)
    assert.match(kotlinOnDevice, /isRetiredQualityInt8/)
    assert.match(kotlinOnDevice, /Int8 quality is never restamped/)
  })

  it('express TTS pack is ZipVoice distill int8 plus vocos', () => {
    const pack = getSpeechPack('speech-tts-ondevice-express')!
    assert.equal(pack.modelScopeFile, 'zipvoice-distill-int8-zh-en-emilia-vocos.tar.bz2')
    assert.equal(pack.sha256, '37ad870a54c1046a1e8e14f0732a445dadbf4d41a46a2be9c477139c014d8e99')
    assert.equal(pack.bytes, 160_824_917)
    assert.equal(pack.minAvailMb, 800)
    assert.equal(isSpeechPackPublished(pack), false)
    assert.match(kotlinCatalog, /speech-tts-ondevice-express/)
    assert.match(kotlinCatalog, /37ad870a54c1046a1e8e14f0732a445dadbf4d41a46a2be9c477139c014d8e99/)
    assert.match(kotlinCatalog, /nativeLayout = "zipvoice"/)
    assert.match(kotlinCatalog, /vocos_24khz\.onnx/)
    assert.doesNotMatch(kotlinPaths, /speech-tts-ondevice-express/)
    assert.doesNotMatch(kotlinPaths, /vocos_24khz\.onnx/)
    assert.doesNotMatch(kotlinOnDevice, /speech-tts-ondevice-instruct/)
  })

  it('instruct TTS pack is CosyVoice3-MNN zip plus arm64 runtime', () => {
    const pack = getSpeechPack('speech-tts-ondevice-instruct')!
    assert.equal(pack.minAvailMb, 2500)
    assert.equal(pack.modelScopeFile, 'cosyvoice3-mnn-0.5b.zip')
    assert.match(kotlinCatalog, /speech-tts-ondevice-instruct/)
    assert.match(kotlinCatalog, /cosyvoice3-mnn-0\.5b\.zip/)
    assert.match(kotlinOnDevice, /fun loadedTtsPackIdLocked/)
    assert.match(kotlinOnDevice, /instructBackend\?\.loadedTtsPackId\(\) \?: backend\.loadedTtsPackId\(\)/)
    assert.match(kotlinOnDevice, /val loaded = loadedTtsPackIdLocked\(\)/)
    assert.match(kotlinOnDevice, /if \(instructId != null\) instructBackend\?\.unloadPack\(instructId\)/)
    const backend = readFileSync(
      join(
        here,
        '../../../../plugins/ondevice-engine-sherpa/android/src/main/kotlin/app/sepzok/runtime/speech/CosyVoiceMnnBackend.kt',
      ),
      'utf8',
    )
    const llmJni = readFileSync(
      join(
        here,
        '../../../../plugins/ondevice-engine-sherpa/android/src/main/kotlin/io/legado/app/cosy/CosyVoiceLlmNative.kt',
      ),
      'utf8',
    )
    assert.match(backend, /CosyVoiceLlmNative\.run/)
    assert.match(kotlinCatalog, /libcosy_conditioner_exec\.so/)
    assert.match(kotlinCatalog, /flow\.cfg-student-2step\.batch1\.fp16\.mnn/)
    assert.doesNotMatch(backend, /libcosy_conditioner_exec\.so/)
    assert.doesNotMatch(backend, /flow\.cfg-student-2step/)
    assert.doesNotMatch(backend, /private fun nativeSynthesize/)
    assert.match(llmJni, /package io\.legado\.app\.cosy/)
    assert.match(llmJni, /external fun run/)
    assert.match(kotlinCatalog, /arm64-v8a/)
    assert.match(kotlinCatalog, /parent:lib/)
    assert.match(kotlinCatalog, /model:lib/)
    assert.doesNotMatch(backend, /arm64-v8a/)
    assert.match(backend, /names\("libDirs"\)/)
    assert.match(backend, /CosyVoicePaths\.file\(/)
    assert.match(backend, /CosyVoiceMnnNative\.ensureLoaded[\s\S]*?ttsPackId = packId/)
    assert.doesNotMatch(backend, /ttsPackId = packId[\s\S]*?CosyVoiceMnnNative\.ensureLoaded/)
    assert.match(backend, /SpeechAsrLog\.error\("cosy System\.load failed/)
    assert.match(
      kotlinOnDevice,
      /nativeLayout != "cosyvoice" && !SpeechEngine\.isInstalled/,
    )
    assert.match(kotlinOnDevice, /emotion_engine_missing/)
    assert.match(kotlinOnDevice, /speech-emotion-engine-ondevice/)
    assert.match(kotlinOnDevice, /canonicalSpeechPackId/)
    assert.match(
      kotlinOnDevice,
      /SpeechPackManifest\.uniqueLayoutId\("cosyvoice"\)/,
    )
    const sherpaPlugin = readFileSync(
      join(
        here,
        '../../../../plugins/ondevice-engine-sherpa/android/src/main/kotlin/app/sepzok/plugin/sherpa/SherpaEnginePlugin.kt',
      ),
      'utf8',
    )
    assert.match(sherpaPlugin, /nativeLayout[\s\S]*?"cosyvoice"[\s\S]*?CosyVoicePaths\.resolveLib/)
    assert.match(kotlinOnDevice, /SpeechPackIntegrity\.isCorrupt\(/)
    const zipExtract = readFileSync(
      join(
        here,
        '../../../../plugins/ondevice-base/android/src/main/kotlin/app/sepzok/runtime/speech/ZipExtract.kt',
      ),
      'utf8',
    )
    assert.match(zipExtract, /import java\.util\.zip\.ZipFile/)
    assert.match(zipExtract, /ZipFile\(archive\)/)
    assert.doesNotMatch(zipExtract, /import java\.util\.zip\.ZipInputStream/)
    if (pack.sha256.trim()) {
      assert.equal(isSpeechPackPublished(pack), false)
      assert.match(pack.sha256, /^[a-f0-9]{64}$/)
      assert.ok(pack.bytes > 1_000_000_000)
    }
  })

  it('Kotlin path resolver prefers sherpa int8 ASR and unquantized Kokoro', () => {
    assert.match(kotlinCatalog, /model\.int8\.onnx/)
    assert.match(kotlinCatalog, /voices\.bin/)
    assert.doesNotMatch(kotlinPaths, /model\.int8\.onnx/)
    assert.doesNotMatch(kotlinPaths, /voices\.bin/)
    assert.match(kotlinCatalog, /sherpa-onnx-paraformer-zh-small-2024-03-09/)
    assert.match(kotlinCatalog, /kokoro-multi-lang-v1_1/)
    assert.equal(kotlinPaths.includes('kokoro-int8-multi-lang-v1_1'), false)
    assert.equal(kotlinPaths.includes('model_quant.onnx'), false)
  })
})
