import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import type { PocketApp } from '../../types.ts'
import {
  classifyPlayerCapabilities,
  classifyPlayerCapabilityRequest,
  needsOfficialCloudPlayer,
  packPlayerTemplateKind,
  playerAutoGrantRequests,
  playerFitBlockedRequests,
  playerFitHasBlockedDisclosure,
  playerFitWorksRequests,
} from './capabilityFit.ts'

const here = dirname(fileURLToPath(import.meta.url))

function app(
  partial: Partial<PocketApp> & Pick<PocketApp, 'id' | 'name'>,
): PocketApp {
  return {
    description: '',
    files: {},
    entry: 'index.html',
    messages: [],
    createdAt: 1,
    updatedAt: 1,
    ...partial,
  }
}

describe('classifyPlayerCapabilities', () => {
  it('marks a steps app unavailable: activity.steps is off on the player template', () => {
    const report = classifyPlayerCapabilities(
      app({
        id: 'steps',
        name: '步数',
        requestedCapabilities: [
          { connectionId: 'sepzok-activity', capabilities: ['activity_steps'] },
        ],
        files: {
          'app.js': 'sepzok.activity.steps().then(function (n) { show(n) })',
        },
      }),
    )
    assert.equal(report.local.length, 0)
    assert.equal(report.needsSetup.length, 0)
    assert.equal(report.unavailable.length, 1)
    assert.equal(report.unavailable[0]?.connectionId, 'sepzok-activity')
    assert.equal(
      playerFitHasBlockedDisclosure(
        app({
          id: 'steps',
          name: '步数',
          requestedCapabilities: [
            { connectionId: 'sepzok-activity', capabilities: ['activity_steps'] },
          ],
        }),
      ),
      true,
    )
    assert.equal(
      needsOfficialCloudPlayer(
        app({
          id: 'steps',
          name: '步数',
          requestedCapabilities: [
            { connectionId: 'sepzok-activity', capabilities: ['activity_steps'] },
          ],
        }),
      ),
      false,
    )
  })

  it('marks official chat or search unavailable', () => {
    assert.equal(
      classifyPlayerCapabilityRequest({
        connectionId: 'sepzok-llm',
        capabilities: ['chat_completions'],
      }),
      'unavailable',
    )
    assert.equal(
      classifyPlayerCapabilityRequest({
        connectionId: 'sepzok-web',
        capabilities: ['web_search'],
      }),
      'unavailable',
    )
    const report = classifyPlayerCapabilities(
      app({
        id: 'chat',
        name: '对话',
        requestedCapabilities: [
          { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] },
          { connectionId: 'sepzok-web', capabilities: ['web_search'] },
        ],
      }),
    )
    assert.equal(report.local.length, 0)
    assert.equal(report.unavailable.length, 2)
    assert.equal(
      playerFitHasBlockedDisclosure(
        app({
          id: 'chat',
          name: '对话',
          requestedCapabilities: [
            { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] },
          ],
        }),
      ),
      true,
    )
    assert.equal(
      needsOfficialCloudPlayer(
        app({
          id: 'chat',
          name: '对话',
          requestedCapabilities: [
            { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] },
          ],
        }),
      ),
      true,
    )
  })

  it('counts a declared official chat row, and never infers one from source', () => {
    const llm = { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] }
    const files = { 'app.js': 'sepzok.ai.chat({ messages: [] }).then(show)' }
    const undeclared = app({ id: 'undeclared', name: '对话', files })
    assert.equal(
      classifyPlayerCapabilities(undeclared).unavailable.some(
        (req) => req.connectionId === 'sepzok-llm',
      ),
      false,
    )
    const declared = app({
      id: 'declared',
      name: '对话',
      files,
      requestedCapabilities: [llm],
    })
    assert.equal(
      classifyPlayerCapabilities(declared).unavailable.some(
        (req) => req.connectionId === 'sepzok-llm',
      ),
      true,
    )
    assert.equal(playerFitHasBlockedDisclosure(declared), true)
    assert.equal(needsOfficialCloudPlayer(declared), true)
  })

  it('keeps official chat on the local template when login is absent', () => {
    const chat = app({
      id: 'chat',
      name: '对话',
      requestedCapabilities: [
        { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] },
      ],
    })
    assert.equal(packPlayerTemplateKind(chat, false), 'local')
    assert.equal(packPlayerTemplateKind(chat, true), 'local')
    const report = classifyPlayerCapabilities(chat)
    assert.equal(playerFitWorksRequests(report, false).length, 0)
    assert.equal(playerFitWorksRequests(report, true).length, 0)
    assert.equal(playerFitBlockedRequests(report, true).length, 1)
    assert.equal(playerFitHasBlockedDisclosure(chat, false), true)
    assert.equal(playerFitHasBlockedDisclosure(chat, true), true)
  })

  it('keeps on-device speech in needs-setup', () => {
    assert.equal(
      classifyPlayerCapabilityRequest({
        connectionId: 'sepzok-speech',
        capabilities: ['speech_recognize'],
      }),
      'needs-setup',
    )
    assert.equal(
      classifyPlayerCapabilityRequest({
        connectionId: 'sepzok-reply',
        capabilities: ['chat_completions'],
      }),
      'needs-setup',
    )
  })

  it('keeps video blocked after cloud templates exist', () => {
    const clip = app({
      id: 'clip',
      name: '剪辑',
      requestedCapabilities: [
        { connectionId: 'sepzok-video', capabilities: ['video_edit'] },
      ],
    })
    const report = classifyPlayerCapabilities(clip)
    assert.equal(playerFitWorksRequests(report).length, 0)
    assert.equal(playerFitBlockedRequests(report).length, 1)
    assert.equal(playerFitHasBlockedDisclosure(clip), true)
  })

  it('never auto-grants official cloud connections', () => {
    const granted = playerAutoGrantRequests([
      { connectionId: 'sepzok-activity', capabilities: ['activity_steps'] },
      { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] },
      { connectionId: 'sepzok-web', capabilities: ['web_search'] },
      { connectionId: 'sepzap-share', capabilities: ['share_send'] },
    ])
    assert.deepEqual(
      granted.map((req) => req.connectionId).sort(),
      ['sepzap-share'],
    )
  })
})

