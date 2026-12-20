import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { resetHostPluginRuntimeForTests } from './context.ts'
import { computeLightAppBlockingReason } from './lightAppBlocking.ts'
import { computeDesiredHostPlugins, reconcileHostPlugins } from './reconcile.ts'
import type { HostRuntimeInput } from './context.ts'
import { resetSlotBackendsForTests } from './slots.ts'
import {
  registerOfficialHostPlugins,
  resetOfficialHostPluginFlagForTests,
} from './plugins/registerOfficial.ts'

function input(partial: Partial<HostRuntimeInput> = {}): HostRuntimeInput {
  return {
    fiberState: () => undefined,
    aiTransport: 'byok',
    hasLocalLlmKey: true,
    cloudEnabled: false,
    hasCloudSession: false,
    p3dGranted: false,
    drawGranted: false,
    connections: [],
    activeHomePluginId: 'home-in-use',
    activeSkinId: 'plain',
    activeStudioChromeId: 'studio-chrome-mascot',
    speechAsrPluginId: 'speech-asr',
    speechTtsPluginId: 'speech-tts',
    installedSpeechPackIds: [],
    installedLlmModelIds: [],
    isHostPluginUserEnabled: () => true,
    ...partial,
  }
}

afterEach(() => {
  resetHostPluginRuntimeForTests()
  resetSlotBackendsForTests()
  resetOfficialHostPluginFlagForTests()
})

