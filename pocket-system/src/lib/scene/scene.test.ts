import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  consumePendingDelivery,
  setPendingDelivery,
} from './delivery.ts'
import { portsCompatible, validatePortPayload } from './payloads.ts'
import { satisfiesVersionRange } from './semver.ts'
import { validateSceneWires } from './sceneDb.ts'
import {
  formatComposableDomains,
  formatSceneTemplates,
  parseSceneJson,
} from './sceneAgent.ts'
import { getBuiltinScenes } from './builtinScenes.ts'
import {
  buildHomeSceneFromPreset,
  homeSceneKeyFromPreset,
  sceneIdForHomeApp,
} from './homeScenes.ts'
import {
  ATOMIC_HOME_SCENE_SEEDS,
  hasAtomicHomeScene,
  isFreeHomePreset,
} from '../layout.ts'
import { HOME_PRESETS } from '../presets/homes/catalog.ts'
import { POCKET_MIME, type PortDecl, type PocketScene } from './types.ts'

describe('scene semver', () => {
  it('accepts caret ranges', () => {
    assert.equal(satisfiesVersionRange('1.0.0', '^1.0.0'), true)
    assert.equal(satisfiesVersionRange('1.2.3', '^1.0.0'), true)
    assert.equal(satisfiesVersionRange('2.0.0', '^1.0.0'), false)
  })
})

describe('port payloads', () => {
  const out: PortDecl = {
    id: 'material.ready',
    direction: 'output',
    payloadType: 'data',
    mimeType: POCKET_MIME.material,
  }
  const inn: PortDecl = {
    id: 'fromMaterial',
    direction: 'input',
    payloadType: 'data',
    mimeType: POCKET_MIME.material,
  }

  it('matches compatible data ports', () => {
    assert.equal(portsCompatible(out, inn), true)
  })

  it('rejects mime mismatch', () => {
    assert.equal(
      portsCompatible(out, { ...inn, mimeType: POCKET_MIME.task }),
      false,
    )
  })

  it('validates material payload', () => {
    validatePortPayload(out, {
      type: 'data',
      mimeType: POCKET_MIME.material,
      json: { title: 'x' },
    })
    assert.throws(() =>
      validatePortPayload(out, {
        type: 'data',
        mimeType: POCKET_MIME.task,
        json: { title: 'x' },
      }),
    )
  })
})

describe('scene wires', () => {
  it('rejects fan-out from same output', () => {
    const scene = {
      id: 's',
      name: 't',
      description: '',
      depends: [],
      slots: [],
      wires: [
        {
          from: { packageKey: 'pocket.intake', portId: 'material.ready' },
          to: { packageKey: 'pocket.requirements', portId: 'fromMaterial' },
        },
        {
          from: { packageKey: 'pocket.intake', portId: 'material.ready' },
          to: { packageKey: 'pocket.tasks', portId: 'fromRequirement' },
        },
      ],
      createdAt: 0,
      updatedAt: 0,
    } as PocketScene
    assert.throws(() => validateSceneWires(scene))
  })

  it('parses delivery-desk shaped json', () => {
    const scene = parseSceneJson(
      JSON.stringify({
        format: 'sepzap-scene',
        version: 1,
        scene: {
          name: '交付工作台',
          depends: [{ packageKey: 'pocket.intake', versionRange: '^1.0.0' }],
          slots: [
            { id: 'a', title: '输入资料', packageKey: 'pocket.intake' },
          ],
          wires: [],
        },
      }),
    )
    assert.equal(scene.name, '交付工作台')
    assert.equal(scene.kind, 'compose')
  })
})

describe('home scenes', () => {
  it('maps preset to stable sceneKey', () => {
    assert.equal(
      homeSceneKeyFromPreset('home-v1'),
      'pocket.scene.home.home-v1',
    )
  })

  it('builds atomic home scenes without wires/depends', () => {
    assert.equal(ATOMIC_HOME_SCENE_SEEDS.length, 3)
    for (const seed of ATOMIC_HOME_SCENE_SEEDS) {
      assert.equal(hasAtomicHomeScene(seed.homePresetId), true)
      assert.equal(isFreeHomePreset(seed.homePresetId), false)
      const meta = HOME_PRESETS.find((m) => m.presetId === seed.homePresetId)!
      const scene = buildHomeSceneFromPreset(
        meta.presetId,
        meta.appId,
        meta.name,
        meta.description,
        undefined,
        seed.skinId,
      )
      assert.equal(scene.kind, 'home')
      assert.equal(scene.homePresetId, meta.presetId)
      assert.equal(scene.homeAppId, meta.appId)
      assert.equal(scene.skinId, seed.skinId)
      assert.deepEqual(scene.depends, [])
      assert.deepEqual(scene.slots, [])
      assert.deepEqual(scene.wires, [])
      validateSceneWires(scene)
    }
    const v2 = buildHomeSceneFromPreset(
      'home-v2',
      'sepzok-home-v2',
      '仪表盘宫格',
      '',
      undefined,
      'cobalt',
    )
    assert.equal(v2.skinId, 'cobalt')
  })

  it('treats layout-only presets as free-mix (no auto scene)', () => {
    for (const id of ['home-v1', 'home-v3', 'home-v5'] as const) {
      assert.equal(isFreeHomePreset(id), true)
      assert.equal(hasAtomicHomeScene(id), false)
    }
  })

  it('resolves scene id by homeAppId', () => {
    const scenes = HOME_PRESETS.map((m) =>
      buildHomeSceneFromPreset(m.presetId, m.appId, m.name, m.description),
    )
    const v1 = scenes.find((s) => s.homeAppId === 'sepzok-home-v1')!
    assert.equal(sceneIdForHomeApp('sepzok-home-v1', scenes), v1.id)
    assert.equal(sceneIdForHomeApp('pocket-home-v1', scenes), v1.id)
    assert.equal(sceneIdForHomeApp('missing', scenes), null)
  })

  it('has no builtin compose templates (factory domains retired)', () => {
    assert.deepEqual(getBuiltinScenes(), [])
    assert.match(formatComposableDomains(), /已下架/)
    assert.match(formatSceneTemplates(), /已下架/)
  })

  it('rejects home json without home binding', () => {
    assert.throws(
      () =>
        parseSceneJson(
          JSON.stringify({
            name: '首页',
            kind: 'home',
            depends: [],
            slots: [],
            wires: [],
          }),
        ),
      /homeAppId|homePresetId/,
    )
  })
})

describe('pending delivery scrub', () => {
  it('strips HTML text and blanks javascript: url', () => {
    setPendingDelivery({
      targetAppId: 'app-a',
      packageKey: 'notes',
      portId: 'inbox',
      payload: {
        type: 'text',
        text: '<img src=x onerror=alert(1)>买牛奶',
      },
    })
    assert.deepEqual(consumePendingDelivery('app-a')?.payload, {
      type: 'text',
      text: '买牛奶',
    })
    setPendingDelivery({
      targetAppId: 'app-a',
      packageKey: 'notes',
      portId: 'open',
      payload: { type: 'url', url: 'javascript:alert(1)' },
    })
    const row = consumePendingDelivery('app-a')
    assert.equal(row?.payload.type, 'url')
    if (row?.payload.type === 'url') {
      assert.equal(row.payload.url, '')
    }
  })
})
