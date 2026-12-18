import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { fetchCloudWithSessionRetry } from '../sessionAuth.ts'
import { applyBusinessDeviceHeader } from './api-client.ts'

const official = 'https://api.example/functions/v1/api'
const mine = 'https://api.example.mine.test/api'

describe('business API device header', () => {
  it('removes all caller spellings without reading a device ID on the international cell', () => {
    for (const init of [undefined, { 'X-DeViCe-ID': 'caller', 'x-device-id': 'other' }]) {
      const headers = new Headers(init)
      applyBusinessDeviceHeader(headers, 'https://API.example:443/functions/v1/api/', official,
        'supabase', () => assert.fail('read device ID'))
      assert.equal(headers.has('x-device-id'), false)
    }
  })

  it('keeps caller values and generates missing IDs for domestic and self-hosted targets', () => {
    for (const [provider, base] of [
      ['cloudbase', official],
      ['selfhosted', official],
      ['supabase', mine],
    ] as const) {
      const headers = new Headers()
      applyBusinessDeviceHeader(headers, base, official, provider, () => 'generated')
      assert.equal(headers.get('X-Device-Id'), 'generated')
      headers.set('x-deVICE-id', 'caller')
      applyBusinessDeviceHeader(headers, base, official, provider, () => assert.fail('read device ID'))
      assert.equal(headers.get('X-Device-Id'), 'caller')
    }
  })

  it('uses the request destination even with a different session owner, including after 401', async () => {
    for (const [base, backendId, expected] of [
      [official, 'cloud-selfhost:home', null],
      [mine, 'cloud-official', 'caller'],
    ] as const) {
      const headers = new Headers({ 'x-device-ID': 'caller' })
      applyBusinessDeviceHeader(headers, base, official, 'supabase', () => assert.fail('read device ID'))
      const requests: Array<[string | null, string | null]> = []
      await fetchCloudWithSessionRetry({
        url: base + '/v1/me',
        init: { headers },
        accessToken: 'old',
        base,
        backendId,
        recover: async () => ({ action: 'retry', token: 'new' }),
        fetchImpl: async (_, init) => {
          const sent = new Headers(init?.headers)
          requests.push([sent.get('Authorization'), sent.get('X-Device-Id')])
          return new Response(null, { status: requests.length === 1 ? 401 : 200 })
        },
      })
      assert.deepEqual(requests, [['Bearer old', expected], ['Bearer new', expected]])
    }
  })
})
