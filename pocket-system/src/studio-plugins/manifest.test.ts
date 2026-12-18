import { readStudioViewSource } from '../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  agentCompanionApi,
  companionPageApi,
  quickCommandsApi,
} from '../lib/studio/agentCompanion.ts'
import { registerAgentCompanionPlugins } from '../../plugins/agent-companion/web/registerAgentCompanion.ts'
import { resetAgentCompanionStateForTests } from '../../plugins/agent-companion/web/state.ts'
import {
  applyHostPlugin,
  resetHostPluginRuntimeForTests,
} from '../lib/capability/context.ts'
import {
  activateStudioPlugins,
  addStudioPlugin,
  resetStudioPluginsForTests,
  type StudioPluginHost,
} from '../lib/studio/studioPluginHost.ts'
import type { ApiSettings, PocketApp } from '../types'

const here = dirname(fileURLToPath(import.meta.url))
const FIXTURE = 'fixture-seat-page'

describe('studio plugin manifest', () => {
  afterEach(() => {
    resetStudioPluginsForTests()
    resetAgentCompanionStateForTests()
    resetHostPluginRuntimeForTests()
  })

  it('opens a fixture page from presentation after register on the port', () => {
    resetHostPluginRuntimeForTests()
    resetAgentCompanionStateForTests()
    registerAgentCompanionPlugins()
    applyHostPlugin('companion-page')
    applyHostPlugin('quick-commands')
    applyHostPlugin('agent-companion')
    addStudioPlugin({
      id: 'fixture-seat',
      activate() {
        companionPageApi.register({
          id: FIXTURE,
          title: '夹具页',
          presentation: 'fullscreen',
        })
        quickCommandsApi.register({
          id: 'fixture-seat-open',
          label: '打开',
          testId: 'fixture-open',
          opensStage: FIXTURE,
        })
        agentCompanionApi.registerStage({
          id: FIXTURE,
          pageId: FIXTURE,
          commandIds: ['fixture-seat-open'],
          ownerId: 'fixture-seat',
        })
      },
    })
    const host = {
      getApp: () => ({ id: 'fixture-app', name: '夹具' }) as PocketApp,
      subscribe: () => () => {},
      appendTranscript: () => {},
      runAgent: async () => ({ ok: true }),
      persist: async (next: PocketApp) => next,
      send: async () => {},
      openRun: () => {},
      setBusy: () => {},
      canRun: () => true,
      getSettings: () => ({}) as ApiSettings,
    } satisfies StudioPluginHost
    activateStudioPlugins(host)
    companionPageApi.open(FIXTURE)
    assert.equal(companionPageApi.getOpen()?.presentation, 'fullscreen')
    const chrome = readFileSync(
      join(here, '../components/AgentCompanionChrome.tsx'),
      'utf8',
    )
    const view = readStudioViewSource()
    assert.match(chrome, /presentation === 'fullscreen'/)
    assert.doesNotMatch(chrome, new RegExp(FIXTURE))
    assert.doesNotMatch(view, new RegExp(FIXTURE))
    assert.doesNotMatch(view, /from ['"][^'"]*light-app/)
    assert.doesNotMatch(view, /from ['"][^'"]*voxel-preview/)
  })
})