describe('computeLightAppBlockingReason', () => {
  it('reports missing grant when capabilities declared but not granted', () => {
    registerOfficialHostPlugins()
    reconcileHostPlugins(input())
    const app = {
      id: 'app-1',
      requestedCapabilities: [
        { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] },
      ],
    }
    const desired = computeDesiredHostPlugins(input())
    const reason = computeLightAppBlockingReason(app, input(), desired, {
      connections: [
        {
          id: 'sepzok-llm',
          type: 'http',
          provider: 'openai_compat',
          enabled: true,
          label: 'sepzok-llm',
          routes: [],
        },
      ],
      grants: [],
    })
    assert.equal(reason?.kind, 'missing_grant')
  })

  it('does not block opening on an optional row that has no grant yet', () => {
    registerOfficialHostPlugins()
    reconcileHostPlugins(input())
    const row = { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] }
    const desired = computeDesiredHostPlugins(input())
    const config = {
      connections: [
        {
          id: 'sepzok-llm',
          type: 'http' as const,
          provider: 'openai_compat',
          enabled: true,
          label: 'sepzok-llm',
          routes: [],
        },
      ],
      grants: [],
    }
    const required = computeLightAppBlockingReason(
      { id: 'app-required', requestedCapabilities: [row] },
      input(),
      desired,
      config,
    )
    assert.equal(required?.kind, 'missing_grant')
    const optional = computeLightAppBlockingReason(
      { id: 'app-optional', requestedCapabilities: [{ ...row, optional: true as const }] },
      input(),
      desired,
      config,
    )
    assert.notEqual(optional?.kind, 'missing_grant')
  })

  it('does not block when pocket-speech is requested and sepzok-speech is granted', () => {
    registerOfficialHostPlugins()
    reconcileHostPlugins(input())
    const app = {
      id: 'app-legacy',
      requestedCapabilities: [
        { connectionId: 'pocket-speech', capabilities: ['speech_recognize'] },
      ],
    }
    const desired = computeDesiredHostPlugins(input())
    const reason = computeLightAppBlockingReason(app, input(), desired, {
      connections: [
        {
          id: 'sepzok-speech',
          type: 'http',
          provider: 'ondevice_speech',
          enabled: true,
          label: 'sepzok-speech',
          routes: [],
        },
      ],
      grants: [
        {
          principal: 'app:app-legacy',
          connectionId: 'sepzok-speech',
          capabilities: ['speech_recognize'],
          enabled: true,
        },
      ],
    })
    assert.equal(reason?.kind, 'runtime_inactive')
  })

  it('does not treat missing sepzok-llm as a grant block when speech is granted', () => {
    registerOfficialHostPlugins()
    reconcileHostPlugins(input())
    const app = {
      id: 'app-speech',
      requestedCapabilities: [
        { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] },
        { connectionId: 'sepzok-speech', capabilities: ['speech_recognize'] },
      ],
    }
    const desired = computeDesiredHostPlugins(input())
    const reason = computeLightAppBlockingReason(app, input(), desired, {
      connections: [
        {
          id: 'sepzok-speech',
          type: 'http',
          provider: 'ondevice_speech',
          enabled: true,
          label: 'sepzok-speech',
          routes: [],
        },
      ],
      grants: [
        {
          principal: 'app:app-speech',
          connectionId: 'sepzok-speech',
          capabilities: ['speech_recognize'],
          enabled: true,
        },
      ],
    })
    assert.notEqual(reason?.kind, 'missing_grant')
  })

  it('does not require a gateway grant for sepzok-activity only', () => {
    registerOfficialHostPlugins()
    reconcileHostPlugins(input())
    const app = {
      id: 'app-activity',
      requestedCapabilities: [
        { connectionId: 'sepzok-activity', capabilities: ['activity_steps'] },
      ],
    }
    const desired = computeDesiredHostPlugins(input())
    const reason = computeLightAppBlockingReason(app, input(), desired, null)
    assert.notEqual(reason?.kind, 'missing_grant')
  })

  it('does not require a gateway grant for sepzok-motion only', () => {
    registerOfficialHostPlugins()
    reconcileHostPlugins(input())
    const app = {
      id: 'app-motion',
      requestedCapabilities: [
        { connectionId: 'sepzok-motion', capabilities: ['motion'] },
      ],
    }
    const desired = computeDesiredHostPlugins(input())
    const reason = computeLightAppBlockingReason(app, input(), desired, null)
    assert.notEqual(reason?.kind, 'missing_grant')
  })

  it('does not require a gateway grant for sepzok-shake only', () => {
    registerOfficialHostPlugins()
    reconcileHostPlugins(input())
    const app = {
      id: 'app-shake',
      requestedCapabilities: [
        { connectionId: 'sepzok-shake', capabilities: ['shake'] },
      ],
    }
    const desired = computeDesiredHostPlugins(input())
    const reason = computeLightAppBlockingReason(app, input(), desired, null)
    assert.notEqual(reason?.kind, 'missing_grant')
  })

  it('does not require a gateway grant for sepzok-files only', () => {
    registerOfficialHostPlugins()
    reconcileHostPlugins(input())
    const app = {
      id: 'app-files',
      requestedCapabilities: [
        { connectionId: 'sepzok-files', capabilities: ['files_save'] },
      ],
    }
    const desired = computeDesiredHostPlugins(input())
    const reason = computeLightAppBlockingReason(app, input(), desired, null)
    assert.notEqual(reason?.kind, 'missing_grant')
  })

  it('does not require a gateway grant for sepzok-store only', () => {
    registerOfficialHostPlugins()
    reconcileHostPlugins(input())
    const app = {
      id: 'app-store',
      requestedCapabilities: [
        {
          connectionId: 'sepzok-store',
          capabilities: ['store_read', 'store_write'],
        },
      ],
    }
    const desired = computeDesiredHostPlugins(input())
    const reason = computeLightAppBlockingReason(app, input(), desired, null)
    assert.notEqual(reason?.kind, 'missing_grant')
  })

  it('does not require a gateway grant for sepzok-media only', () => {
    registerOfficialHostPlugins()
    reconcileHostPlugins(input())
    const app = {
      id: 'app-media',
      requestedCapabilities: [
        { connectionId: 'sepzok-media', capabilities: ['media_pick'] },
      ],
    }
    const desired = computeDesiredHostPlugins(input())
    const reason = computeLightAppBlockingReason(app, input(), desired, null)
    assert.notEqual(reason?.kind, 'missing_grant')
  })

  it('does not require a gateway grant for sepzok-detect only', () => {
    registerOfficialHostPlugins()
    reconcileHostPlugins(input())
    const app = {
      id: 'app-detect',
      requestedCapabilities: [
        { connectionId: 'sepzok-detect', capabilities: ['detect'] },
      ],
    }
    const desired = computeDesiredHostPlugins(input())
    const reason = computeLightAppBlockingReason(app, input(), desired, null)
    assert.notEqual(reason?.kind, 'missing_grant')
  })

  it('does not require a gateway grant for sepzok-video only', () => {
    registerOfficialHostPlugins()
    reconcileHostPlugins(input())
    const app = {
      id: 'app-video',
      requestedCapabilities: [
        { connectionId: 'sepzok-video', capabilities: ['edit'] },
      ],
    }
    const desired = computeDesiredHostPlugins(input())
    const reason = computeLightAppBlockingReason(app, input(), desired, null)
    assert.notEqual(reason?.kind, 'missing_grant')
    assert.notEqual(reason?.kind, 'missing_host_plugin')
  })

  it('does not require a gateway grant for sepzok-ocr only', () => {
    registerOfficialHostPlugins()
    reconcileHostPlugins(input())
    const app = {
      id: 'app-ocr',
      requestedCapabilities: [
        { connectionId: 'sepzok-ocr', capabilities: ['recognize'] },
      ],
    }
    const desired = computeDesiredHostPlugins(input())
    const reason = computeLightAppBlockingReason(app, input(), desired, null)
    assert.notEqual(reason?.kind, 'missing_grant')
    assert.notEqual(reason?.kind, 'missing_host_plugin')
  })

  it('does not require a gateway grant for sepzok-image only', () => {
    registerOfficialHostPlugins()
    reconcileHostPlugins(input())
    const app = {
      id: 'app-image',
      requestedCapabilities: [
        { connectionId: 'sepzok-image', capabilities: ['image_generation'] },
      ],
    }
    const desired = computeDesiredHostPlugins(input())
    const reason = computeLightAppBlockingReason(app, input(), desired, null)
    assert.notEqual(reason?.kind, 'missing_grant')
    assert.notEqual(reason?.kind, 'missing_host_plugin')
  })

  it('does not require a gateway grant for sepzok-translate only', () => {
    registerOfficialHostPlugins()
    reconcileHostPlugins(input())
    const app = {
      id: 'app-translate',
      requestedCapabilities: [
        { connectionId: 'sepzok-translate', capabilities: ['translate'] },
      ],
    }
    const desired = computeDesiredHostPlugins(input())
    const reason = computeLightAppBlockingReason(app, input(), desired, null)
    assert.notEqual(reason?.kind, 'missing_grant')
    assert.notEqual(reason?.kind, 'missing_host_plugin')
  })

  it('returns null when no capabilities and runtime container ready', () => {
    const app = { id: 'app-2' }
    const desired = computeDesiredHostPlugins(input())
    const reason = computeLightAppBlockingReason(app, input(), desired, null)
    assert.notEqual(reason?.kind, 'missing_grant')
  })
})
