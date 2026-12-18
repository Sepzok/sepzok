import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  getActiveCloudCapabilityProvider,
  getCloudCapabilityProvider,
  listCloudCapabilityProviders,
  sepzokOfficialProvider,
} from './index.ts'

describe('CloudCapabilityProvider registry', () => {
  it('registers sepzok-official with an empty capability list', () => {
    const p = getActiveCloudCapabilityProvider()
    assert.equal(p.id, 'sepzok-official')
    assert.deepEqual([...p.capabilities], [])
    assert.equal(getCloudCapabilityProvider('sepzok-official')?.id, 'sepzok-official')
    assert.ok(listCloudCapabilityProviders().some((x) => x.id === sepzokOfficialProvider.id))
  })
})
