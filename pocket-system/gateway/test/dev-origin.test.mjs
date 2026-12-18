import test from 'node:test'
import assert from 'node:assert/strict'
import { devOrigin, allowDevRequest } from '../lib/dev-origin.mjs'

const local = 'http://127.0.0.1:5297'
test('browser access requires explicit loopback origin and independent port', () => {
  assert.equal(devOrigin(undefined, 18402), null)
  assert.equal(devOrigin(local, 18597), local)
  for (const origin of ['*', 'null', 'https://example.com', local + '/', local + '@example.com']) {
    assert.throws(() => devOrigin(origin, 18597))
  }
  for (const port of [NaN, 18402, 65536]) assert.throws(() => devOrigin(local, port))
})

test('only the configured origin can read responses and preflight never executes a handler', () => {
  function request(config, origin, method) {
    const headers = {}
    const res = {
      setHeader(k, v) { headers[k] = v },
      writeHead(code, h) { this.status = code; Object.assign(headers, h) },
      end() {},
    }
    const dispatch = allowDevRequest(config, { headers: { origin }, method }, res)
    return [dispatch, res.status, headers['Access-Control-Allow-Origin']]
  }
  assert.deepEqual(request(null, local, 'GET'), [true, undefined, undefined])
  assert.deepEqual(request(local, local, 'GET'), [true, undefined, local])
  assert.deepEqual(request(local, local, 'OPTIONS'), [false, 204, local])
  for (const origin of ['null', 'http://127.0.0.1:5298', 'http://localhost:5297']) {
    assert.deepEqual(request(local, origin, 'GET'), [false, 403, undefined])
    assert.deepEqual(request(local, origin, 'OPTIONS'), [false, 403, undefined])
  }
})
