import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { editionFromFiles } from '../../../src/lib/openApp/edition/digest.ts'
import {
  commitEdition,
  type EditionStoreIo,
} from '../../../src/lib/openApp/edition/store.ts'
import { decideAlign, peerEditionFromPack } from '../web/edition/align.ts'
import {
  confirmMerge,
  holdPeerDiverge,
  loadPendingMergeView,
} from '../web/edition/peerResolve.ts'
import {
  buildThreeWayRows,
  materializeMergedFiles,
  unresolvedConflictPaths,
} from '../web/edition/threeWay.ts'

function memoryIo(): EditionStoreIo & { map: Map<string, string> } {
  const map = new Map<string, string>()
  return {
    map,
    get: (k) => map.get(k) ?? null,
    set: (k, v) => {
      map.set(k, v)
    },
  }
}

describe('decideAlign', () => {
  it('bootstraps when no local tip', () => {
    const io = memoryIo()
    const peer = editionFromFiles({
      files: { 'index.html': 'hi' },
      packageVersion: '1.0.0',
    })
    const d = decideAlign({
      packageKey: 'pkg.demo',
      peerEdition: peer,
      hasLocalApp: false,
      io,
    })
    assert.equal(d.kind, 'bootstrap')
  })

  it('fast-forwards when peer is descendant', () => {
    const io = memoryIo()
    const pk = 'pkg.ff'
    const base = editionFromFiles({
      files: { 'a.js': '1' },
      packageVersion: '1.0.0',
    })
    commitEdition(pk, base, io)
    const peer = editionFromFiles({
      files: { 'a.js': '2' },
      packageVersion: '1.0.1',
      parents: [base.digest],
    })
    const d = decideAlign({
      packageKey: pk,
      peerEdition: peer,
      hasLocalApp: true,
      io,
    })
    assert.equal(d.kind, 'fast_forward')
  })

  it('diverges when both sides changed from base', () => {
    const io = memoryIo()
    const pk = 'pkg.div'
    const base = editionFromFiles({
      files: { 'a.js': 'base', 'b.js': 'base' },
      packageVersion: '1.0.0',
    })
    commitEdition(pk, base, io)
    const ours = editionFromFiles({
      files: { 'a.js': 'ours', 'b.js': 'base' },
      packageVersion: '1.0.1',
      parents: [base.digest],
    })
    commitEdition(pk, ours, io)
    const peer = editionFromFiles({
      files: { 'a.js': 'base', 'b.js': 'theirs' },
      packageVersion: '1.0.1',
      parents: [base.digest],
    })
    const d = decideAlign({
      packageKey: pk,
      peerEdition: peer,
      hasLocalApp: true,
      io,
    })
    assert.equal(d.kind, 'diverge')
    if (d.kind === 'diverge') {
      assert.equal(d.baseDigest, base.digest)
    }
  })

  it('noop when digests match', () => {
    const io = memoryIo()
    const pk = 'pkg.noop'
    const tip = editionFromFiles({
      files: { 'index.html': 'same' },
      packageVersion: '1.0.0',
    })
    commitEdition(pk, tip, io)
    const d = decideAlign({
      packageKey: pk,
      peerEdition: tip,
      hasLocalApp: true,
      io,
    })
    assert.equal(d.kind, 'noop')
  })
})

describe('three-way and confirm', () => {
  it('classifies ours/theirs/conflict', () => {
    const base = editionFromFiles({
      files: { a: '1', b: '1', c: '1' },
      packageVersion: '1.0.0',
    })
    const ours = editionFromFiles({
      files: { a: '2', b: '1', c: '2' },
      packageVersion: '1.0.1',
      parents: [base.digest],
    })
    const theirs = editionFromFiles({
      files: { a: '1', b: '3', c: '9' },
      packageVersion: '1.0.1',
      parents: [base.digest],
    })
    const rows = buildThreeWayRows(base, ours, theirs)
    const byPath = Object.fromEntries(rows.map((r) => [r.path, r.status]))
    assert.equal(byPath.a, 'ours')
    assert.equal(byPath.b, 'theirs')
    assert.equal(byPath.c, 'conflict')
    assert.deepEqual(unresolvedConflictPaths(rows), ['c'])
  })

  it('confirmMerge ours clears pending; mixed requires choices', () => {
    const io = memoryIo()
    const pk = 'pkg.merge'
    const base = editionFromFiles({
      files: { a: '1', c: '1' },
      packageVersion: '1.0.0',
    })
    const ours = editionFromFiles({
      files: { a: '2', c: '2' },
      packageVersion: '1.0.1',
      parents: [base.digest],
    })
    commitEdition(pk, base, io)
    commitEdition(pk, ours, io)
    const peer = editionFromFiles({
      files: { a: '1', c: '9' },
      packageVersion: '1.0.1',
      parents: [base.digest],
    })
    holdPeerDiverge({
      packageKey: pk,
      peerOrigin: 'http://peer',
      peerEdition: peer,
      baseDigest: base.digest,
      io,
    })
    const view = loadPendingMergeView(pk, ours.files, ours.packageVersion, io)
    assert.ok(view)
    assert.ok(view!.unresolvedConflicts.includes('c'))
    const blocked = confirmMerge({
      packageKey: pk,
      view: view!,
      mode: 'mixed',
      choices: {},
      io,
    })
    assert.equal('error' in blocked && blocked.error, 'unresolved_conflicts')
    const ok = confirmMerge({
      packageKey: pk,
      view: view!,
      mode: 'mixed',
      choices: { c: { kind: 'theirs' } },
      io,
    })
    assert.ok(!('error' in ok))
    if (!('error' in ok)) {
      assert.equal(ok.files.c, '9')
      assert.equal(ok.files.a, '2')
      assert.equal(ok.edition.parents.length, 2)
      assert.equal(ok.packageVersion, '1.0.2')
    }
    assert.equal(loadPendingMergeView(pk, ok && !('error' in ok) ? ok.files : {}, '1.0.2', io), null)
  })

  it('materializeMergedFiles returns null without conflict choice', () => {
    const rows = buildThreeWayRows(
      editionFromFiles({ files: { x: '0' }, packageVersion: '1.0.0' }),
      editionFromFiles({ files: { x: '1' }, packageVersion: '1.0.1' }),
      editionFromFiles({ files: { x: '2' }, packageVersion: '1.0.1' }),
    )
    assert.equal(materializeMergedFiles(rows, {}), null)
    assert.deepEqual(materializeMergedFiles(rows, { x: { kind: 'ours' } }), {
      x: '1',
    })
  })
})

describe('peerEditionFromPack', () => {
  it('computes digest from files', () => {
    const ed = peerEditionFromPack({
      files: { 'main.js': 'ok' },
      packageVersion: '2.0.0',
      annex: { content_digest: 'deadbeef' },
    })
    assert.notEqual(ed.digest, 'deadbeef')
    assert.equal(ed.packageVersion, '2.0.0')
  })
})
