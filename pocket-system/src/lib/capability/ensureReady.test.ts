import { readRunnerFrameSource } from '../../../scripts/lib/read-app-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { getLocale, setLocaleForTests } from '../i18n/runtime.ts'
import type { PocketApp } from '../../types.ts'
import {
  appRequestsConnection,
  classifyCapabilityHeal,
  invokeLightAppCapabilityWithEnsure,
  isOfficialGranted,
  listGrantedCapabilityRows,
  pickFittingInstalledSlm,
  type EnsureReadyIo,
} from './ensureReady.ts'
import { ONDEVICE_MODEL_SMOLLM_135M_ID } from '../llm/ondevice/ids.ts'
import { LightAppInvokeError } from './lightAppInvokeError.ts'
import {
  resetLightAppGrantsForTests,
  upsertLightAppGrant,
} from './lightAppGrants.ts'

function app(partial: Partial<PocketApp> & Pick<PocketApp, 'id' | 'name'>): PocketApp {
  return {
    description: '',
    files: {},
    entry: 'index.html',
    messages: [],
    createdAt: 1,
    updatedAt: 1,
    requestedCapabilities: [
      {
        connectionId: 'sepzok-reply',
        capabilities: ['chat_completions'],
      },
    ],
    ...partial,
  }
}

function mockIo(overrides: Partial<EnsureReadyIo> = {}): EnsureReadyIo & {
  selected: string[]
  loaded: string[]
  grants: Array<{ connectionId: string; name: string }>
  invokeIds: Array<{ connectionId: string; name: string }>
} {
  const grants: Array<{ connectionId: string; name: string }> = []
  const selected: string[] = []
  const loaded: string[] = []
  const invokeIds: Array<{ connectionId: string; name: string }> = []
  const demo = app({ id: 'demo', name: '本机短答' })
  const io: EnsureReadyIo = {
    getApp: async () => demo,
    listLibrary: async () => [
      app({ id: 'provide', name: '被调用方' }),
      app({ id: 'demo-action-provide', name: '被调用方二', packageKey: 'demo-action-provide' }),
    ],
    listGranted: async () => grants,
    ensurePaired: async () => {},
    waitGrant: async () => {
      grants.push({ connectionId: 'sepzok-reply', name: 'chat_completions' })
      return 'granted'
    },
    waitPack: async () => 'cancelled',
    selectSlm: async (id) => {
      selected.push(id)
    },
    loadSlm: async (id) => {
      loaded.push(id)
    },
    loadSpeech: async () => {},
    installedSlmIds: () => [ONDEVICE_MODEL_SMOLLM_135M_ID],
    selectedSlmId: () => selected[selected.length - 1] || '',
    loadedSlmId: () => loaded[loaded.length - 1] || '',
    recommend: () => ({
      recommendedIds: [ONDEVICE_MODEL_SMOLLM_135M_ID],
      totalRamMb: 1536,
      availMb: 800,
    }),
    defaultSlmId: () => ONDEVICE_MODEL_SMOLLM_135M_ID,
    defaultSpeechPackId: () => 'speech-asr-zh',
    packIdForConnection: () => ({
      packId: ONDEVICE_MODEL_SMOLLM_135M_ID,
      kind: 'slm',
    }),
    requestPermission: async () => 'granted',
    ...overrides,
  }
  return Object.assign(io, { selected, loaded, grants, invokeIds })
}

const localePrev = getLocale()

