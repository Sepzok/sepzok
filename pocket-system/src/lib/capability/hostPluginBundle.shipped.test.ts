import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { dirname } from 'node:path'
import { describe, it } from 'node:test'

const pocketRoot = join(dirname(fileURLToPath(import.meta.url)), '../../..')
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

describe('speechTtsBackendShipped on player-intl', {
  skip: assemblyRoot ? false : 'Set SEPZOK_ASSEMBLY_ROOT to the assembly checkout.',
}, () => {
  it('ships system TTS but not cloud speech-tts', () => {
    runInPlayerIntlBundle(`
      import { speechTtsBackendShipped } from './src/lib/capability/hostPluginBundle.ts';
      import { SPEECH_TTS_CLOUD_ID, SPEECH_TTS_SYSTEM_ID } from './src/lib/speech/ondevice/ids.ts';
      import { speechOffChoiceShown } from './src/lib/capability/modules/enableVisibility.ts';
      if (speechOffChoiceShown('tts')) throw new Error('system TTS cannot persist an off choice');
      if (!speechOffChoiceShown('asr')) throw new Error('dictation can still be turned off');
      if (!speechTtsBackendShipped(SPEECH_TTS_SYSTEM_ID)) throw new Error('system not shipped');
      if (speechTtsBackendShipped(SPEECH_TTS_CLOUD_ID)) throw new Error('cloud should not ship');
    `)
    assert.ok(true)
  })
})