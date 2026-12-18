import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  SPEECH_ENGINE_MANIFEST_KT,
  SPEECH_ENGINE_MANIFEST_TS,
  loadSpeechEngineManifest,
  ondeviceEngineDeclarationErrors,
  parseSpeechEngineManifest,
  writeOnDeviceEngines,
} from '../../../packages/plugin-tools/generate-ondevice-engines.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '../../..')
const real = JSON.parse(
  readFileSync(join(here, '../engine.json'), 'utf8'),
)

function speechPlugin(engines) {
  return {
    id: 'ondevice-engine-sherpa',
    ondeviceEngines: engines,
  }
}

describe('speech engine manifest', () => {
  it('reads version, size, and sha from engine.json', () => {
    const manifest = loadSpeechEngineManifest(repo)
    assert.equal(manifest.version, '1.13.5')
    assert.equal(manifest.bytes, 10_788_519)
    assert.equal(manifest.sha256, real.sha256)
    assert.equal(manifest.wasm.version, '1.13.7')
    assert.deepEqual(ondeviceEngineDeclarationErrors(repo), [])
  })

  it('rejects a manifest that drops the sha, size, or libs', () => {
    assert.throws(() => parseSpeechEngineManifest({}), /needs packId/)
    const short = structuredClone(real)
    short.sha256 = 'abc'
    assert.throws(() => parseSpeechEngineManifest(short), /sha256 is not 64 hex chars/)
    const emptyBytes = structuredClone(real)
    emptyBytes.bytes = 0
    assert.throws(() => parseSpeechEngineManifest(emptyBytes), /bytes must be a positive integer/)
    const noLibs = structuredClone(real)
    noLibs.libs = []
    assert.throws(() => parseSpeechEngineManifest(noLibs), /needs libs/)
    const noMark = structuredClone(real)
    delete noMark.nativeErrorMark
    assert.throws(() => parseSpeechEngineManifest(noMark), /needs nativeErrorMark/)
  })

  it('rejects a plugin.json that copies the archive beside engine.json', () => {
    const root = mkdtempSync(join(tmpdir(), 'speech-engine-'))
    const pluginDir = join(root, 'plugins/ondevice-engine-sherpa')
    mkdirSync(pluginDir, { recursive: true })
    const row = speechPlugin([
      {
        slotBackendId: 'ondevice-engine-sherpa',
        backendId: 'sherpa',
        modality: 'speech',
        format: 'onnx',
        nativeChannel: 'speechInferRpc',
        archive: real.archive,
      },
    ])
    writeFileSync(join(pluginDir, 'plugin.json'), JSON.stringify(row))
    writeFileSync(join(pluginDir, 'engine.json'), JSON.stringify(real))
    const errors = ondeviceEngineDeclarationErrors(root)
    rmSync(root, { recursive: true, force: true })
    assert.equal(errors.length, 1)
    assert.match(errors[0], /lists archive in plugin.json/)
  })

  it('fails when a generated manifest is hand-edited', () => {
    const root = mkdtempSync(join(tmpdir(), 'speech-engine-'))
    const pluginDir = join(root, 'plugins/ondevice-engine-sherpa')
    mkdirSync(join(root, dirname(SPEECH_ENGINE_MANIFEST_TS)), { recursive: true })
    const absent = 'web/engineManifest.generated.absent.ts'
    writeFileSync(join(pluginDir, absent), readFileSync(join(here, '..', absent)))
    mkdirSync(join(root, 'src/lib/capability'), { recursive: true })
    mkdirSync(join(root, 'src/lib/speech'), { recursive: true })
    mkdirSync(join(root, dirname(SPEECH_ENGINE_MANIFEST_KT)), { recursive: true })
    writeFileSync(
      join(pluginDir, 'plugin.json'),
      JSON.stringify(
        speechPlugin([
          {
            slotBackendId: 'ondevice-engine-sherpa',
            backendId: 'sherpa',
            modality: 'speech',
            format: 'onnx',
            nativeChannel: 'speechInferRpc',
          },
        ]),
      ),
    )
    writeFileSync(join(pluginDir, 'engine.json'), JSON.stringify(real))
    writeOnDeviceEngines(root)
    assert.deepEqual(ondeviceEngineDeclarationErrors(root), [])
    const tsPath = join(root, SPEECH_ENGINE_MANIFEST_TS)
    writeFileSync(tsPath, readFileSync(tsPath, 'utf8').replace('1.13.5', '9.9.9'))
    const tsErrors = ondeviceEngineDeclarationErrors(root)
    writeOnDeviceEngines(root)
    const ktPath = join(root, SPEECH_ENGINE_MANIFEST_KT)
    writeFileSync(ktPath, readFileSync(ktPath, 'utf8').replace('10_788_519L', '1L'))
    const ktErrors = ondeviceEngineDeclarationErrors(root)
    rmSync(root, { recursive: true, force: true })
    assert.ok(tsErrors.some((line) => line.includes('engineManifest.generated.ts drifted')))
    assert.ok(ktErrors.some((line) => line.includes('SpeechEngineManifestGenerated.kt drifted')))
  })
})
