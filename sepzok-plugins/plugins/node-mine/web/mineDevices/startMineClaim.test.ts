import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, it } from 'node:test'
import {
  listMineCircleDevices,
  listPendingMineJoins,
  proposeMineJoin,
  ensureLocalMineDevice,
} from './index.ts'
import '../../../../src/lib/replicaBridge.install.test.ts'

const here = dirname(fileURLToPath(import.meta.url))
const src = readFileSync(join(here, 'startMineClaim.ts'), 'utf8')

const mem = new Map<string, string>()

beforeEach(() => {
  mem.clear()
  const g = globalThis as unknown as {
    localStorage: {
      getItem: (k: string) => string | null
      setItem: (k: string, v: string) => void
      removeItem: (k: string) => void
    }
  }
  g.localStorage = {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => {
      mem.set(k, v)
    },
    removeItem: (k) => {
      mem.delete(k)
    },
  }
})

describe('startMineClaimRequest contract', () => {
  it('source only proposes + requests; never confirms join alone', () => {
    assert.match(src, /proposeMineJoin/)
    assert.match(src, /requestMineClaim/)
    assert.match(src, /fetchReplicaStatus/)
    assert.match(src, /prepareOfficialHostedClaim/)
    assert.match(src, /async function startMineClaimRequest/)
    assert.doesNotMatch(src, /confirmMineJoin/)
    assert.doesNotMatch(src, /joinMineDevice/)
    assert.doesNotMatch(src, /setMinePeerOrigin/)
  })

  it('pending propose stays out of mine circle list', () => {
    ensureLocalMineDevice('本机')
    proposeMineJoin({
      deviceId: 'peer-b',
      suggestedName: '书房电脑',
      origin: 'http://192.168.1.2:8765',
    })
    assert.equal(listPendingMineJoins().length, 1)
    assert.equal(
      listMineCircleDevices().some((d) => d.deviceId === 'peer-b'),
      false,
    )
  })
})
