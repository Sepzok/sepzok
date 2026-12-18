import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildHomeInfoFacets,
  clampHomeInfoFacetIndex,
  defaultHomeInfoFacetIndex,
  wrapHomeInfoFacetIndex,
} from './homeInfoFacets.ts'

describe('homeInfoFacets', () => {
  it('builds notice + parked + linked + tips when all available', () => {
    assert.deepEqual(
      buildHomeInfoFacets({
        hideTips: false,
        hasParked: true,
        hasLinked: true,
        hasNotice: true,
      }),
      ['notice', 'parked', 'linked', 'tips'],
    )
  })

  it('omits tips when hideTips and keeps linked', () => {
    assert.deepEqual(
      buildHomeInfoFacets({
        hideTips: true,
        hasParked: false,
        hasLinked: true,
      }),
      ['linked'],
    )
  })

  it('defaults to notice before urgent parked', () => {
    const facets = buildHomeInfoFacets({
      hideTips: false,
      hasParked: true,
      hasLinked: true,
      hasNotice: true,
    })
    assert.equal(defaultHomeInfoFacetIndex(facets, true), 0)
    assert.equal(facets[0], 'notice')
  })

  it('defaults to urgent parked over linked when no notice', () => {
    const facets = buildHomeInfoFacets({
      hideTips: false,
      hasParked: true,
      hasLinked: true,
    })
    assert.equal(defaultHomeInfoFacetIndex(facets, true), 0)
    assert.equal(facets[0], 'parked')
  })

  it('defaults to linked when parked is not urgent', () => {
    const facets = buildHomeInfoFacets({
      hideTips: false,
      hasParked: true,
      hasLinked: true,
    })
    assert.equal(defaultHomeInfoFacetIndex(facets, false), 1)
    assert.equal(facets[1], 'linked')
  })

  it('clamps facet index', () => {
    assert.equal(clampHomeInfoFacetIndex(-1, 3), 0)
    assert.equal(clampHomeInfoFacetIndex(9, 3), 2)
    assert.equal(clampHomeInfoFacetIndex(1, 0), 0)
  })

  it('wraps facet index from head to tail', () => {
    assert.equal(wrapHomeInfoFacetIndex(3, 3), 0)
    assert.equal(wrapHomeInfoFacetIndex(-1, 3), 2)
    assert.equal(wrapHomeInfoFacetIndex(1, 0), 0)
    assert.equal(wrapHomeInfoFacetIndex(4, 1), 0)
    assert.equal(wrapHomeInfoFacetIndex(0, 0), 0)
  })
})
