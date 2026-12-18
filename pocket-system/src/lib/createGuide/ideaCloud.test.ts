import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  applyIdeaCloudPin,
  ideaCloudLabels,
  mixSeedForIdeaPins,
  sampleIdeaCloud,
} from './ideaCloud.ts'
import { parseDirectionMixSeed } from './directionTaxonomy/index.ts'

describe('ideaCloud', () => {
  it('samples catalog labels and does not invent a second random table', () => {
    const nodes = sampleIdeaCloud({ locale: 'zh-CN', salt: 11, count: 20 })
    assert.ok(nodes.length >= 8)
    const labels = ideaCloudLabels(nodes, 'zh-CN')
    assert.equal(labels.length, nodes.length)
    for (const row of labels) {
      assert.ok(row.length >= 2)
      assert.doesNotMatch(row, /偶像/)
    }
  })

  it('pins first tap as primary, later taps as helpers, tap again to drop', () => {
    const one = applyIdeaCloudPin('夜跑', { primary: null, helpers: [] })
    assert.deepEqual(one, { primary: '夜跑', helpers: [] })
    const two = applyIdeaCloudPin('发票', one)
    assert.deepEqual(two, { primary: '夜跑', helpers: ['发票'] })
    const dropHelper = applyIdeaCloudPin('发票', two)
    assert.deepEqual(dropHelper, { primary: '夜跑', helpers: [] })
    const dropPrimary = applyIdeaCloudPin('夜跑', two)
    assert.deepEqual(dropPrimary, { primary: '发票', helpers: [] })
  })

  it('builds a mix from pins and fills helpers from the cloud', () => {
    const cloud = ['夜跑', '发票', '阳台', '听写', '通勤']
    const unpinned = mixSeedForIdeaPins({
      primary: null,
      helpers: [],
      cloud,
      salt: 3,
    })
    const parsedFree = parseDirectionMixSeed(unpinned)
    assert.ok(parsedFree?.primary)
    assert.ok(cloud.includes(parsedFree!.primary))
    const pinned = mixSeedForIdeaPins({
      primary: '夜跑',
      helpers: ['发票'],
      cloud,
      salt: 4,
    })
    const parsed = parseDirectionMixSeed(pinned)
    assert.equal(parsed?.primary, '夜跑')
    assert.ok(parsed?.helpers.includes('发票'))
  })
})
