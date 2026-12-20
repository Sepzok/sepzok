import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  planSessionDataHttp,
  probeSessionDataService,
  sessionDataHeaderName,
  SESSION_GROUP_READ,
  SESSION_GROUP_WRITE,
} from './sessionDataVerb.ts'

describe('sessionDataVerb', () => {
  it('maps search to loopback records search with host headers', () => {
    const plan = planSessionDataHttp(
      'search',
      {
        model: 'note.note',
        baseUrl: 'https://evil.example',
        host: 'evil',
        port: 9,
        'x-user-groups': 'base.group_system',
        headers: { 'x-user-id': 'spoof' },
      },
      {
        spaceId: 'space-a',
        callerId: 'app_demo',
        callerName: 'Demo',
        allowWrite: false,
      },
    )
    assert.equal(plan.method, 'GET')
    assert.equal(plan.path, '/v1/models/note.note/search')
    assert.equal(plan.headers['x-space-id'], 'space-a')
    assert.equal(plan.headers['x-user-id'], 'app_demo')
    assert.equal(plan.headers['x-user-name'], 'Demo')
    assert.equal(plan.headers['x-user-groups'], undefined)
  })

  it('rejects write verbs without write grant', () => {
    assert.throws(
      () =>
        planSessionDataHttp(
          'write',
          { model: 'note.note', id: 'r1', values: { name: 'x' } },
          {
            spaceId: 'space-a',
            callerId: 'app_demo',
            callerName: 'Demo',
            allowWrite: false,
          },
        ),
      /没有修改授权|write_denied/,
    )
  })

  it('rejects modules.install and path traversal in model', () => {
    assert.throws(
      () =>
        planSessionDataHttp(
          'modules.install',
          {},
          {
            spaceId: 'space-a',
            callerId: 'app_demo',
            callerName: 'Demo',
            allowWrite: true,
          },
        ),
      /不允许|verb_rejected/,
    )
    assert.throws(
      () =>
        planSessionDataHttp(
          'search',
          { model: '../../../src/lib/etc/passwd' },
          {
            spaceId: 'space-a',
            callerId: 'app_demo',
            callerName: 'Demo',
            allowWrite: false,
          },
        ),
      /不合法|bad_id/,
    )
  })

  it('rejects admin as caller id', () => {
    assert.throws(
      () =>
        planSessionDataHttp(
          'listSpaces',
          {},
          {
            spaceId: '',
            callerId: 'admin',
            callerName: 'Admin',
            allowWrite: false,
          },
        ),
      /管理员|bad_caller/,
    )
  })

  it('ensureIdentity uses admin and session groups', () => {
    const plan = planSessionDataHttp(
      'ensureIdentity',
      {},
      {
        spaceId: 'space-a',
        callerId: 'app_demo',
        callerName: 'Demo',
        allowWrite: true,
      },
    )
    assert.equal(plan.method, 'POST')
    assert.equal(plan.path, '/v1/users/ensure')
    assert.equal(plan.headers['x-user-id'], 'admin')
    assert.deepEqual(plan.body?.groupIds, [
      SESSION_GROUP_READ,
      SESSION_GROUP_WRITE,
    ])
  })

  it('keeps Chinese display name in ensure body but ASCII-safe header on verbs', () => {
    assert.equal(sessionDataHeaderName('会话数据', 'app_demo'), 'app_demo')
    assert.equal(sessionDataHeaderName('Demo App', 'app_demo'), 'Demo App')
    const ensure = planSessionDataHttp(
      'ensureIdentity',
      {},
      {
        spaceId: 'space-a',
        callerId: 'app_demo',
        callerName: '会话数据演示',
        allowWrite: false,
      },
    )
    assert.equal(ensure.body?.name, '会话数据演示')
    const search = planSessionDataHttp(
      'search',
      { model: 'note.note', limit: 3 },
      {
        spaceId: 'space-a',
        callerId: 'app_demo',
        callerName: '会话数据演示',
        allowWrite: false,
      },
    )
    assert.equal(search.headers['x-user-name'], 'app_demo')
    assert.equal(search.headers['x-user-id'], 'app_demo')
  })
})

it('keeps old services available without declaring conditional writes', async () => {
  for (const recordContractVersion of [undefined, 1, 2]) {
    const service = await probeSessionDataService(async () =>
      Response.json({ ok: true, apiVersion: '0.2', recordContractVersion }))
    assert.deepEqual(service, { ok: true, supportsRecordV1: recordContractVersion === 1 })
  }
})
