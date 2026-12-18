import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const pocketRoot = join(dirname(fileURLToPath(import.meta.url)), '../../../..')
const assemblyRoot = (process.env.SEPZOK_ASSEMBLY_ROOT || '').trim()

function runInPlayerIntlBundle(script: string): void {
  const playerIntlIndex = join(
    assemblyRoot,
    'generated/host-bundles/hostPlugins.bundle-player-intl.generated.ts',
  )
  const result = spawnSync(
    process.execPath,
    [
      '--import',
      './scripts/register-ts-resolve.mjs',
      '--experimental-strip-types',
      '--input-type=module',
      '-e',
      script,
    ],
    {
      cwd: pocketRoot,
      env: { ...process.env, SEPZOK_HOST_INDEX: playerIntlIndex },
      encoding: 'utf8',
    },
  )
  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || 'subprocess failed')
  }
}

describe('normalizeSpeechOnDevicePrefs on player-intl', {
  skip: assemblyRoot ? false : 'Set SEPZOK_ASSEMBLY_ROOT to the assembly checkout.',
}, () => {
  it('moves saved cloud id to system when cloud TTS is not bundled', () => {
    runInPlayerIntlBundle(`
      import { normalizeSpeechOnDevicePrefs } from './plugins/ondevice-engine-sherpa/web/ondevice/prefs.ts';
      import { SPEECH_TTS_CLOUD_ID, SPEECH_TTS_SYSTEM_ID } from './src/lib/speech/ondevice/ids.ts';
      const prefs = normalizeSpeechOnDevicePrefs({ speechTtsPluginId: SPEECH_TTS_CLOUD_ID });
      if (prefs.speechTtsPluginId !== SPEECH_TTS_SYSTEM_ID) {
        throw new Error('expected ' + SPEECH_TTS_SYSTEM_ID + ' got ' + prefs.speechTtsPluginId);
      }
    `)
    assert.ok(true)
  })

  it('keeps an explicit on-device engine selection', () => {
    runInPlayerIntlBundle(`
      import { normalizeSpeechOnDevicePrefs } from './plugins/ondevice-engine-sherpa/web/ondevice/prefs.ts';
      import { SPEECH_TTS_ONDEVICE_XIAOYA_ID } from './src/lib/speech/ondevice/ids.ts';
      const prefs = normalizeSpeechOnDevicePrefs({ speechTtsPluginId: SPEECH_TTS_ONDEVICE_XIAOYA_ID });
      if (prefs.speechTtsPluginId !== SPEECH_TTS_ONDEVICE_XIAOYA_ID) {
        throw new Error('on-device selection changed');
      }
    `)
    assert.ok(true)
  })
})