import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { OFFICIAL_DETECT_PACKS_BASE } from '../../cloud/officialEndpoints.ts'
import { DETECT_ONDEVICE_FACE_ID, DETECT_ONDEVICE_OBJECT_ID } from './ids.ts'
import {
  assertDetectCatalogSafe,
  DETECT_PACKS,
  downloadUrlsForDetectPack,
  resolveDetectPackSourceUrls,
} from './packs.ts'

const here = dirname(fileURLToPath(import.meta.url))
const inferSrc = readFileSync(join(here, 'infer.ts'), 'utf8')
const bridgeSrc = readFileSync(join(here, '../../runtime/detectBridge.ts'), 'utf8')
const hostSrc = readFileSync(join(here, '../../runtime/detectHost.ts'), 'utf8')
const coreSrc = readFileSync(
  join(
    here,
    '../../../../plugins/ondevice-engine-ort/android/src/main/kotlin/app/sepzok/runtime/detect/DetectOnDeviceCore.kt',
  ),
  'utf8',
)
const packSrc = readFileSync(
  join(
    here,
    '../../../../plugins/ondevice-engine-ort/android/src/main/kotlin/app/sepzok/runtime/detect/DetectPackManifest.kt',
  ),
  'utf8',
)

describe('on-device detect catalog', () => {
  it('pins YuNet and NanoDet on official host first, opencv_zoo 4.10.0 fallback', () => {
    assertDetectCatalogSafe()
    const face = DETECT_PACKS.find((pack) => pack.id === DETECT_ONDEVICE_FACE_ID)
    const object = DETECT_PACKS.find((pack) => pack.id === DETECT_ONDEVICE_OBJECT_ID)
    assert.ok(face)
    assert.ok(object)
    assert.equal(face!.files[0]!.url, '')
    assert.equal(object!.files[0]!.url, '')
    assert.match(face!.files[0]!.original, /opencv_zoo\/raw\/4\.10\.0\/models\/face_detection_yunet/)
    assert.match(
      object!.files[0]!.original,
      /opencv_zoo\/raw\/4\.10\.0\/models\/object_detection_nanodet/,
    )
    const faceUrls = downloadUrlsForDetectPack(face!)
    assert.deepEqual(faceUrls, [face!.files[0]!.original])
    assert.match(faceUrls[0]!, /opencv_zoo/)
    const sources = resolveDetectPackSourceUrls(face!)
    assert.equal(sources.pocket, '')
    assert.match(sources.original, /opencv_zoo/)
    for (const pack of DETECT_PACKS) {
      for (const file of pack.files) {
        assert.doesNotMatch(`${file.url} ${file.original}`, /master|ultralytics|yolov8|mlkit/i)
        assert.equal(file.sha256.length, 64)
      }
    }
  })

  it('light-app detect path never sends pixels or detectFrame', () => {
    assert.match(bridgeSrc, /sepzok-detect/)
    assert.match(bridgeSrc, /opts\.source/)
    assert.doesNotMatch(bridgeSrc, /dataUrl|detectFrame/)
    assert.match(inferSrc, /detectAsync/)
    assert.match(inferSrc, /detectFrame/)
    assert.match(inferSrc, /DETECT_MAX_EDGE/)
    assert.match(hostSrc, /need_live_preview/)
    assert.match(hostSrc, /DETECT_MAX_EDGE/)
    assert.doesNotMatch(hostSrc, /toDataURL|image\/jpeg/)
    assert.match(coreSrc, /detectAsync/)
    assert.match(coreSrc, /detectFrame/)
    assert.match(coreSrc, /onNeedPick/)
    assert.match(coreSrc, /source_unsupported/)
    assert.doesNotMatch(coreSrc, /mlkit|MLKit|yolov8|ultralytics|personId|embedding/i)
    assert.doesNotMatch(coreSrc, /pocket-api|sepzap-api/)
    assert.match(packSrc, /MAX_LONG_EDGE = 320/)
    assert.match(packSrc, /DetectPackManifestGenerated\.ZOO_TAG/)
    assert.match(
      readFileSync(join(here, '../../../../plugins/ondevice-engine-ort/detect-packs.json'), 'utf8'),
      /"zooTag": "4\.10\.0"/,
    )
    assert.match(packSrc, /detect-packs/)
    assert.match(packSrc, /pocketHostedUrl/)
  })
})
