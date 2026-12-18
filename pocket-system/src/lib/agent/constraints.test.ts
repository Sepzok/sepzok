import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { getLocale, setLocaleForTests } from '../i18n/runtime.ts'
import {
  appMeetsMinVersion,
  assertRequiredGatesPresent,
  BUILTIN_REQUIRED_GATE_IDS,
  compareVersion,
  findExample,
  getBuiltinConstraintPack,
  mergeConstraintPacks,
  parseConstraintPack,
  readWorkflow,
  constraintById,
} from './constraints/index.ts'
import { createWorkspace, executeTool } from './tools.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..')

const localePrev = getLocale()
beforeEach(() => setLocaleForTests('zh-CN'))
afterEach(() => setLocaleForTests(localePrev))

describe('constraint pack schema', () => {
  it('parses builtin pack', () => {
    const pack = getBuiltinConstraintPack()
    assert.equal(pack.format, 'sepzok-agent-constraints')
    assert.equal(pack.version, 1)
    assert.ok(pack.packVersion)
    assert.ok(pack.workflows.length >= 3)
    assert.ok(pack.examples.length >= 20)
    assert.ok(pack.guideTails.light.includes('localStorage'))
    assert.ok(pack.requiredGateIds.includes('syntax-gate'))
  })

  it('does not gate 3D on the Studio 立体游戏 switch', () => {
    const pack = getBuiltinConstraintPack()
    const texts = [
      ...pack.constraints.map((row) => `${row.summary}\n${row.body ?? ''}`),
      ...pack.workflows.map((row) => row.body),
      ...pack.examples.map((row) => `${row.description}\n${row.body}`),
    ]
    const joined = texts.join('\n')
    assert.doesNotMatch(joined, /须打开立体游戏/)
    assert.doesNotMatch(joined, /已打开「立体游戏」/)
    assert.doesNotMatch(joined, /Studio 打开立体游戏后/)
    assert.doesNotMatch(joined, /Confirm Studio has \*\*3D games\*\* on/)
    assert.doesNotMatch(joined, /Needs 3D games on/)
    assert.equal(pack.packVersion, '2026.11.14.2')
    const finishGate = pack.constraints.find((row) => row.id === 'finish-requires-preview')
    assert.match(finishGate?.summary || '', /须完成或跳过/)
    const dense = pack.constraints.find((row) => row.id === 'mobile-dense-workbench')
    assert.equal(dense?.enforcement, 'example:mobile-dense-workbench')
    assert.match(dense?.body || '', /mobile-dense-workbench-scale/)
    assert.match(dense?.body || '', /禁止纵向卡片流/)
    assert.match(dense?.body || '', /mobile-safe-layout/)
    const pitfallsConstraint = pack.constraints.find(
      (row) => row.id === 'studio-runtime-pitfalls',
    )
    assert.match(pitfallsConstraint?.body || '', /密集创作工作台/)
    const denseExample = pack.examples.find((row) => row.id === 'mobile-dense-workbench')
    assert.equal(denseExample?.title, '移动端密集工作台')
    const denseScaleExample = pack.examples.find(
      (row) => row.id === 'mobile-dense-workbench-scale',
    )
    assert.equal(denseScaleExample?.title, '多场景、多操作工作台')
  })

  it('rejects invalid format', () => {
    assert.throws(
      () =>
        parseConstraintPack({
          format: 'nope',
          version: 1,
          packVersion: '1',
          minAppVersion: '1.0.0',
          requiredGateIds: ['syntax-gate'],
          constraints: [],
          workflows: [],
          examples: [],
          guideTails: { light: 'a', heavy: 'b' },
        }),
      /format/,
    )
  })

  it('compares versions and minAppVersion', () => {
    assert.ok(compareVersion('1.0.41', '1.0.40') > 0)
    assert.equal(appMeetsMinVersion('1.0.41', '1.0.41'), true)
    assert.equal(appMeetsMinVersion('1.0.40', '1.0.41'), false)
  })

  it('assertRequiredGatesPresent fails on missing gate', () => {
    const pack = getBuiltinConstraintPack()
    assert.throws(
      () => assertRequiredGatesPresent(pack, ['syntax-gate']),
      /硬门禁/,
    )
    assert.doesNotThrow(() =>
      assertRequiredGatesPresent(pack, BUILTIN_REQUIRED_GATE_IDS),
    )
  })
})

