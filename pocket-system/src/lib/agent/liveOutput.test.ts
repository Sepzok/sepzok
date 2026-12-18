import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import {
  LIVE_OUTPUT_STORAGE_KEY,
  loadLiveOutput,
  officialRequestUsesStream,
  parseLiveOutput,
} from './liveOutput.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('liveOutput', () => {
  it('parses stored flags; missing is unset', () => {
    assert.equal(parseLiveOutput('1'), true)
    assert.equal(parseLiveOutput('true'), true)
    assert.equal(parseLiveOutput('0'), false)
    assert.equal(parseLiveOutput('false'), false)
    assert.equal(parseLiveOutput(null), null)
    assert.equal(parseLiveOutput(''), null)
    assert.equal(LIVE_OUTPUT_STORAGE_KEY, 'sepzok.studio.liveOutput')
  })

  it('defaults on when nothing is stored', () => {
    assert.equal(loadLiveOutput(), true)
  })

  it('sets official stream only for pocket_proxy + live on', () => {
    assert.equal(
      officialRequestUsesStream({
        transport: 'pocket_proxy',
        liveOutput: true,
      }),
      true,
    )
    assert.equal(
      officialRequestUsesStream({
        transport: 'pocket_proxy',
        liveOutput: false,
      }),
      false,
    )
    assert.equal(
      officialRequestUsesStream({ transport: 'byok', liveOutput: true }),
      false,
    )
    assert.equal(
      officialRequestUsesStream({ transport: 'ondevice', liveOutput: true }),
      false,
    )
  })

  it('wires official chatCompletions and native start to the pref', () => {
    const openai = readFileSync(join(here, '../chatClient.ts'), 'utf8')
    assert.match(openai, /officialRequestUsesStream/)
    assert.match(openai, /options\.liveOutput \?\? loadLiveOutput\(\)/)
    assert.match(openai, /baseBody\.stream = true/)
    assert.doesNotMatch(
      openai,
      /if \(aiTransport\(settings\) === 'pocket_proxy'\) \{\s*\/\/ Official Agent: stream/,
    )

    const native = readFileSync(join(here, '../studioAgentNative.ts'), 'utf8')
    assert.match(native, /liveOutput:\s*loadLiveOutput\(\)/)

    const core = readFileSync(
      join(
        here,
        '../../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioAgentCore.kt',
      ),
      'utf8',
    )
    assert.match(core, /optBoolean\("liveOutput", true\)/)
    assert.match(core, /liveOutput = state.liveOutput/)

    const llm = readFileSync(
      join(
        here,
        '../../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioAgentLlm.kt',
      ),
      'utf8',
    )
    assert.match(llm, /private val liveOutput: Boolean/)
    assert.match(llm, /applyStreamFlag\(body, official, liveOutput\)/)
    assert.match(llm, /fun officialRequestUsesStream\(official: Boolean, liveOutput: Boolean\)/)
    assert.doesNotMatch(llm, /if \(liveOutput\) \{\s*body\.put\("stream", true\)/)
    assert.match(llm, /officialBufferedHttp/)
    assert.match(llm, /BUFFERED_READ_MS/)

    const cloud = readFileSync(
      join(
        here,
        '../../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioOfficialCloud.kt',
      ),
      'utf8',
    )
    assert.match(cloud, /BUFFERED_READ_MS = 260_000L/)

    const gateway = readFileSync(join(here, '../gateway/agent.ts'), 'utf8')
    assert.doesNotMatch(gateway, /loadLiveOutput/)
  })
})