describe('ensureReady', () => {
  beforeEach(() => setLocaleForTests('zh-CN'))
  afterEach(() => setLocaleForTests(localePrev))

  it('classifies unauthorized, not_loaded, missing pack, low_ram', () => {
    assert.equal(
      classifyCapabilityHeal({
        connectionId: 'sepzok-reply',
        name: 'chat_completions',
        error: new Error('未授权：app:1 → sepzok-reply.chat_completions'),
      })?.kind,
      'grant',
    )
    assert.equal(
      classifyCapabilityHeal({
        connectionId: 'sepzok-reply',
        name: 'chat_completions',
        error: new Error('设备内模型还没准备好。 not_loaded'),
      })?.kind,
      'load_slm',
    )
    assert.equal(
      classifyCapabilityHeal({
        connectionId: 'sepzok-speech',
        name: 'speech_synthesis',
        error: new Error('本机朗读已停止，请到设置 → 语音手动启动。'),
      })?.kind,
      'load_speech',
    )
    assert.equal(
      classifyCapabilityHeal({
        connectionId: 'sepzok-speech',
        name: 'speech_synthesis',
        error: new Error('还没有语音引擎 engine_not_installed'),
      })?.kind,
      'pack_enable',
    )
    assert.deepEqual(
      classifyCapabilityHeal({
        connectionId: 'sepzok-reply',
        name: 'chat_completions',
        error: new Error('还没有对话引擎'),
      }),
      {
        kind: 'pack_enable',
        packKind: 'engine',
        packId: 'llm-engine-ondevice',
      },
    )
    assert.equal(
      classifyCapabilityHeal({
        connectionId: 'sepzok-reply',
        name: 'chat_completions',
        error: new Error('这台手机内存不够，请改用更轻的一项。 low_ram'),
      })?.kind,
      'honest',
    )
  })

  it('picks an installed fitting model and skips gated ids', () => {
    const id = pickFittingInstalledSlm(
      [ONDEVICE_MODEL_SMOLLM_135M_ID, 'minicpm5-2b'],
      {
        recommendedIds: [ONDEVICE_MODEL_SMOLLM_135M_ID],
        totalRamMb: 1536,
        availMb: 800,
      },
    )
    assert.equal(id, ONDEVICE_MODEL_SMOLLM_135M_ID)
  })

  it('auto-grants a declared official connection then invokes the same ids', async () => {
    const io = mockIo()
    const calls: string[] = []
    const result = await invokeLightAppCapabilityWithEnsure({
      appId: 'demo',
      connectionId: 'sepzok-reply',
      name: 'chat_completions',
      args: { body: { messages: [] } },
      io,
      invoke: async (_appId, connectionId, name) => {
        calls.push(`${connectionId}.${name}`)
        return { status: 200, text: 'ok' }
      },
    })
    assert.deepEqual(calls, ['sepzok-reply.chat_completions'])
    assert.equal(io.grants.some((g) => g.connectionId === 'sepzok-reply'), true)
    assert.equal(io.selected[0], ONDEVICE_MODEL_SMOLLM_135M_ID)
    assert.equal(io.loaded[0], ONDEVICE_MODEL_SMOLLM_135M_ID)
    assert.equal((result as { status: number }).status, 200)
  })

  it('does not rewrite slm to llm when healing a failed invoke', async () => {
    const io = mockIo({
      listGranted: async () => [
        { connectionId: 'sepzok-reply', name: 'chat_completions' },
      ],
    })
    let first = true
    const ids: string[] = []
    await invokeLightAppCapabilityWithEnsure({
      appId: 'demo',
      connectionId: 'sepzok-reply',
      name: 'chat_completions',
      io,
      invoke: async (_appId, connectionId) => {
        ids.push(connectionId)
        if (first) {
          first = false
          throw new Error('设备内模型还没准备好。 not_loaded')
        }
        return { status: 200 }
      },
    })
    assert.deepEqual(ids, ['sepzok-reply', 'sepzok-reply'])
    assert.equal(ids.includes('sepzok-llm'), false)
  })

  it('missing pack waits for in-place enable, not a settings error', async () => {
    const io = mockIo({
      listGranted: async () => [
        { connectionId: 'sepzok-reply', name: 'chat_completions' },
      ],
      installedSlmIds: () => [],
      waitPack: async () => 'done',
    })
    const result = await invokeLightAppCapabilityWithEnsure({
      appId: 'demo',
      connectionId: 'sepzok-reply',
      name: 'chat_completions',
      io,
      invoke: async () => ({ status: 200 }),
    })
    assert.equal((result as { status: number }).status, 200)
    assert.equal(io.selected[0], ONDEVICE_MODEL_SMOLLM_135M_ID)
  })

  it('user cancel on pack enable does not mention settings', async () => {
    const io = mockIo({
      listGranted: async () => [
        { connectionId: 'sepzok-reply', name: 'chat_completions' },
      ],
      installedSlmIds: () => [],
      waitPack: async () => 'cancelled',
    })
    await assert.rejects(
      () =>
        invokeLightAppCapabilityWithEnsure({
          appId: 'demo',
          connectionId: 'sepzok-reply',
          name: 'chat_completions',
          io,
          invoke: async () => {
            throw new Error('should not invoke')
          },
        }),
      (err: Error) => {
        assert.match(err.message, /先启用|再试/)
        assert.doesNotMatch(err.message, /去设置|Settings/)
        return true
      },
    )
  })

  it('low_ram without a lighter model stays honest and does not invoke cloud', async () => {
    const io = mockIo({
      listGranted: async () => [
        { connectionId: 'sepzok-reply', name: 'chat_completions' },
      ],
    })
    await assert.rejects(
      () =>
        invokeLightAppCapabilityWithEnsure({
          appId: 'demo',
          connectionId: 'sepzok-reply',
          name: 'chat_completions',
          io,
          invoke: async () => {
            throw new Error('这台手机内存不够，请改用更轻的一项。 low_ram')
          },
        }),
      /内存不够/,
    )
  })

  it('heals only at the light-app RunnerFrame entry', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const runner = readRunnerFrameSource()
    const agent = readFileSync(join(here, '../gateway/agent.ts'), 'utf8')
    assert.match(runner, /invokeLightAppCapabilityWithEnsure/)
    assert.match(runner, /invokeLightAppCapabilityStreamWithEnsure/)
    assert.match(agent, /assertOfficialCapabilityGranted/)
    assert.doesNotMatch(agent, /invokeLightAppCapabilityWithEnsure/)
  })

  it('light-app ensure skips pairing and gateway listGranted', async () => {
    resetLightAppGrantsForTests()
    let paired = 0
    let listed = 0
    const caller = app({
      id: 'caller',
      name: '调用记一条',
      requestedCapabilities: [
        {
          connectionId: 'light:provide',
          capabilities: ['write'],
        },
      ],
    })
    upsertLightAppGrant({
      principal: 'app:caller',
      connectionId: 'light:provide',
      capabilities: ['write'],
      enabled: true,
    })
    const io = mockIo({
      getApp: async () => caller,
      ensurePaired: async () => {
        paired += 1
        await new Promise(() => {})
      },
      listGranted: async () => {
        listed += 1
        await new Promise(() => {})
        return []
      },
    })
    const result = await invokeLightAppCapabilityWithEnsure({
      appId: 'caller',
      connectionId: 'light:provide',
      name: 'write',
      io,
      invoke: async () => ({ ok: true }),
    })
    assert.deepEqual(result, { ok: true })
    assert.equal(paired, 0)
    assert.equal(listed, 0)
    resetLightAppGrantsForTests()
  })

  it('an optional peer that is not installed rejects not_installed before any grant sheet', async () => {
    resetLightAppGrantsForTests()
    let sheets = 0
    let invoked = 0
    const caller = app({
      id: 'caller',
      name: '购物清单',
      requestedCapabilities: [
        { connectionId: 'pkg:ledger.spend', capabilities: ['write'], optional: true },
      ],
    })
    const io = mockIo({
      getApp: async () => caller,
      listLibrary: async () => [caller],
      waitGrant: async () => {
        sheets += 1
        return 'granted'
      },
    })
    await assert.rejects(
      () =>
        invokeLightAppCapabilityWithEnsure({
          appId: 'caller',
          connectionId: 'pkg:ledger.spend',
          name: 'write',
          io,
          invoke: async () => {
            invoked += 1
            return { ok: true }
          },
        }),
      (err: unknown) => {
        assert.ok(err instanceof LightAppInvokeError)
        assert.equal(err.code, 'not_installed')
        return true
      },
    )
    assert.equal(sheets, 0)
    assert.equal(invoked, 0)
    resetLightAppGrantsForTests()
  })

  it('the peer is resolved at call time: installed later it asks once, deleted later it is absent again', async () => {
    resetLightAppGrantsForTests()
    let sheets = 0
    const caller = app({
      id: 'caller',
      name: '购物清单',
      requestedCapabilities: [
        { connectionId: 'pkg:ledger.spend', capabilities: ['write'], optional: true },
      ],
    })
    const ledger = app({ id: 'ledger-9', name: '记花销', packageKey: 'ledger.spend' })
    let library: PocketApp[] = [caller]
    const io = mockIo({
      getApp: async () => caller,
      listLibrary: async () => library,
      waitGrant: async () => {
        sheets += 1
        upsertLightAppGrant({
          principal: 'app:caller',
          connectionId: 'pkg:ledger.spend',
          capabilities: ['write'],
          enabled: true,
        })
        return 'granted'
      },
    })
    const call = () =>
      invokeLightAppCapabilityWithEnsure({
        appId: 'caller',
        connectionId: 'pkg:ledger.spend',
        name: 'write',
        io,
        invoke: async () => ({ ok: true }),
      })
    await assert.rejects(call, /对方应用未安装/)
    library = [caller, ledger]
    assert.deepEqual(await call(), { ok: true })
    assert.equal(sheets, 1)
    assert.deepEqual(await call(), { ok: true })
    assert.equal(sheets, 1, 'a granted peer is not asked again')
    library = [caller]
    await assert.rejects(call, /对方应用未安装/)
    resetLightAppGrantsForTests()
  })

  it('downloads the chat engine when load fails because it is missing', async () => {
    const packed: string[] = []
    let loads = 0
    const io = mockIo({
      listGranted: async () => [
        { connectionId: 'sepzok-reply', name: 'chat_completions' },
      ],
      selectedSlmId: () => ONDEVICE_MODEL_SMOLLM_135M_ID,
      loadSlm: async () => {
        loads += 1
        if (loads === 1) throw new Error('还没有对话引擎')
      },
      waitPack: async (req) => {
        packed.push(`${req.kind}:${req.packId}`)
        return 'done'
      },
    })
    await invokeLightAppCapabilityWithEnsure({
      appId: 'demo',
      connectionId: 'sepzok-reply',
      name: 'chat_completions',
      io,
      invoke: async () => ({ status: 200 }),
    })
    assert.deepEqual(packed, ['engine:llm-engine-ondevice'])
    assert.equal(loads, 2)
  })

  it('skips select and load when the fitted model is already ready', async () => {
    const io = mockIo({
      listGranted: async () => [
        { connectionId: 'sepzok-reply', name: 'chat_completions' },
      ],
      selectedSlmId: () => ONDEVICE_MODEL_SMOLLM_135M_ID,
      loadedSlmId: () => ONDEVICE_MODEL_SMOLLM_135M_ID,
    })
    await invokeLightAppCapabilityWithEnsure({
      appId: 'demo',
      connectionId: 'sepzok-reply',
      name: 'chat_completions',
      io,
      invoke: async () => ({ status: 200 }),
    })
    assert.deepEqual(io.selected, [])
    assert.deepEqual(io.loaded, [])
  })

  it('does not download slm when the app did not request it', async () => {
    const bare = app({
      id: 'demo',
      name: 'x',
      requestedCapabilities: [],
    })
    let packed = false
    const io = mockIo({
      getApp: async () => bare,
      installedSlmIds: () => [],
      waitPack: async () => {
        packed = true
        return 'done'
      },
    })
    await assert.rejects(
      () =>
        invokeLightAppCapabilityWithEnsure({
          appId: 'demo',
          connectionId: 'sepzok-reply',
          name: 'chat_completions',
          io,
          invoke: async () => {
            throw new Error('未授权：app:demo → sepzok-reply.chat_completions')
          },
        }),
      /未授权/,
    )
    assert.equal(packed, false)
  })

  it('does not wait for a grant on host-local image', async () => {
    const imageApp = app({
      id: 'demo',
      name: '出图',
      requestedCapabilities: [
        { connectionId: 'sepzok-image', capabilities: ['image_generation'] },
      ],
    })
    let grants = 0
    const io = mockIo({
      getApp: async () => imageApp,
      waitGrant: async () => {
        grants += 1
        return 'cancelled'
      },
    })
    const result = await invokeLightAppCapabilityWithEnsure({
      appId: 'demo',
      connectionId: 'sepzok-image',
      name: 'image_generation',
      io,
      invoke: async () => ({ ok: true }),
    })
    assert.equal(grants, 0)
    assert.equal((result as { ok: boolean }).ok, true)
  })

  it('does not call ensurePaired for host-local decision', async () => {
    const decisionApp = app({
      id: 'demo-decision',
      name: '本机决策',
      requestedCapabilities: [
        { connectionId: 'sepzok-decision', capabilities: ['systemOne'] },
      ],
    })
    let paired = 0
    const io = mockIo({
      getApp: async () => decisionApp,
      ensurePaired: async () => {
        paired += 1
      },
    })
    const result = await invokeLightAppCapabilityWithEnsure({
      appId: 'demo-decision',
      connectionId: 'sepzok-decision',
      name: 'systemOne',
      io,
      invoke: async () => ({ ok: true, result: { answers: {} } }),
    })
    assert.equal(paired, 0)
    assert.equal((result as { ok: boolean }).ok, true)
  })

  it('classifies missing native video edit as honest, not pack_enable', () => {
    assert.equal(
      classifyCapabilityHeal({
        connectionId: 'sepzok-video',
        name: 'edit',
        error: new Error('请在安装版使用视频剪辑'),
      })?.kind,
      'honest',
    )
    assert.equal(
      classifyCapabilityHeal({
        connectionId: 'sepzok-video',
        name: 'edit',
        error: new Error('请先下载视频剪辑'),
      })?.kind,
      'honest',
    )
    assert.notEqual(
      classifyCapabilityHeal({
        connectionId: 'sepzok-ocr',
        name: 'recognize',
        error: new Error('请先下载识字模型'),
      })?.kind,
      'honest',
    )
  })

  it('classifies host-local unauthorized as pack, not grant', () => {
    assert.equal(
      classifyCapabilityHeal({
        connectionId: 'sepzok-image',
        name: 'image_generation',
        error: new Error('未授权：app:1 → sepzok-image.image_generation'),
      })?.kind,
      'pack_enable',
    )
  })

  it('undeclared connection is not auto-granted', () => {
    const bare = app({
      id: 'x',
      name: 'x',
      requestedCapabilities: [],
    })
    assert.equal(
      appRequestsConnection(bare, 'sepzok-reply', 'chat_completions'),
      false,
    )
    assert.equal(
      isOfficialGranted([], 'sepzok-reply', 'chat_completions'),
      false,
    )
  })

  it('listGranted rows include pkg grants when the gateway is down', async () => {
    resetLightAppGrantsForTests()
    upsertLightAppGrant({
      principal: 'app:caller',
      connectionId: 'pkg:demo-action-provide',
      capabilities: ['write'],
      enabled: true,
    })
    const rows = await listGrantedCapabilityRows('app:caller')
    resetLightAppGrantsForTests()
    assert.equal(
      rows.some(
        (row) =>
          row.connectionId === 'pkg:demo-action-provide' && row.name === 'write',
      ),
      true,
    )
    const here = dirname(fileURLToPath(import.meta.url))
    const src = readFileSync(join(here, 'ensureReady.ts'), 'utf8')
    assert.match(src, /listGranted: listGrantedCapabilityRows/)
    assert.match(src, /listHostGrantedRows/)
  })
})

describe('first use of an imported AI capability', () => {
  for (const outcome of ['unavailable', 'cancelled', 'granted'] as const) {
    it('checks pairing and user grant before dispatch: ' + outcome, async () => {
      const calls: string[] = []
      const connectionId = 'sepzok-llm'
      const name = 'chat_completions'
      const io = mockIo({
        getApp: async () => app({ id: 'optional', name: 'Optional',
          requestedCapabilities: [{ connectionId, capabilities: [name], optional: true }],
        }),
        ensurePaired: async id => {
          calls.push(id)
          if (outcome === 'unavailable') throw new Error('unavailable')
        },
        waitGrant: async () => {
          calls.push('ask')
          return outcome === 'granted' ? 'granted' : 'cancelled'
        },
      })
      const run = () => invokeLightAppCapabilityWithEnsure({
        appId: 'optional', connectionId, name, io,
        invoke: async () => { calls.push('invoke') },
      })
      if (outcome === 'granted') await run()
      else await assert.rejects(run)
      assert.deepEqual(calls, outcome === 'unavailable' ? [connectionId] :
        outcome === 'cancelled' ? [connectionId, 'ask'] : [connectionId, 'ask', 'invoke'])
    })
  }
})
