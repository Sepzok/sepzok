import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  PICK_KIND,
  catalogAppsFromList,
  catalogMessage,
  decodeTransferJoin,
  parseCatalogMessage,
  parsePickMessage,
  peekJoinKind,
  pickMessage,
} from '../web/packageTransfer/pickProtocol.ts'

describe('nearby pick protocol', () => {
  it('builds a catalog after match and never uses shelf wording', () => {
    const apps = catalogAppsFromList([
      { id: 'hello-official', name: '官方示例：你好', version: '1.0.0' },
      { id: 'today-workbench', name: '今日工作台', role: 'app' },
      { id: 'home-v1', name: '首页', role: 'home' },
      { id: '', name: 'skip' },
    ])
    assert.deepEqual(
      apps.map((a) => a.id),
      ['hello-official', 'today-workbench'],
    )
    const msg = catalogMessage(apps)
    assert.equal(msg.type, 'catalog')
    assert.deepEqual(parseCatalogMessage(msg), apps)
    assert.equal(JSON.stringify(msg).includes('货架'), false)
    assert.equal(JSON.stringify(msg).toLowerCase().includes('shelf'), false)
    assert.equal(PICK_KIND, 'pick')
  })

  it('parses pick by id only after a catalog exists', () => {
    assert.equal(parsePickMessage(pickMessage('hello-official')), 'hello-official')
    assert.equal(parsePickMessage({ type: 'pick', id: '  ' }), null)
    assert.equal(parsePickMessage({ type: 'catalog', apps: [] }), null)
  })

  it('peeks kind from join text without treating pick as a direct send', () => {
    const payload = {
      v: 1,
      host: '192.168.1.8',
      port: 9,
      transferId: 't',
      token: 'k',
      fileName: 'pick.json',
      totalBytes: 0,
      sha256: '',
      kind: 'pick',
    }
    const join =
      'sepzok-transfer:v1:' +
      Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
    assert.equal(peekJoinKind(join), 'pick')
    assert.equal(peekJoinKind('not-a-join'), undefined)
    const decoded = decodeTransferJoin(join)
    assert.equal(decoded.kind, 'pick')
    assert.equal(decoded.host, '192.168.1.8')
    assert.equal(decoded.port, 9)
    assert.throws(() => decodeTransferJoin('not-a-join'), /粘贴|join/i)
  })

  it('rejects catalog-shaped payloads that are not catalog messages', () => {
    assert.equal(parseCatalogMessage({ type: 'file', apps: [] }), null)
    assert.equal(parseCatalogMessage({ type: 'catalog' }), null)
  })

  it('normalizes legacy sepzok-app join kind to pocket-app', () => {
    const payload = {
      v: 1,
      host: '127.0.0.1',
      port: 9,
      transferId: 't',
      token: 'k',
      fileName: 'Demo.sepzok.json',
      totalBytes: 12,
      sha256: 'x',
      kind: 'sepzok-app',
    }
    const join =
      'sepzok-transfer:v1:' +
      Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
    assert.equal(peekJoinKind(join), 'pocket-app')
    assert.equal(decodeTransferJoin(join).kind, 'pocket-app')
  })
})
