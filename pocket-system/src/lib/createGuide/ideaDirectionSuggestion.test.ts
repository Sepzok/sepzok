import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { FINISH_NEXT_STEP_DISPLAY_EN } from '../agent/tools/finishNextSteps.ts'
import { DIRECTION_NODES } from './directionTaxonomy/catalog.data.ts'
import {
  adoptLegacyDirectionOffer,
  directionChipFits,
  directionChipLabel,
  directionOfferLabel,
  legacyDirectionLabel,
  nextStepsWithoutLegacyDirection,
} from './ideaDirectionSuggestion.ts'

describe('ideaDirectionSuggestion', () => {
  it('builds a chip that names the idea', () => {
    assert.equal(directionChipLabel('zh-CN', '露营'), '把“露营”主题融入创意')
    assert.equal(directionChipLabel('en', 'Camping'), 'Put Camping into the idea')
    assert.equal(directionChipLabel('zh-CN', '  '), '')
  })

  it('does not treat the chip sentence or the old 加上 phrase as a saved offer', () => {
    assert.equal(legacyDirectionLabel('把“露营”主题融入创意'), null)
    assert.equal(legacyDirectionLabel('加上露营'), null)
    assert.equal(legacyDirectionLabel('Add Camping to the idea'), null)
    assert.equal(legacyDirectionLabel('Put Camping into the idea'), null)
    assert.equal(legacyDirectionLabel('Add hiking'), null)
    assert.equal(legacyDirectionLabel('Toward hiking'), null)
    assert.equal(legacyDirectionLabel('往不是词方向改'), null)
  })

  it('reads a saved 往…方向改 / Toward chip only when the word is in the catalog', () => {
    assert.equal(legacyDirectionLabel('往露营方向改'), '露营')
    assert.equal(legacyDirectionLabel('Toward Camping'), 'Camping')
    assert.equal(directionOfferLabel({ nextSteps: ['往露营方向改', '换配色'] }), '露营')
    assert.equal(
      directionOfferLabel({ directionOffer: '通勤', nextSteps: ['往露营方向改'] }),
      '通勤',
    )
  })

  it('adoptLegacyDirectionOffer moves the word off the chip sentence', () => {
    const adopted = adoptLegacyDirectionOffer({
      directionOffer: undefined,
      nextSteps: ['往露营方向改', '换配色'],
    })
    assert.equal(adopted?.directionOffer, '露营')
    assert.deepEqual(adopted?.nextSteps, ['换配色'])
    assert.equal(
      adoptLegacyDirectionOffer({ nextSteps: ['换配色'] }),
      null,
    )
    assert.deepEqual(nextStepsWithoutLegacyDirection(['往露营方向改', '换配色']), [
      '换配色',
    ])
  })

  it('every catalog label fits on the chip line', () => {
    for (const node of DIRECTION_NODES as { labelZh: string; labelEn: string }[]) {
      assert.equal(directionChipFits('zh-CN', node.labelZh), true, node.labelZh)
      assert.equal(directionChipFits('en', node.labelEn), true, node.labelEn)
    }
    const longest = 'Emergency contacts'
    assert.ok(directionChipLabel('en', longest).length <= FINISH_NEXT_STEP_DISPLAY_EN)
    assert.equal(directionChipFits('zh-CN', ''), false)
  })
})
