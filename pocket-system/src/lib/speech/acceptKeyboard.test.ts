import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  appAcceptsKeyboard,
  isKeyboardClaimed,
  keyboardDocumentSourceChanged,
  listKeyboardEligibleApps,
  mergeKeyboardSettingsRows,
  normalizeAcceptKeyboard,
  normalizeAcceptKeyboardArg,
} from './acceptKeyboard.ts'
import type { PocketApp } from '../../types.ts'

function app(partial: Partial<PocketApp> & { id: string; name: string }): PocketApp {
  return {
    description: '',
    files: { 'index.html': '<html></html>' },
    entry: 'index.html',
    messages: [],
    createdAt: 1,
    updatedAt: 1,
    ...partial,
  }
}

describe('normalizeAcceptKeyboard', () => {
  it('keeps only boolean true', () => {
    assert.equal(normalizeAcceptKeyboard(true), true)
    assert.equal(normalizeAcceptKeyboard(false), undefined)
    assert.equal(normalizeAcceptKeyboard(null), undefined)
    assert.equal(normalizeAcceptKeyboard({}), undefined)
    assert.equal(normalizeAcceptKeyboard('true'), undefined)
  })

  it('set_meta arg accepts true and rejects other values', () => {
    assert.equal(normalizeAcceptKeyboardArg(true), true)
    assert.throws(() => normalizeAcceptKeyboardArg(false), /acceptKeyboard/)
    assert.throws(() => normalizeAcceptKeyboardArg({}), /acceptKeyboard/)
  })
})

describe('appAcceptsKeyboard', () => {
  it('requires the flag and skips archived apps', () => {
    assert.equal(appAcceptsKeyboard({ acceptKeyboard: true }), true)
    assert.equal(appAcceptsKeyboard({}), false)
    assert.equal(
      appAcceptsKeyboard({ acceptKeyboard: true, archivedAt: 9 }),
      false,
    )
  })
})

describe('mergeKeyboardSettingsRows', () => {
  it('keeps claimed apps without meta and lists eligible unclaimed apps', () => {
    const rows = mergeKeyboardSettingsRows({
      claimed: [
        { appId: 'legacy', title: '旧占用' },
        { appId: 'live', title: '快照名' },
      ],
      eligible: [
        { id: 'live', name: '现名' },
        { id: 'fresh', name: '新键盘' },
      ],
    })
    assert.deepEqual(rows, [
      { appId: 'legacy', title: '旧占用', claimed: true },
      { appId: 'live', title: '现名', claimed: true },
      { appId: 'fresh', title: '新键盘', claimed: false },
    ])
  })

  it('does not auto-claim eligible apps', () => {
    const rows = mergeKeyboardSettingsRows({
      claimed: [],
      eligible: [{ id: 'a', name: 'A' }],
    })
    assert.equal(rows[0]?.claimed, false)
  })
})

describe('listKeyboardEligibleApps', () => {
  it('filters archived and undeclared apps', () => {
    const got = listKeyboardEligibleApps([
      app({ id: 'a', name: 'A', acceptKeyboard: true }),
      app({ id: 'b', name: 'B' }),
      app({ id: 'c', name: 'C', acceptKeyboard: true, archivedAt: 2 }),
    ])
    assert.deepEqual(
      got.map((row) => row.id),
      ['a'],
    )
  })
})

describe('keyboardDocumentSourceChanged', () => {
  it('ignores usage-only writes and flags file or entry changes', () => {
    const files = { 'index.html': '<html></html>' }
    assert.equal(
      keyboardDocumentSourceChanged({ files, entry: 'index.html' }, { files, entry: 'index.html' }),
      false,
    )
    assert.equal(
      keyboardDocumentSourceChanged(
        { files, entry: 'index.html' },
        { files: { 'index.html': '<html>2</html>' }, entry: 'index.html' },
      ),
      true,
    )
    assert.equal(
      keyboardDocumentSourceChanged(
        { files, entry: 'index.html' },
        { files, entry: 'main.html' },
      ),
      true,
    )
  })
})

describe('isKeyboardClaimed', () => {
  it('matches a claimed app id', () => {
    assert.equal(isKeyboardClaimed([{ appId: 'kb', title: 'Kb' }], 'kb'), true)
    assert.equal(isKeyboardClaimed([{ appId: 'kb', title: 'Kb' }], 'other'), false)
    assert.equal(isKeyboardClaimed([], 'kb'), false)
  })
})
