import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createEmptyApp } from '../db.ts'
import {
  applyCreatePlanUpdate,
  createPlanPatchFromToolArgs,
  createPlanQualityError,
  hasUsableCreatePlan,
  mergePreservedCreatePlan,
  seedCreatePlan,
  setCreatePlanDescription,
  setCreatePlanGroupDescription,
  setCreatePlanItemStatus,
  setCreatePlanName,
} from './createPlan.ts'
import {
  parseCreatePlanMarkdown,
  serializeCreatePlanMarkdown,
} from './createPlanMarkdown.ts'
import { isEmptyStarterApp } from './emptyStarter.ts'
import { PLAN_SPEC_PATH, planRunPath } from './planFiles.ts'
import {
  hydrateCreatePlanFromFiles,
  persistCreatePlanFile,
  syncUsablePlanOntoEmptyStarter,
} from './planSync.ts'

describe('create plan markdown codec', () => {
  it('round-trips structured fields and group prose without guessing name from H1', () => {
    const plan = applyCreatePlanUpdate(
      null,
      createPlanPatchFromToolArgs({
        name: '记花销',
        icon: { id: 'wallet', color: '#1d3a2d', background: '#e8f0ec' },
        description: '随手记下花销',
        groups: [
          {
            id: 'g1',
            title: '记一笔',
            items: [
              { id: 'i1', label: '加一笔' },
              { id: 'i2', label: '看合计' },
            ],
          },
        ],
      }),
    )
    plan.groups = plan.groups?.map((group) =>
      group.id === 'g1' ? { ...group, description: '打开就能记' } : group,
    )
    const md = serializeCreatePlanMarkdown(plan)
    assert.match(md, /^---/)
    assert.match(md, /name: 记花销/)
    assert.match(md, /icon: wallet/)
    assert.match(md, /iconColor: "#1d3a2d"/)
    assert.match(md, /iconBackground: "#e8f0ec"/)
    assert.match(md, /## 记一笔 <!-- id:g1 -->/)
    assert.match(md, /打开就能记/)
    assert.match(md, /- \[ \] 加一笔 <!-- id:i1 -->/)
    assert.doesNotMatch(md, /^# 记花销/m)
    const parsed = parseCreatePlanMarkdown(md)
    assert.equal(parsed.name, '记花销')
    assert.equal(parsed.icon?.id, 'wallet')
    assert.equal(parsed.icon?.color, '#1d3a2d')
    assert.equal(parsed.icon?.background, '#e8f0ec')
    assert.equal(parsed.groups?.[0]?.id, 'g1')
    assert.equal(parsed.groups?.[0]?.description, '打开就能记')
    assert.deepEqual(
      parsed.items.map((row) => row.id),
      ['i1', 'i2'],
    )
    assert.deepEqual(
      parsed.items.map((row) => row.label),
      ['加一笔', '看合计'],
    )
  })

  it('round-trips plan-page edits into markdown and keeps ids after a later tick', () => {
    let plan = applyCreatePlanUpdate(
      null,
      createPlanPatchFromToolArgs({
        name: '记花销',
        icon: { id: 'wallet', color: '#1d3a2d', background: '#e8f0ec' },
        description: '随手记下花销',
        groups: [
          {
            id: 'g1',
            title: '记一笔',
            items: [
              { id: 'i1', label: '加一笔' },
              { id: 'i2', label: '看合计' },
            ],
          },
        ],
      }),
    )
    plan = setCreatePlanName(plan, '花销')
    plan = setCreatePlanDescription(plan, '打开就能记')
    plan = setCreatePlanGroupDescription(plan, 'g1', '记一笔的说明')
    plan = setCreatePlanItemStatus(plan, 'i1', 'done')
    plan = setCreatePlanItemStatus(plan, 'i2', 'dropped', '本轮不做')
    const md = serializeCreatePlanMarkdown(plan)
    assert.match(md, /name: 花销/)
    assert.match(md, /description: 打开就能记/)
    assert.match(md, /记一笔的说明/)
    assert.match(md, /- \[x\] 加一笔 <!-- id:i1 -->/)
    assert.match(md, /跳过：本轮不做/)
    const parsed = parseCreatePlanMarkdown(md)
    assert.equal(parsed.name, '花销')
    assert.equal(parsed.items[0]?.id, 'i1')
    assert.equal(parsed.items[0]?.status, 'done')
    assert.equal(parsed.items[1]?.id, 'i2')
    assert.equal(parsed.items[1]?.status, 'dropped')
    assert.equal(parsed.items[1]?.skipReason, '本轮不做')
    const ticked = parseCreatePlanMarkdown(
      md.replace('- [ ] 看合计 <!-- id:i2 dropped -->', '- [x] 看合计 <!-- id:i2 -->'),
      parsed,
    )
    assert.equal(ticked.items[1]?.id, 'i2')
    assert.equal(ticked.name, '花销')
  })

  it('keeps YAML identity when a later edit only ticks a box', () => {
    const plan = applyCreatePlanUpdate(
      null,
      createPlanPatchFromToolArgs({
        name: '花销',
        groups: [
          {
            title: '记一笔',
            items: [
              { id: 'i1', label: '加一笔' },
              { id: 'i2', label: '看合计' },
            ],
          },
        ],
      }),
    )
    const md = serializeCreatePlanMarkdown(plan).replace(
      '- [ ] 加一笔 <!-- id:i1 -->',
      '- [x] 加一笔 <!-- id:i1 -->',
    )
    const parsed = parseCreatePlanMarkdown(md, plan)
    assert.equal(parsed.name, '花销')
    assert.equal(parsed.items[0]?.status, 'done')
    assert.equal(parsed.items[0]?.id, 'i1')
    assert.equal(parsed.items[1]?.status, 'todo')
    assert.equal(parsed.items[1]?.id, 'i2')
  })

  it('does not treat prose dashes as tasks, and does not infer name from H1', () => {
    const parsed = parseCreatePlanMarkdown(
      ['# 这不是名字', '', '说明里有 - 普通句子', '', '## 记一笔', '', '只是一段说明。'].join('\n'),
    )
    assert.equal(parsed.name, undefined)
    assert.equal(parsed.items.length, 0)
    assert.equal(hasUsableCreatePlan(parsed), false)
  })

  it('keeps an in-memory checklist when hydrating a YAML-only plan document', () => {
    const plan = applyCreatePlanUpdate(
      null,
      createPlanPatchFromToolArgs({
        name: '花销',
        plan: ['加一笔', '看合计'],
      }),
    )
    assert.equal(hasUsableCreatePlan(plan), true)
    const thin = [
      '---',
      'name: 花销',
      'icon:',
      '  id: wallet',
      '  color: "#1d3a2d"',
      '  background: "#e8f0ec"',
      '---',
      '',
      '# 花销',
      '',
    ].join('\n')
    const parsed = parseCreatePlanMarkdown(thin, plan)
    assert.equal(hasUsableCreatePlan(parsed), false)
    const merged = mergePreservedCreatePlan(plan, parsed)
    assert.equal(hasUsableCreatePlan(merged), true)
    assert.ok(merged?.items.some((row) => row.label.includes('加一笔')))
    const hydrated = hydrateCreatePlanFromFiles({ 'plans/1.md': thin }, plan)
    assert.equal(hasUsableCreatePlan(hydrated), true)
    assert.ok(hydrated?.items.some((row) => row.label.includes('看合计')))
  })

  it('rejects placeholder and pitch-slice quality', () => {
    const starter = seedCreatePlan({ text: '气球负压收集。按住吸气' })
    assert.ok(starter)
    assert.equal(starter.items.length, 0)
    assert.equal(hasUsableCreatePlan(starter), false)
    assert.match(
      createPlanQualityError(
        applyCreatePlanUpdate(null, createPlanPatchFromToolArgs({
          plan: ['做出可玩的第一版', '空态'],
        })),
      ) || '',
      /占位|套话|两条/,
    )
    assert.match(
      createPlanQualityError(
        applyCreatePlanUpdate(null, createPlanPatchFromToolArgs({
          plan: ['做出可玩的第一版', '加一笔'],
        })),
      ) || '',
      /两条/,
    )
    assert.match(
      createPlanQualityError(
        applyCreatePlanUpdate(null, createPlanPatchFromToolArgs({
          plan: ['按住吸气', '松手下沉'],
        })),
        'zh-CN',
        ['按住吸气，松手下沉'],
      ) || '',
      /切片/,
    )
    assert.equal(
      createPlanQualityError(
        applyCreatePlanUpdate(null, createPlanPatchFromToolArgs({
          plan: ['加一笔', '看合计'],
        })),
        'zh-CN',
        ['记花销，能加一笔和看合计'],
      ),
      null,
    )
  })

  it('keeps empty starter true after writing a task plan file', () => {
    const files = persistCreatePlanFile(createEmptyApp('测试').files, applyCreatePlanUpdate(
      null,
      createPlanPatchFromToolArgs({ plan: ['加一笔', '看合计'], name: '记花销' }),
    ))
    assert.equal(isEmptyStarterApp(files), true)
    assert.ok(files[planRunPath(1)])
    assert.equal(files[PLAN_SPEC_PATH], undefined)
  })

  it('does not persist a seed-only plan as plans/n.md', () => {
    const seeded = seedCreatePlan({ text: '记花销，能加一笔和看合计' })
    assert.ok(seeded)
    assert.equal(hasUsableCreatePlan(seeded), false)
    const files = persistCreatePlanFile(createEmptyApp('测试').files, seeded)
    assert.equal(files[planRunPath(1)], undefined)
  })

  it('omits app-info YAML on edition 2+ and still writes region task lists', () => {
    const plan = applyCreatePlanUpdate(
      null,
      createPlanPatchFromToolArgs({
        name: '记花销',
        icon: { id: 'wallet', color: '#1d3a2d', background: '#e8f0ec' },
        description: '随手记下花销',
        groups: [
          {
            id: 'g1',
            title: '记一笔',
            items: [{ id: 'i1', label: '加一笔' }],
          },
          {
            id: 'g2',
            title: '报表',
            items: [{ id: 'i2', label: '看合计' }],
          },
        ],
      }),
    )
    plan.edition = 2
    const md = serializeCreatePlanMarkdown(plan)
    assert.equal(plan.name, '记花销')
    assert.match(md, /edition: 2/)
    assert.doesNotMatch(md, /^name:/m)
    assert.doesNotMatch(md, /^icon:/m)
    assert.doesNotMatch(md, /^iconColor:/m)
    assert.doesNotMatch(md, /^iconBackground:/m)
    assert.doesNotMatch(md, /^description:/m)
    assert.match(md, /## 记一笔 <!-- id:g1 -->/)
    assert.match(md, /## 报表 <!-- id:g2 -->/)
    assert.match(md, /- \[ \] 加一笔 <!-- id:i1 -->/)
    assert.match(md, /- \[ \] 看合计 <!-- id:i2 -->/)
    const first = serializeCreatePlanMarkdown({ ...plan, edition: 1 })
    assert.match(first, /^name: 记花销/m)
    assert.match(first, /^icon: wallet/m)
    assert.match(first, /## 记一笔 <!-- id:g1 -->/)
  })

  it('keeps the previous edition file when persisting a bumped plan', () => {
    const first = applyCreatePlanUpdate(
      null,
      createPlanPatchFromToolArgs({
        plan: ['加一笔', '看合计'],
        name: '记花销',
      }),
    )
    first.editionSealedAt = 9
    const second = applyCreatePlanUpdate(
      first,
      createPlanPatchFromToolArgs({ plan: ['按周统计', '导出月报'] }),
    )
    assert.equal(second.edition, 2)
    const files = persistCreatePlanFile({}, second, first)
    assert.match(files[planRunPath(1)] || '', /加一笔/)
    assert.match(files[planRunPath(1)] || '', /^name: 记花销/m)
    assert.match(files[planRunPath(2)] || '', /按周统计/)
    assert.doesNotMatch(files[planRunPath(2)] || '', /^name:/m)
  })

  it('round-trips provideActions and invokeActions in YAML', () => {
    const plan = applyCreatePlanUpdate(
      null,
      createPlanPatchFromToolArgs({
        plan: ['暴露记一笔给其它应用调用', '打开就能记'],
        name: '随手记',
        provideActions: true,
        invokeActions: [
          { connectionId: 'pkg:notes', name: 'write', label: '记一笔' },
        ],
      }),
    )
    const md = serializeCreatePlanMarkdown(plan)
    assert.match(md, /provideActions: true/)
    assert.match(md, /invokeActions:/)
    const parsed = parseCreatePlanMarkdown(md)
    assert.equal(parsed.provideActions, true)
    assert.deepEqual(parsed.invokeActions, [
      { connectionId: 'pkg:notes', name: 'write', label: '记一笔' },
    ])
  })

  it('replaces a thin plans file when the empty starter meta is already usable', () => {
    const app = createEmptyApp('记花销')
    app.files['plans/1.md'] = '- [ ] 做出可玩的第一版\n'
    app.createPlan = {
      goal: '记花销',
      items: [
        { id: 'a', label: '记一笔', status: 'todo' },
        { id: 'b', label: '看合计', status: 'todo' },
      ],
      revision: 2,
      updatedAt: 2,
      executeRequestedAt: 9,
    }
    const next = syncUsablePlanOntoEmptyStarter(app)
    assert.match(next.files['plans/1.md'] || '', /记一笔/)
    assert.match(next.files['plans/1.md'] || '', /看合计/)
    assert.equal(next.createPlan?.executeRequestedAt, 9)
    assert.equal(hasUsableCreatePlan(next.createPlan), true)
    assert.equal(isEmptyStarterApp(next.files), true)
  })

  it('keeps editionRewritePending on the plan file', () => {
    const plan = applyCreatePlanUpdate(
      null,
      createPlanPatchFromToolArgs({ plan: ['加一笔', '看合计'], name: '记花销' }),
    )
    plan.editionRewritePending = true
    const md = serializeCreatePlanMarkdown(plan)
    assert.match(md, /^editionRewritePending: true$/m)
    const parsed = parseCreatePlanMarkdown(md)
    assert.equal(parsed.editionRewritePending, true)
    const cleared = serializeCreatePlanMarkdown({
      ...plan,
      editionRewritePending: undefined,
    })
    assert.doesNotMatch(cleared, /editionRewritePending/)
    assert.equal(parseCreatePlanMarkdown(cleared).editionRewritePending, undefined)
  })
})
