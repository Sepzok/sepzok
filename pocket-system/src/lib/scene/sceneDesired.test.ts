import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { PocketApp } from '../../types.ts'
import type { PocketScene } from './types.ts'
import { evaluateSceneWire } from './sceneDesired.ts'
import type { HostRuntimeInput } from '../capability/context.ts'

function input(): HostRuntimeInput {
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
  }
}

describe('sceneDesired', () => {
  it('blocks wire when destination app missing', () => {
    const scene: PocketScene = {
      id: 's1',
      name: 'test',
      description: '',
      depends: [],
      slots: [],
      wires: [
        {
          from: { packageKey: 'pkg.a', portId: 'out' },
          to: { packageKey: 'pkg.b', portId: 'in' },
        },
      ],
      createdAt: 0,
      updatedAt: 0,
    }
    const apps: PocketApp[] = [
      {
        id: 'a1',
        name: 'A',
        description: '',
        files: {},
        entry: 'index.html',
        messages: [],
        createdAt: 0,
        updatedAt: 0,
        packageKey: 'pkg.a',
        packageVersion: '1.0.0',
        ports: [
          { id: 'out', direction: 'output', payloadType: 'text' },
        ],
      },
    ]
    const status = evaluateSceneWire(scene.wires[0]!, scene, apps, input())
    assert.equal(status.ready, false)
    assert.equal(status.reason?.kind, 'app_missing')
  })

  it('blocks wire when ports incompatible', () => {
    const scene: PocketScene = {
      id: 's2',
      name: 'test',
      description: '',
      depends: [],
      slots: [],
      wires: [
        {
          from: { packageKey: 'pkg.a', portId: 'out' },
          to: { packageKey: 'pkg.b', portId: 'in' },
        },
      ],
      createdAt: 0,
      updatedAt: 0,
    }
    const apps: PocketApp[] = [
      {
        id: 'a1',
        name: 'A',
        description: '',
        files: {},
        entry: 'index.html',
        messages: [],
        createdAt: 0,
        updatedAt: 0,
        packageKey: 'pkg.a',
        packageVersion: '1.0.0',
        ports: [{ id: 'out', direction: 'output', payloadType: 'text' }],
      },
      {
        id: 'b1',
        name: 'B',
        description: '',
        files: {},
        entry: 'index.html',
        messages: [],
        createdAt: 0,
        updatedAt: 0,
        packageKey: 'pkg.b',
        packageVersion: '1.0.0',
        ports: [{ id: 'in', direction: 'input', payloadType: 'url' }],
      },
    ]
    const status = evaluateSceneWire(scene.wires[0]!, scene, apps, input())
    assert.equal(status.ready, false)
    assert.equal(status.reason?.kind, 'ports_incompatible')
  })
})