describe('player pack and grant surfaces', () => {
  it('pack confirm shows both works and blocked copy', () => {
    const src = readFileSync(
      join(here, '../../components/PackLightAppApkModal.tsx'),
      'utf8',
    )
    assert.match(src, /classifyPlayerCapabilities/)
    assert.match(src, /playerFitWorksRequests\(fitReport, cloudLogin\)/)
    assert.match(src, /officialNetworkAllowed/)
    const pack = readFileSync(join(here, 'packApk.ts'), 'utf8')
    assert.match(pack, /packPlayerTemplateKind\(app, officialNetworkAllowed\(\)\)/)
    const native = readFileSync(
      join(
        here,
        '../../../plugins/pack-apk/android/src/main/kotlin/app/sepzok/plugin/pack/AppPackerCore.kt',
      ),
      'utf8',
    )
    assert.match(native, /resolvePackTemplateKind/)
    assert.doesNotMatch(native, /Kind\.parse\(body\.optString\("templateKind"\)\)/)
    assert.match(src, /library\.apps\.packApk\.fit\.works/)
    assert.match(src, /library\.apps\.packApk\.fit\.blocked/)
    assert.match(src, /library\.apps\.packApk\.fit\.needsSetup/)
    assert.match(src, /playerFitHasBlockedDisclosure|fit\.blocked/)
  })

  it('grant prompt hides settings and skips official cloud on player', () => {
    const grant = readFileSync(
      join(here, '../../components/CapabilityGrantPrompt.tsx'),
      'utf8',
    )
    const run = readFileSync(join(here, '../../views/RunView.tsx'), 'utf8')
    const requested = readFileSync(
      join(here, '../gateway/grantAppRequested.ts'),
      'utf8',
    )
    assert.match(grant, /isPlayerBuild/)
    assert.match(grant, /hideSettings|showSettings/)
    assert.match(run, /playerAutoGrantRequests|playerGrantableRequests/)
    assert.match(requested, /playerAutoGrantRequests/)
    assert.doesNotMatch(requested, /sepzok-llm[\s\S]{0,80}enabled: true/)
  })
})
