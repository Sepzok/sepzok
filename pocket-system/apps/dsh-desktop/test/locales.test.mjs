import assert from 'node:assert/strict'
import test from 'node:test'
import { en, zh } from '../src/client/locales.ts'

test('sepzok-dsh-desktop en covers every zh key', () => {
  const zhKeys = Object.keys(zh).sort()
  const enKeys = Object.keys(en).sort()
  assert.deepEqual(enKeys, zhKeys)
  for (const key of zhKeys) {
    assert.equal(typeof en[key], 'string')
    assert.ok(en[key].length > 0, `en.${key} empty`)
    assert.ok(zh[key].length > 0, `zh.${key} empty`)
  }
  assert.equal(zh['product.name'], '随造')
  assert.equal(en['product.name'], 'Sepzok')
  assert.equal(zh['folder.mine'], '我的')
  assert.equal(en['folder.mine'], 'Mine')
  assert.equal(zh['folder.linked'], '互联')
  assert.equal(en['folder.linked'], 'Linked')
})
