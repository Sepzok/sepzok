import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { DIRECTION_NODES } from './catalog.data.ts'
import {
  clearDirectionSessionExpansions,
  DIRECTION_TAXONOMY_VERSION,
  directionNodeCount,
  directionTreeForLabel,
  directionTreesForLabel,
  DOMAIN_TO_DIRECTION,
  expandDirectionNode,
  getDirectionNode,
  isMedicalDirectionLabel,
  listDirectionNodes,
  parseDirectionMixSeed,
  sampleDirectionMixSeeds,
  pickWeightedDirection,
  sampleDirectionNodes,
  sampleDirectionParts,
} from './index.ts'
import { directionNodeWeight, mulberry32, weightedPick } from './directionWeights.ts'

const medicalSampleRe = /医院|诊所|挂号|候诊|看病|体检|急诊/

function collectDescendants(parentId: string, depth: number): { labelZh: string }[] {
  const kids = listDirectionNodes({ parentId, limit: 200 }).nodes
  if (!kids.length) return []
  if (kids[0]!.depth === depth) return kids
  return kids.flatMap((n) => collectDescendants(n.id, depth))
}

describe('directionTaxonomy', () => {
  it('ships sibling L0 app|game; L4 stays category words not idea phrases', () => {
    assert.ok(directionNodeCount() >= 700)
    assert.equal(DIRECTION_TAXONOMY_VERSION, 10)
    const roots = listDirectionNodes({})
    assert.equal(roots.parent, null)
    assert.deepEqual(
      roots.nodes.map((n) => n.labelZh).sort(),
      ['应用', '游戏'],
    )
    assert.ok(roots.nodes.every((n) => n.depth === 0))
    assert.ok(roots.nodes.some((n) => n.tree === 'app'))
    assert.ok(roots.nodes.some((n) => n.tree === 'game'))
    const compoundRe =
      /^(今日|本周|出差|睡前|通勤|周末|短局|双人|限时|无尽|本地|合租|办公室).+/
    const ideaPhraseRe =
      /今日三件|优先级矩阵|火候便签|签证材料照|双人触感|今日待办|通勤待办|会后跟进|等待他人|延期抽屉/
    const shellRe = /变体甲|变体乙|极简版|进阶版|主题周|夜间模式向|单手向|横屏向|短局向|本机离线向/
    const l4 = roots.nodes.flatMap((n) => collectDescendants(n.id, 4))
    assert.ok(l4.length >= 400)
    for (const node of l4) {
      assert.ok(node.labelZh.length >= 1 && node.labelZh.length <= 6, node.labelZh)
      assert.equal(compoundRe.test(node.labelZh), false, node.labelZh)
      assert.equal(ideaPhraseRe.test(node.labelZh), false, node.labelZh)
      assert.equal(shellRe.test(node.labelZh), false, node.labelZh)
    }
    // Every terminal hangs at L4 (short branches demoted, L5+ promoted in catalog).
    for (const root of roots.nodes) {
      const stack = listDirectionNodes({ parentId: root.id, limit: 200 }).nodes.slice()
      while (stack.length) {
        const n = stack.pop()!
        const kids = listDirectionNodes({ parentId: n.id, limit: 200 }).nodes
        if (!kids.length) assert.equal(n.depth, 4, n.labelZh)
        else {
          assert.ok(n.depth < 4, n.labelZh)
          stack.push(...kids)
        }
      }
    }
    const parts = sampleDirectionParts({ locale: 'zh-CN', count: 24, salt: 11 })
    assert.equal(parts.some((p) => shellRe.test(p)), false)
    assert.equal(parts.some((p) => ideaPhraseRe.test(p)), false)
    assert.ok(parts.every((p) => p.length <= 6))
  })

  it('does not nest game under app', () => {
    const appRoot = listDirectionNodes({}).nodes.find((n) => n.tree === 'app')!
    const kids = listDirectionNodes({ parentId: appRoot.id })
    assert.ok(kids.nodes.every((n) => n.tree === 'app'))
    assert.ok(kids.nodes.every((n) => n.labelZh !== '游戏'))
  })

  it('maps UI games domain to game tree, tools to app', () => {
    assert.equal(DOMAIN_TO_DIRECTION.games?.tree, 'game')
    assert.equal(DOMAIN_TO_DIRECTION.tools?.tree, 'app')
  })

  it('label tree lookup: unique vs ambiguous (机关 on both trees)', () => {
    assert.equal(directionTreeForLabel('连锁'), 'game')
    assert.equal(directionTreeForLabel('倒数'), 'app')
    assert.equal(directionTreeForLabel('机关'), null)
    assert.deepEqual(directionTreesForLabel('机关').sort(), ['app', 'game'])
  })

  it('renames 乙女 to 恋爱线; medical clinic words are not default catalog', () => {
    const allZh = new Set(
      (DIRECTION_NODES as { labelZh: string }[]).map((n) => n.labelZh),
    )
    assert.equal(allZh.has('乙女'), false)
    assert.equal(allZh.has('恋爱线'), true)
    assert.equal(allZh.has('医院'), false)
    assert.equal(allZh.has('候诊'), false)
    assert.equal(allZh.has('挂号'), false)
    assert.equal(allZh.has('医疗'), false)
    assert.equal(allZh.has('就医'), false)
    assert.equal(
      (DIRECTION_NODES as { labelZh: string; labelEn: string }[]).some(
        (n) =>
          isMedicalDirectionLabel(n.labelZh) ||
          isMedicalDirectionLabel(n.labelEn),
      ),
      false,
    )
    const parts = sampleDirectionParts({ locale: 'zh-CN', count: 40, salt: 7 })
    assert.equal(parts.some((p) => isMedicalDirectionLabel(p)), false)
  })

  it('samples direction labels without six-class feeling stock', () => {
    const parts = sampleDirectionParts({
      locale: 'zh-CN',
      count: 20,
      salt: 42,
      treeBias: 'either',
    })
    assert.equal(parts.length, 20)
    assert.ok(new Set(parts).size === 20)
    const banned = ['怕忘', '焦虑', '紧迫', '安心', '候诊']
    for (const word of banned) {
      assert.equal(parts.includes(word), false)
    }
  })

  it('respects game tree bias', () => {
    const parts = sampleDirectionParts({
      locale: 'zh-CN',
      count: 12,
      salt: 7,
      treeBias: 'game',
      categoryIds: ['games'],
    })
    assert.ok(parts.length >= 8)
  })

  it('builds primary-plus-helper mix seeds; helpers may cross L1', () => {
    const parts = ['剩菜', '数独', '浇水', '翻牌', '优先级']
    const mixes = sampleDirectionMixSeeds(parts, 6, 3)
    assert.ok(mixes.length >= 2)
    for (const mix of mixes) {
      const seed = parseDirectionMixSeed(mix)
      assert.ok(seed)
      assert.equal(parts.includes(seed.primary), true)
      assert.ok(seed.helpers.length <= 3)
      assert.ok(seed.helpers.length >= Math.min(2, parts.length - 1))
      assert.equal(mix, `${seed.primary}${seed.helpers.length ? `+${seed.helpers.join('+')}` : ''}`)
    }
    const catalog = sampleDirectionNodes({ count: 24, salt: 11 })
    const catalogMixes = sampleDirectionMixSeeds(
      catalog.map((n) => n.labelZh),
      8,
      11,
    )
    const l1Of = (label: string): string => {
      const node = catalog.find((n) => n.labelZh === label)
      if (!node) return `label:${label}`
      let cur: typeof node | undefined = node
      while (cur) {
        if (cur.depth === 1) return cur.id
        cur = cur.parentId ? getDirectionNode(cur.parentId) : undefined
      }
      return node.id
    }
    assert.ok(
      catalogMixes.some((mix) => {
        const seed = parseDirectionMixSeed(mix)
        if (!seed?.helpers.length) return false
        const p = l1Of(seed.primary)
        return seed.helpers.some((h) => l1Of(h) !== p)
      }),
    )
    assert.deepEqual(sampleDirectionMixSeeds(['只主'], 3, 0), ['只主'])
    assert.deepEqual(parseDirectionMixSeed('Inbox+Next'), {
      primary: 'Inbox',
      helpers: ['Next'],
    })
    assert.deepEqual(parseDirectionMixSeed('Left x Right'), {
      primary: 'Left',
      helpers: ['Right'],
    })
    assert.deepEqual(parseDirectionMixSeed('主：剩菜｜辅：数独、浇水'), {
      primary: '剩菜',
      helpers: ['数独', '浇水'],
    })
  })

  it('expands session-only L5 under a leaf parent', () => {
    clearDirectionSessionExpansions()
    const appRoot = listDirectionNodes({}).nodes.find((n) => n.tree === 'app')!
    const l1 = listDirectionNodes({ parentId: appRoot.id }).nodes[0]!
    const l2 = listDirectionNodes({ parentId: l1.id }).nodes[0]!
    const l3 = listDirectionNodes({ parentId: l2.id }).nodes[0]!
    const expanded = expandDirectionNode({
      parentId: l3.id,
      labels: ['当次试验叶甲', '当次试验叶乙'],
    })
    assert.equal(expanded.ephemeral, true)
    assert.ok(expanded.nodes.some((n) => n.labelZh === '当次试验叶甲'))
    assert.ok(expanded.nodes.every((n) => n.depth === l3.depth + 1))
    clearDirectionSessionExpansions()
  })

  it('covers knowledge-skill directions without school-grade labels', () => {
    const labels = new Set(
      listDirectionNodes({}).nodes.flatMap((n) =>
        [3, 4].flatMap((depth) => collectDescendants(n.id, depth).map((row) => row.labelZh)),
      ),
    )
    for (const word of [
      '精读',
      '力学',
      '方程',
      '文言',
      '间隔',
      '执照',
      '里程碑',
      '请假',
      '采集',
      '百科',
      '小说',
      '诗歌',
      '散文',
      '名著',
      '舞蹈',
    ]) {
      assert.equal(labels.has(word), true, word)
    }
    for (const word of ['短码', '出示', 'HUD']) {
      assert.equal(
        listDirectionNodes({}).nodes.some((n) =>
          collectDescendants(n.id, 4).some((row) => row.labelZh === word),
        ),
        true,
        word,
      )
    }
    const l1 = new Set(
      listDirectionNodes({}).nodes.flatMap((n) =>
        collectDescendants(n.id, 1).map((row) => row.labelZh),
      ),
    )
    for (const word of ['生存建造', '模拟生活', '物理解谜']) {
      assert.equal(l1.has(word), true, word)
    }
    const allDepths = new Set(
      [1, 2, 3, 4].flatMap((depth) =>
        listDirectionNodes({}).nodes.flatMap((n) =>
          collectDescendants(n.id, depth).map((row) => row.labelZh),
        ),
      ),
    )
    assert.equal(allDepths.has('文字冒险'), true, '文字冒险')
    const l2 = new Set(
      listDirectionNodes({}).nodes.flatMap((n) =>
        collectDescendants(n.id, 2).map((row) => row.labelZh),
      ),
    )
    for (const word of ['方法', '语言', '数理', '自然', '项目', '纸笔']) {
      assert.equal(l2.has(word), true, word)
    }
    const schoolish =
      /^(一年级|二年级|三年级|六年级|七年级|高一|高二|高三|学前|小学|初中|高中|学段|中考|高考|考研|语文|四六级)$/
    const appRoot = listDirectionNodes({}).nodes.find((n) => n.tree === 'app')
    assert.ok(appRoot)
    const learnRoot = listDirectionNodes({ parentId: appRoot.id, limit: 200 }).nodes.find(
      (n) => n.labelZh === '学习',
    )
    assert.ok(learnRoot)
    const learnLabels = [2, 3, 4].flatMap((depth) =>
      collectDescendants(learnRoot!.id, depth).map((row) => row.labelZh),
    )
    assert.ok(learnLabels.length > 20)
    for (const word of learnLabels) {
      assert.equal(schoolish.test(word), false, word)
    }
  })

  it('samples L0 then L1 equally so bushy 学习 does not flood the mix', () => {
    const picked = []
    for (let salt = 0; salt < 40; salt++) {
      picked.push(
        ...sampleDirectionNodes({ locale: 'zh-CN', count: 20, salt, treeBias: 'either' }),
      )
    }
    assert.ok(picked.length >= 700)
    let app = 0
    let game = 0
    const appL1: Record<string, number> = { 学习: 0, 工具: 0, 办公: 0, 生活: 0 }
    for (const node of picked) {
      if (node.tree === 'app') app += 1
      else game += 1
      let cur = node
      let l1 = node
      while (cur.parentId) {
        const parent = getDirectionNode(cur.parentId)
        if (!parent) break
        if (parent.depth === 1) l1 = parent
        cur = parent
      }
      if (l1.tree === 'app' && l1.labelZh in appL1) {
        appL1[l1.labelZh] += 1
      }
    }
    const n = picked.length
    assert.ok(app / n > 0.35, `app=${app} game=${game}`)
    assert.ok(game / n > 0.35, `app=${app} game=${game}`)
    assert.ok(appL1.学习 > 8 && appL1.工具 > 8, JSON.stringify(appL1))
    const ratio = appL1.学习 / appL1.工具
    assert.ok(ratio > 1 / 3 && ratio < 3, `learn/tools=${ratio} ${JSON.stringify(appL1)}`)
    assert.ok(appL1.办公 > 8 && appL1.生活 > 8, JSON.stringify(appL1))
  })

  it('ships English labels without CJK; L0 is App/Game', () => {
    const roots = listDirectionNodes({ locale: 'en' })
    assert.deepEqual(
      roots.nodes.map((n) => n.labelEn).sort(),
      ['App', 'Game'],
    )
    const cjk = /[\u4e00-\u9fff]/
    const stack = [...roots.nodes]
    let n = 0
    while (stack.length) {
      const node = stack.pop()!
      n += 1
      assert.ok(node.labelEn.trim(), node.labelZh)
      assert.equal(cjk.test(node.labelEn), false, `${node.labelZh} → ${node.labelEn}`)
      stack.push(...listDirectionNodes({ parentId: node.id, limit: 200 }).nodes)
    }
    assert.equal(n, directionNodeCount())
    const parts = sampleDirectionParts({ locale: 'en', count: 24, salt: 11 })
    assert.ok(parts.every((p) => p && !cjk.test(p)))
    const lookbacks: { labelZh: string; labelEn: string }[] = []
    const walk = [...listDirectionNodes({}).nodes]
    while (walk.length) {
      const node = walk.pop()!
      if (node.labelZh === '回看') lookbacks.push(node)
      walk.push(...listDirectionNodes({ parentId: node.id, limit: 200 }).nodes)
    }
    assert.ok(lookbacks.length >= 1)
    assert.ok(lookbacks.every((row) => row.labelEn === 'Review'))
  })

  it('weights L1 and nodes when sampling depth-4 leaves', () => {
    let lifeTools = 0
    let infoCreative = 0
    let lifeL1 = 0
    let learnL1 = 0
    const salts = 2000
    for (let salt = 0; salt < salts; salt++) {
      const nodes = sampleDirectionNodes({
        locale: 'zh-CN',
        count: 1,
        minDepth: 4,
        maxDepth: 4,
        salt,
        treeBias: 'utility',
      })
      assert.ok(nodes.length >= 1)
      const node = nodes[0]!
      assert.equal(medicalSampleRe.test(node.labelZh), false)

      let cur: typeof node | undefined = node
      let l1: typeof node | undefined
      while (cur) {
        if (cur.depth === 1) l1 = cur
        cur = cur.parentId ? getDirectionNode(cur.parentId) : undefined
      }
      assert.ok(l1)
      if (l1!.labelZh === '生活' || l1!.labelZh === '工具') lifeTools += 1
      if (l1!.labelZh === '资讯' || l1!.labelZh === '创意') infoCreative += 1
      if (l1!.labelZh === '生活') lifeL1 += 1
      if (l1!.labelZh === '学习') learnL1 += 1
    }

    assert.ok(lifeTools > infoCreative * 1.5, `life+tools=${lifeTools} info+creative=${infoCreative}`)
    assert.ok(lifeL1 > learnL1, `生活 L1=${lifeL1} 学习 L1=${learnL1}`)

    let trip = 0
    let wake = 0
    for (let salt = 0; salt < 4000; salt++) {
      const picked = weightedPick(
        [
          { zh: '出门', w: directionNodeWeight('出门') },
          { zh: '起床', w: directionNodeWeight('起床') },
        ],
        (row) => row.w,
        mulberry32(salt + 9000),
      )
      if (picked?.zh === '出门') trip += 1
      else wake += 1
    }
    assert.ok(trip > wake, `出门=${trip} 起床=${wake}`)
  })

  it('pickWeightedDirection honors excludeLabels and medical ban', () => {
    const bannedZh = '剩菜'
    let picked: ReturnType<typeof pickWeightedDirection>
    for (let salt = 0; salt < 400; salt++) {
      picked = pickWeightedDirection({
        locale: 'zh-CN',
        salt,
        excludeLabels: [bannedZh, 'Leftovers'],
        treeBias: 'utility',
      })
      if (!picked) continue
      assert.notEqual(picked.labelZh.toLowerCase(), bannedZh)
      assert.notEqual(picked.label.toLowerCase(), 'leftovers')
      assert.equal(/医院|诊所|挂号|候诊|看病|体检|急诊/.test(picked.labelZh), false)
      assert.equal(/医院|诊所|挂号|候诊|看病|体检|急诊/.test(picked.label), false)
      return
    }
    assert.fail('expected a pick within salt budget')
  })

  it('default sampling omits medical labels when allowMedical is omitted', () => {
    for (let salt = 0; salt < 80; salt++) {
      const parts = sampleDirectionParts({
        locale: 'zh-CN',
        count: 12,
        salt: salt + 500,
        treeBias: 'either',
      })
      for (const part of parts) {
        assert.equal(medicalSampleRe.test(part), false, part)
      }
    }
  })
})