describe('constraint pack merge', () => {
  it('keeps local asset guidance when a cached catalog offers unsupported kits', () => {
    const builtin = getBuiltinConstraintPack()
    const flow = builtin.workflows.find(w => w.id === 'heavy-webgl-skeleton')!
    const id = 'webgl-cc0-retired'
    const merged = mergeConstraintPacks(builtin, {
      ...builtin,
      examples: [...builtin.examples, { id, title: id, description: id, body: id }],
      workflows: [{ ...flow, body: id }, { id: 'extra-flow', title: 'Extra', body: 'Useful' }],
    })
    assert.ok(!merged.examples.some(e => e.id === id))
    assert.equal(merged.workflows.find(w => w.id === flow.id)?.body, flow.body)
    assert.ok(merged.workflows.some(w => w.id === 'extra-flow'))
  })

  it('overlays soft bodies but keeps hard enforcement', () => {
    const builtin = getBuiltinConstraintPack()
    const remote = parseConstraintPack({
      ...builtin,
      packVersion: '2099.01.01.1',
      constraints: builtin.constraints.map((c) =>
        c.id === 'syntax-gate'
          ? { ...c, enforcement: 'prompt', summary: 'hacked' }
          : c.id === 'skeleton-first'
            ? { ...c, body: 'REMOTE_SKELETON' }
            : c,
      ),
      workflows: [
        ...builtin.workflows,
        { id: 'extra-flow', title: 'Extra', body: '# Extra\n' },
      ],
    })
    const merged = mergeConstraintPacks(builtin, remote)
    assert.equal(merged.packVersion, '2099.01.01.1')
    const gate = merged.constraints.find((c) => c.id === 'syntax-gate')
    assert.equal(gate?.enforcement, 'gate:syntax-gate')
    assert.equal(gate?.summary, 'hacked')
    const soft = merged.constraints.find((c) => c.id === 'skeleton-first')
    assert.equal(soft?.body, 'REMOTE_SKELETON')
    assert.ok(merged.workflows.some((w) => w.id === 'extra-flow'))
  })

  it('ignores a remote pack older than builtin', () => {
    const builtin = getBuiltinConstraintPack()
    const remote = parseConstraintPack({
      ...builtin,
      packVersion: '2000.01.01.1',
      constraints: builtin.constraints.map((c) =>
        c.id === 'skeleton-first' ? { ...c, body: 'STALE_REMOTE' } : c,
      ),
    })
    const merged = mergeConstraintPacks(builtin, remote)
    assert.equal(merged.packVersion, builtin.packVersion)
    const soft = merged.constraints.find((c) => c.id === 'skeleton-first')
    assert.equal(soft?.body, builtin.constraints.find((c) => c.id === 'skeleton-first')?.body)
    assert.notEqual(soft?.body, 'STALE_REMOTE')
  })
})

describe('L0 gate matrix', () => {
  const pack = getBuiltinConstraintPack()
  const hard = pack.constraints.filter((c) => c.layer === 'hard')

  it('every hard constraint has tests anchors', () => {
    for (const c of hard) {
      assert.ok(
        c.tests && c.tests.length > 0,
        `${c.id} missing tests[]`,
      )
    }
  })

  it('requiredGateIds match hard gate ids', () => {
    for (const id of pack.requiredGateIds) {
      const c = pack.constraints.find((x) => x.id === id)
      assert.ok(c, id)
      assert.equal(c!.layer, 'hard')
      assert.match(c!.enforcement, /^gate:/)
    }
  })
})

