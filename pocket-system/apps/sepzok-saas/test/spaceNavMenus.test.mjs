import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { filterMenusForPhoneAdvertise } from '../lib/phoneModulePolicy.mjs'
import {
  TEMP_SESSIONS_MENU_ID,
  appendPlacementMenus,
  makeOpenViewActionId,
} from '../lib/spaceNavMenus.mjs'

describe('spaceNavMenus (phone attaches placements only)', () => {
  it('forwards data view + temp-session rows without inventing a second copy', () => {
    const fromData = [
      {
        id: TEMP_SESSIONS_MENU_ID,
        title: '临时会话',
        parent: null,
        actionId: null,
        sequence: 5,
      },
      {
        id: 'sv.views:space:s1',
        title: '视图',
        parent: null,
        actionId: null,
      },
      {
        id: 'sv.view:space:s1:kanban',
        title: 'kanban',
        parent: 'sv.views:space:s1',
        actionId: makeOpenViewActionId('kanban'),
      },
    ]
    const out = appendPlacementMenus(fromData, [])
    assert.equal(
      out.filter((m) => m.id === TEMP_SESSIONS_MENU_ID).length,
      1,
    )
    assert.ok(out.some((m) => m.id === 'sv.view:space:s1:kanban'))
  })

  it('appendPlacementMenus hangs chats under temp sessions without reinventing views', () => {
    const fromData = [
      {
        id: TEMP_SESSIONS_MENU_ID,
        title: '临时会话',
        parent: null,
        actionId: null,
        sequence: 5,
      },
      {
        id: 'sv.views:space:s1',
        title: '视图',
        parent: null,
        actionId: null,
      },
    ]
    const out = appendPlacementMenus(fromData, [
      {
        kind: 'chat',
        ref: 'sess-1',
        menuId: TEMP_SESSIONS_MENU_ID,
        title: '闲聊',
      },
    ])
    assert.ok(out.some((m) => m.id === 'sv.views:space:s1'))
    const chat = out.find((m) => m.id === 'sv.place:chat:sess-1')
    assert.ok(chat)
    assert.equal(chat.parent, TEMP_SESSIONS_MENU_ID)
    assert.match(String(chat.actionId), /^sv\.open_chat:/)
  })

  it('advertise keeps empty 临时会话 from data after prune', () => {
    const onlyTemp = [
      {
        id: TEMP_SESSIONS_MENU_ID,
        title: '临时会话',
        parent: null,
        actionId: null,
        sequence: 5,
      },
    ]
    const advertised = filterMenusForPhoneAdvertise(onlyTemp, new Map())
    assert.equal(advertised.length, 1)
    assert.equal(advertised[0].id, TEMP_SESSIONS_MENU_ID)
  })

  it('appendPlacementMenus is idempotent for the same placement ref', () => {
    const menus = [
      {
        id: TEMP_SESSIONS_MENU_ID,
        title: '临时会话',
        parent: null,
        actionId: null,
      },
    ]
    const placements = [
      { kind: 'chat', ref: 'a', menuId: TEMP_SESSIONS_MENU_ID, title: 'A' },
    ]
    const once = appendPlacementMenus(menus, placements)
    const twice = appendPlacementMenus(once, [
      { kind: 'chat', ref: 'a', menuId: TEMP_SESSIONS_MENU_ID, title: 'A' },
    ])
    assert.equal(
      twice.filter((m) => m.id === 'sv.place:chat:a').length,
      1,
    )
  })
})
