import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  pointsForModelUsage,
  pointsLaneFromTransport,
  pointsPerLlmTokenForModel,
} from './points.ts'

describe('pointsPerLlmTokenForModel', () => {
  it('bills Flash at 1 and Pro at 4; aliases follow Flash', () => {
    assert.equal(pointsPerLlmTokenForModel('deepseek-flash'), 1)
    assert.equal(pointsPerLlmTokenForModel('deepseek-v4-flash'), 1)
    assert.equal(pointsPerLlmTokenForModel('deepseek-chat'), 1)
    assert.equal(pointsPerLlmTokenForModel('deepseek-v4-pro'), 4)
    assert.equal(pointsPerLlmTokenForModel('hunyuan-turbos'), 1)
  })
})

describe('pointsForModelUsage', () => {
  it('floors Flash 1:1 and Pro 4:1', () => {
    assert.equal(pointsForModelUsage(40, 'deepseek-flash'), 40)
    assert.equal(pointsForModelUsage(40, 'deepseek-v4-pro'), 160)
    assert.equal(pointsForModelUsage(0, 'deepseek-flash'), 0)
  })
})

describe('pointsLaneFromTransport', () => {
  it('splits official and BYOK; on-device has no lane', () => {
    assert.equal(pointsLaneFromTransport('pocket_proxy'), 'official')
    assert.equal(pointsLaneFromTransport('byok'), 'byok')
    assert.equal(pointsLaneFromTransport('ondevice'), null)
    assert.equal(pointsLaneFromTransport(undefined), null)
  })
})