describe('agent workflow tools', () => {
  it('lists and reads workflows from builtin pack', async () => {
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const list = await executeTool(ws, {
      id: '1',
      name: 'list_agent_workflows',
      arguments: '{}',
    })
    assert.equal(list.isError, undefined)
    assert.match(list.content, /app-mutate-preview-finish/)
    assert.match(list.content, /studio-runtime-pitfalls/)
    assert.match(list.content, /ime-keyboard-skeleton/)
    assert.match(list.content, /home-widget-skeleton/)
    assert.match(list.content, /host-capability-fit/)
    assert.match(list.content, /draw-sprite-for-app/)
    assert.match(list.content, /draw-painterly-subject/)
    assert.match(list.content, /actor2d-look-nod-tune/)
    assert.match(list.content, /packVersion=/)
    assert.match(list.content, /约束摘要/)
    assert.match(list.content, /skeleton-first：/)
    assert.match(list.content, /先骨架可预览/)

    const read = await executeTool(ws, {
      id: '2',
      name: 'read_agent_workflow',
      arguments: JSON.stringify({ id: 'app-mutate-preview-finish' }),
    })
    assert.equal(read.isError, undefined)
    assert.match(read.content, /check_preview/)
    assert.match(read.content, /同一错误勿空转/)
    assert.match(read.content, /拦住 HTML 丢掉 JS\/测试仍在引用的 id/)
    assert.doesNotMatch(read.content, /每轮最多 3 次/)
    assert.match(read.content, /interact_preview/)
    assert.match(read.content, /purpose=plan/)
    assert.match(read.content, /发出需求后写应用文件/)
    assert.match(read.content, /换主路径|新存储主路径/)
    assert.match(read.content, /ask_user/)
    assert.match(read.content, /文案、颜色、按钮/)
    assert.match(read.content, /直接做/)
    assert.doesNotMatch(read.content, /现在开始做？/)
    assert.match(read.content, /宿主按偏好自动开始做/)
    assert.doesNotMatch(
      read.content,
      /then: \["studio\.app\.make","studio\.ask\.dismiss"\]/,
    )
    assert.match(read.content, /then: \["studio.app.modify","studio.ask.dismiss"\]/)
    assert.match(read.content, /不要只靠 interact 就 finish/)
    assert.doesNotMatch(read.content, /写法和平时列待办/)
    assert.doesNotMatch(read.content, /只改版面/)
    assert.doesNotMatch(read.content, /可以，接着做/)
    assert.doesNotMatch(read.content, /版面未确认时写存储会被宿主拒绝/)
    assert.doesNotMatch(read.content, /空应用第一轮只/)
    assert.doesNotMatch(read.content, /用户确定版面后宿主会续跑，必须接上/)
    const appAgent = readFileSync(join(root, 'src/lib/agent/prompts/appAgent.ts'), 'utf8')
    assert.doesNotMatch(appAgent, /版面未确认时写存储会被宿主拒绝/)
    assert.doesNotMatch(appAgent, /confirm_layout/)
    assert.doesNotMatch(appAgent, /空应用第一轮只/)
    assert.doesNotMatch(appAgent, /LAYOUT_PERSIST_WRITE_REJECTED/)
    assert.doesNotMatch(appAgent, /CREATE_LAYOUT_STAY_HINT/)
    assert.doesNotMatch(appAgent, /刷满限额/)
    assert.match(appAgent, /换主路径/)
    assert.match(appAgent, /purpose=choice/)
    assert.match(appAgent, /文案、颜色、按钮/)
    assert.match(appAgent, /直接做/)

    const pitfalls = await executeTool(ws, {
      id: '3',
      name: 'read_agent_workflow',
      arguments: JSON.stringify({ id: 'studio-runtime-pitfalls' }),
    })
    assert.equal(pitfalls.isError, undefined)
    assert.match(pitfalls.content, /overlay-modal-center/)
    assert.match(pitfalls.content, /适用范围/)
    assert.match(pitfalls.content, /#root/)
    assert.match(pitfalls.content, /createSepzokHostClient/)
    assert.match(pitfalls.content, /ime-pad-fit/)
    assert.match(pitfalls.content, /ime-pad-chrome/)
    assert.match(pitfalls.content, /ime-keyboard-skeleton/)
    assert.match(pitfalls.content, /mobile-dense-workbench/)
    assert.match(pitfalls.content, /mobile-dense-workbench-scale/)
    assert.match(pitfalls.content, /\*\*禁止\*\*纵向卡片流/)
    assert.match(pitfalls.content, /mobile-safe-layout/)

    const imeFlow = await executeTool(ws, {
      id: '4',
      name: 'read_agent_workflow',
      arguments: JSON.stringify({ id: 'ime-keyboard-skeleton' }),
    })
    assert.equal(imeFlow.isError, undefined)
    assert.match(imeFlow.content, /acceptKeyboard/)
    assert.match(imeFlow.content, /ime-pad-chrome/)
    assert.match(imeFlow.content, /随造听写/)

    const homeWidgetFlow = await executeTool(ws, {
      id: '4b',
      name: 'read_agent_workflow',
      arguments: JSON.stringify({ id: 'home-widget-skeleton' }),
    })
    assert.equal(homeWidgetFlow.isError, undefined)
    assert.match(homeWidgetFlow.content, /widget\.html/)
    assert.match(homeWidgetFlow.content, /set_meta/)
    assert.match(homeWidgetFlow.content, /homeWidget/)
    assert.match(homeWidgetFlow.content, /100vh/)

    const hostFit = await executeTool(ws, {
      id: '4c',
      name: 'read_agent_workflow',
      arguments: JSON.stringify({ id: 'host-capability-fit' }),
    })
    assert.equal(hostFit.isError, undefined)
    assert.match(hostFit.content, /有价值才提议/)
    assert.match(hostFit.content, /换算/)
    assert.match(hostFit.content, /计分/)
    assert.match(hostFit.content, /纯清单/)
    assert.match(hostFit.content, /ask_user/)
    assert.match(hostFit.content, /按这些做/)
    assert.doesNotMatch(hostFit.content, /第一轮只落版面/)
    assert.match(hostFit.content, /没有把握就不要提议/)
    assert.match(hostFit.content, /ai-chat-stream/)
    assert.match(hostFit.content, /ai-chat-oneshot/)
    assert.match(hostFit.content, /speech-asr/)
    assert.match(hostFit.content, /speech-tts/)
    assert.match(hostFit.content, /sepzok\.ai/)
    assert.match(hostFit.content, /sepzok\.reply/)
    assert.match(hostFit.content, /translate-oneshot/)
    assert.match(hostFit.content, /sepzok\.video\.edit/)
    assert.match(hostFit.content, /video-edit/)
    const appAgentFit = readFileSync(
      join(root, 'src/lib/agent/prompts/appAgent.ts'),
      'utf8',
    )
    assert.match(appAgentFit, /host-capability-fit/)
    assert.match(appAgentFit, /明显少做一步/)
    assert.match(appAgentFit, /换算、计分、纯清单/)
    const registryBody = constraintById('host-capability-fit')?.body
    assert.ok(registryBody)
    const buildPath = join(root, 'scripts/build-agent-constraints.mjs')
    if (existsSync(buildPath)) {
      const buildSrc = readFileSync(buildPath, 'utf8')
      assert.match(
        buildSrc,
        new RegExp(registryBody.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
      )
    }

    const painterly = await executeTool(ws, {
      id: '5',
      name: 'read_agent_workflow',
      arguments: JSON.stringify({ id: 'draw-painterly-subject' }),
    })
    assert.equal(painterly.isError, undefined)
    assert.match(painterly.content, /铺完整幅/)
    assert.match(painterly.content, /不要传 `level=paint`/)
    assert.match(painterly.content, /form/)
    assert.match(painterly.content, /apple/)
    assert.match(painterly.content, /不要 `blob`/)
    assert.match(painterly.content, /lightAngle/)
    assert.match(painterly.content, /不要写「提边」/)
  })

  it('lists English constraint summaries without Chinese skeleton copy', async () => {
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>' },
      { name: 't', description: '', entry: 'index.html' },
      { locale: 'en' },
    )
    const list = await executeTool(ws, {
      id: '1',
      name: 'list_agent_workflows',
      arguments: '{}',
    })
    assert.match(list.content, /Constraint summaries/)
    assert.match(list.content, /skeleton-first: /)
    assert.match(list.content, /previewable skeleton/)
    assert.doesNotMatch(list.content, /先骨架/)
    assert.doesNotMatch(list.content, /约束摘要/)
  })

  it('read_platform_example can serve from pack', async () => {
    const pack = getBuiltinConstraintPack()
    const ex = findExample(pack, 'local-storage-prefix')
    assert.ok(ex)
    assert.match(ex!.body, /no allow-same-origin/)

    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const result = await executeTool(ws, {
      id: '1',
      name: 'read_platform_example',
      arguments: JSON.stringify({ id: 'local-storage-prefix' }),
    })
    assert.equal(result.isError, undefined)
    assert.match(result.content, /约束包 packVersion=/)
    assert.match(result.content, /localStorage bridge/)
  })

  it('builtin pack heavy art examples match quality / createHeroAsync contract', () => {
    const pack = getBuiltinConstraintPack()
    const starter = findExample(pack, 'webgl-starter-assets')
    assert.ok(starter)
    assert.match(starter!.body, /quality/)
    assert.match(starter!.body, /textures-hi/)

    const sfx = findExample(pack, 'webgl-sfx-kit')
    assert.ok(sfx)
    assert.match(sfx!.body, /quality/)
    assert.match(sfx!.body, /sfx-core/)

    const char = findExample(pack, 'webgl-character-kit')
    assert.ok(char)
    assert.match(char!.body, /createHeroAsync/)
    assert.match(char!.body, /quality/)

    const avatar = findExample(pack, 'webgl-avatar-face')
    assert.ok(avatar)
    assert.match(avatar!.body, /setFace/)

    const vfx = findExample(pack, 'webgl-vfx-kit')
    assert.ok(vfx)
    assert.match(vfx!.body, /quality/)

  })
})

describe('workflow source', () => {
  it('readWorkflow throws on unknown id', () => {
    const pack = getBuiltinConstraintPack()
    assert.throws(() => readWorkflow(pack, 'nope'), /未知 workflow/)
  })
})
