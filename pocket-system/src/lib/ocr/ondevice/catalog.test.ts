import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { OCR_ENGINE_PACK_ID, OCR_ENGINE_URL, assertOcrEngineCatalogSafe } from './engine.ts'
import { OCR_ONDEVICE_ZH_ID } from './ids.ts'
import { assertOcrCatalogSafe, OCR_PACKS } from './packs.ts'

const here = dirname(fileURLToPath(import.meta.url))
const inferSrc = readFileSync(join(here, 'infer.ts'), 'utf8')
const bridgeSrc = readFileSync(join(here, '../../runtime/ocrBridge.ts'), 'utf8')
const coreSrc = readFileSync(
  join(
    here,
    '../../../../plugins/ondevice-engine-ort/android/src/main/kotlin/app/sepzok/runtime/ocr/OcrOnDeviceCore.kt',
  ),
  'utf8',
)
const engineSrc = readFileSync(
  join(
    here,
    '../../../../plugins/ondevice-engine-ort/android/src/main/kotlin/app/sepzok/runtime/ocr/OcrEngineManifest.kt',
  ),
  'utf8',
)

describe('on-device ocr catalog', () => {
  it('pins RapidOCR PP-OCRv4 mobile files on ModelScope v3.4.0', () => {
    assertOcrCatalogSafe()
    const zh = OCR_PACKS.find((pack) => pack.id === OCR_ONDEVICE_ZH_ID)
    assert.ok(zh)
    assert.equal(zh!.files.length, 4)
    assert.ok(zh!.bytes < 20 * 1024 * 1024)
    for (const file of zh!.files) {
      assert.match(file.url, /modelscope\.cn\/models\/RapidAI\/RapidOCR\/resolve\/v3\.4\.0\//)
      assert.doesNotMatch(file.url, /master/)
    }
  })

  it('recognize path never sends pixels through JS', () => {
    assert.match(bridgeSrc, /sepzok-ocr/)
    assert.match(bridgeSrc, /opts\.source/)
    assert.doesNotMatch(bridgeSrc, /dataUrl|base64/)
    assert.match(inferSrc, /recognizeAsync/)
    assert.doesNotMatch(inferSrc, /dataUrl|base64/)
    assert.match(coreSrc, /recognizeAsync/)
    assert.match(coreSrc, /onNeedPick/)
    assert.match(coreSrc, /ocr_busy/)
    assert.match(coreSrc, /compareAndSet\(false, true\)/)
    assert.match(coreSrc, /body.has\("dataUrl"\)/)
    assert.match(coreSrc, /source_unsupported/)
    assert.doesNotMatch(coreSrc, /mlkit|MLKit|tesseract/i)
    assert.doesNotMatch(coreSrc, /pocket-api|sepzap-api/)
  })

  it('det pipeline is DB then cls then CTC, long edge 960', () => {
    assert.match(coreSrc, /runDet/)
    assert.match(coreSrc, /OcrDbPostprocess/)
    assert.match(coreSrc, /shouldRotate/)
    assert.match(coreSrc, /runRec/)
    assert.match(coreSrc, /OcrCtcDecode/)
    assert.match(coreSrc, /MAX_LONG_EDGE/)
    assert.match(
      readFileSync(
        join(
          here,
          '../../../../plugins/ondevice-engine-ort/android/src/main/kotlin/app/sepzok/runtime/ocr/OcrPackManifest.kt',
        ),
        'utf8',
      ),
      /MAX_LONG_EDGE = 960/,
    )
  })

  it('engine pack is Maven onnxruntime AAR not APK-bundled', () => {
    assertOcrEngineCatalogSafe()
    assert.equal(OCR_ENGINE_PACK_ID, 'ocr-engine-ondevice')
    assert.match(OCR_ENGINE_URL, /repo1\.maven\.org\/maven2\/com\/microsoft\/onnxruntime/)
    assert.match(engineSrc, /onnxruntime-android-1.20.0.aar/)
    assert.match(engineSrc, /repo1.maven.org/)
    assert.doesNotMatch(engineSrc, /7e0d0d0d0d0d0d0d/)
    assert.match(engineSrc, /extractKeepPrefixes/)
    assert.match(engineSrc, /OcrOrtSonameIsolator/)
  })

  it('native loader isolates OCR ORT soname before System.load', () => {
    const loaderSrc = readFileSync(
      join(
        here,
        '../../../../plugins/ondevice-engine-ort/android/src/main/kotlin/app/sepzok/runtime/ocr/OcrEngineLoader.kt',
      ),
      'utf8',
    )
    const isolatorSrc = readFileSync(
      join(
        here,
        '../../../../plugins/ondevice-engine-ort/android/src/main/kotlin/app/sepzok/runtime/ocr/OcrOrtSonameIsolator.kt',
      ),
      'utf8',
    )
    assert.match(isolatorSrc, /libonnxrt_ocr1\.so/)
    assert.match(isolatorSrc, /replaceNulTerminatedName/)
    assert.match(isolatorSrc, /OcrOrtJavaInit/)
    assert.doesNotMatch(isolatorSrc, /ISOLATED_ORT/)
    assert.doesNotMatch(isolatorSrc, /speech already|if \(speech/)
    assert.match(loaderSrc, /OcrOrtSonameIsolator\.isolate/)
    assert.match(loaderSrc, /OcrOrtJavaInit\.prepareAfterNativeLoad/)
    assert.match(loaderSrc, /LIB_NAMES/)
    const isolateAt = loaderSrc.indexOf('OcrOrtSonameIsolator.isolate')
    const loadAt = loaderSrc.indexOf('loadNativeLibs')
    const prepareAt = loaderSrc.indexOf('OcrOrtJavaInit.prepareAfterNativeLoad')
    assert.ok(isolateAt >= 0 && loadAt > isolateAt && prepareAt > loadAt)
    const javaInitSrc = readFileSync(
      join(
        here,
        '../../../../plugins/ondevice-engine-ort/android/src/main/kotlin/app/sepzok/runtime/ocr/OcrOrtJavaInit.kt',
      ),
      'utf8',
    )
    assert.match(javaInitSrc, /finishInitAfterSystemLoad/)
    assert.match(javaInitSrc, /initialiseAPIBase/)
    assert.doesNotMatch(javaInitSrc, /speech-engine|libonnxruntime\.so/)
    assert.match(coreSrc, /ocr_ort_init_failed/)
    assert.doesNotMatch(
      coreSrc.slice(coreSrc.indexOf('private fun ensurePackLoaded')),
      /e\.message \?:/,
    )
  })
})
