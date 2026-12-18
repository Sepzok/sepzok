import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it, beforeEach } from 'node:test'
import {
  consumeNeedAppForCreateError,
  requestCreateSeatFromMenu,
  resetCreateSeatRequestForTests,
  setCreateSeatMineOpener,
  subscribeCreateSeatRequest,
} from '../src/client/createSeatRequest.ts'
import {
  setCreateStudioGuestApi,
} from '../src/client/enterCreateStudio.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

describe('createSeatRequest need-app → scope list (source)', () => {
  it('SpaceHomeShell routes studio through requestCreateSeatFromMenu', () => {
    const shell = readFileSync(
      join(root, 'src/client/SpaceHomeShell.tsx'),
      'utf8',
    )
    assert.match(shell, /requestCreateSeatFromMenu/)
    assert.doesNotMatch(shell, /sepzok-space-home-surface-error/)
    assert.doesNotMatch(shell, /setSurfaceError/)
    assert.doesNotMatch(shell, /switchView\?\.\(SEPZOK_VIEW\.studio\)/)
  })

  it('SepzokScopeView consumes need-app error onto scope-action-error', () => {
    const view = readFileSync(
      join(root, 'src/client/SepzokScopeView.tsx'),
      'utf8',
    )
    assert.match(view, /consumeNeedAppForCreateError/)
    assert.match(view, /subscribeCreateSeatRequest/)
    assert.match(view, /sepzok-scope-action-error/)
    assert.match(view, /error\.needAppForCreate/)
  })

  it('apply wires create seat opener to activateFolder mine', () => {
    const index = readFileSync(join(root, 'src/client/index.tsx'), 'utf8')
    assert.match(index, /setCreateSeatMineOpener/)
    assert.match(
      index,
      /activateFolder\?\.\(LIGHT_APPS_PROJECT_ID,\s*MINE_FOLDER_ID\)/,
    )
  })
})

describe('createSeatRequest runtime', () => {
  beforeEach(() => {
    resetCreateSeatRequestForTests()
    setCreateStudioGuestApi(null)
  })

  it('no appId: opens mine and leaves consumable need-app error', () => {
    let opened = 0
    setCreateSeatMineOpener(() => {
      opened += 1
    })
    let notified = 0
    const unsub = subscribeCreateSeatRequest(() => {
      notified += 1
    })
    requestCreateSeatFromMenu(null)
    assert.equal(opened, 1)
    assert.equal(notified, 1)
    assert.equal(consumeNeedAppForCreateError(), true)
    assert.equal(consumeNeedAppForCreateError(), false)
    unsub()
  })

  it('with appId: setMainGuest and does not leave need-app error', () => {
    const guests = []
    setCreateStudioGuestApi({
      setMainGuest: (spec) => {
        guests.push(spec)
      },
      clearMainGuest: () => {},
      getMainGuest: () => (guests.length ? guests[guests.length - 1] : null),
      subscribeMainGuest: () => () => {},
    })
    let opened = 0
    setCreateSeatMineOpener(() => {
      opened += 1
    })
    requestCreateSeatFromMenu('app-demo')
    assert.equal(opened, 1)
    assert.equal(guests.length, 1)
    assert.match(String(guests[0].url), /pocket-dsh-studio=app-demo/)
    assert.equal(consumeNeedAppForCreateError(), false)
  })
})
