/**
 * Android and iOS room clients must send the origins LanSocketOrigin accepts.
 * Run: node --test scripts/lib/lan-socket-origin.test.mjs
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
const originSrc = readFileSync(
  join(
    root,
    'plugins/lan-core/android/src/main/kotlin/app/sepzok/runtime/lan/LanSocketOrigin.kt',
  ),
  'utf8',
)
const lanSrc = readFileSync(
  join(root, 'plugins/lan-core/android/src/main/kotlin/app/sepzok/runtime/lan/LanCore.kt'),
  'utf8',
)
const iosSrc = readFileSync(
  join(root, 'plugins/lan-core/ios/LanCore.swift'),
  'utf8',
)

function constString(name) {
  const match = originSrc.match(new RegExp(`const val ${name} = "([^"]+)"`))
  assert.ok(match, name)
  return match[1]
}

describe('lan socket origin', () => {
  it('iOS sends the iOS host and Android binds one address', () => {
    const ios = constString('IOS_HOST')
    const android = constString('ANDROID_HOST')
    assert.equal(ios, 'https://appassets.sepzok.runtime')
    assert.equal(android, 'https://appassets.androidplatform.net')
    assert.notEqual(ios, android)
    assert.match(iosSrc, new RegExp(`setValue\\("${ios}", forHTTPHeaderField: "Origin"\\)`))
    assert.match(lanSrc, /LanSocketOrigin\.guestRequest\(/)
    assert.match(lanSrc, /LanSocketBind\.open\(/)
    assert.doesNotMatch(lanSrc, /ServerSocket\(0\)/)
    assert.match(lanSrc, /LanSocketOrigin\.accepts\(/)
  })
})
