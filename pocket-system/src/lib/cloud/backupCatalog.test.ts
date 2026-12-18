import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  catalogFromBackupDoc,
  defaultBackupSelection,
  filterBackupDoc,
} from './backupCatalog.ts'

describe('backupCatalog', () => {
  it('defaults to every item selected and can drop one app', () => {
    const doc = {
      apps: [
        { localAppId: 'sepzok-ledger', package: { app: { name: '记账', id: 'sepzok-ledger' } } },
        { localAppId: 'notes', package: { app: { name: '笔记', id: 'notes' } } },
      ],
      journal: [{ id: 'j1', message: '预览出错', kind: 'preview_runtime' }],
      hostSettings: { settings: '{}' },
    }
    const items = catalogFromBackupDoc(doc)
    const selected = defaultBackupSelection(items)
    assert.ok(selected.has('app:sepzok-ledger'))
    assert.ok(selected.has('journal:j1'))
    selected.delete('app:notes')
    const next = filterBackupDoc(doc, selected)
    assert.equal(next.apps?.length, 1)
    assert.equal(next.apps?.[0]?.localAppId, 'sepzok-ledger')
    assert.equal(next.journal?.length, 1)
  })

  it('strips chats and grants when those catalog items are unchecked', () => {
    const doc = {
      apps: [
        {
          localAppId: 'notes',
          package: { app: { name: '笔记', id: 'notes', messages: [{ role: 'user' }] } },
        },
      ],
      gateway: { grants: [{ principal: 'app:notes', connectionId: 'sepzok-llm' }] },
      grants: [{ targetAppId: 'notes' }],
      playPackages: [{ appId: 'notes', b64: 'xx' }],
      siblingWorks: { quoin: { id: 'q' }, draw: { id: 'd' } },
    }
    const selected = defaultBackupSelection(catalogFromBackupDoc(doc))
    selected.delete('session:notes')
    selected.delete('gw-grant:app:notes:sepzok-llm')
    selected.delete('summarize:notes')
    selected.delete('play:notes')
    selected.delete('extra:quoin')
    const next = filterBackupDoc(doc, selected)
    assert.deepEqual(next.apps?.[0]?.package?.app?.messages, [])
    assert.equal(next.gateway?.grants?.length, 0)
    assert.equal(next.grants?.length, 0)
    assert.equal(next.playPackages?.length, 0)
    assert.equal(next.siblingWorks?.quoin, undefined)
    assert.deepEqual(next.siblingWorks?.draw, { id: 'd' })
  })
})
