import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { fuseIdeaDirections } from './ideaFusion.ts'

describe('fuseIdeaDirections', () => {
  it('judge mode returns skip when model says fuse false', async () => {
    const out = await fuseIdeaDirections({
      locale: 'zh-CN',
      title: '清单',
      goal: '记要买的东西',
      secondaries: ['露营'],
      mode: 'judge',
      complete: async () => JSON.stringify({ fuse: false }),
    })
    assert.equal(out.ok, false)
    if (!out.ok) assert.equal(out.reason, 'skip')
  })

  it('judge mode skips when the rewrite contains none of the offered labels', async () => {
    const out = await fuseIdeaDirections({
      locale: 'zh-CN',
      title: '清单',
      goal: '记要买的东西',
      secondaries: ['露营', '徒步'],
      mode: 'judge',
      complete: async () =>
        JSON.stringify({
          fuse: true,
          title: '周末采购清单',
          goal: '把要买的东西按店归好',
          gain: '按店归类比平铺清单更好用',
        }),
    })
    assert.equal(out.ok, false)
    if (!out.ok) assert.equal(out.reason, 'skip')
  })

  it('judge mode skips a label that was already in the idea', async () => {
    const out = await fuseIdeaDirections({
      locale: 'zh-CN',
      title: '露营清单',
      goal: '记要买的东西',
      secondaries: ['露营'],
      mode: 'judge',
      complete: async () =>
        JSON.stringify({
          fuse: true,
          title: '露营清单',
          goal: '记要买的东西',
          gain: '还是按店归类更好',
        }),
    })
    assert.equal(out.ok, false)
    if (!out.ok) assert.equal(out.reason, 'skip')
  })

  it('required mode fails when a secondary label is missing', async () => {
    const out = await fuseIdeaDirections({
      locale: 'zh-CN',
      title: '露营清单',
      goal: '出门前列装备',
      secondaries: ['露营', '徒步'],
      mode: 'required',
      complete: async () =>
        JSON.stringify({ title: '露营清单', goal: '出门前列装备和露营用具' }),
    })
    assert.equal(out.ok, false)
    if (!out.ok) assert.equal(out.reason, 'incomplete')
  })

  it('required mode succeeds when every label appears verbatim', async () => {
    const out = await fuseIdeaDirections({
      locale: 'zh-CN',
      title: '徒步露营清单',
      goal: '徒步前把露营装备勾好',
      secondaries: ['露营', '徒步'],
      mode: 'required',
      complete: async () =>
        JSON.stringify({
          title: '徒步露营清单',
          goal: '徒步前把露营装备勾好',
        }),
    })
    assert.equal(out.ok, true)
    if (out.ok) {
      assert.equal(out.title, '徒步露营清单')
      assert.match(out.goal, /露营/)
      assert.match(out.goal, /徒步/)
    }
  })
})