import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  assertExternalFileImportAllowed,
  externalFileImportForbiddenMessage,
  externalFileImportOn,
} from './external.ts'
import { linkInstallForbiddenMessage } from '../packageImportPolicy.ts'
import { classifySharePayload } from '../shareTarget.ts'

const repo = join(dirname(fileURLToPath(import.meta.url)), '../../..')

function packageShare(): string {
  return JSON.stringify({
    mimeType: 'text/plain',
    text: JSON.stringify({
      format: 'sepzok-app',
      version: 1,
      app: { name: '课', files: { 'index.html': 'x' } },
    }),
  })
}

function setCapability(on: boolean): void {
  ;(globalThis as unknown as { window?: Record<string, unknown> }).window = {
    __sepzokShipping: {
      capabilities: { 'fileImport.external': on ? 'on' : 'off' },
    },
  }
}

beforeEach(() => {
  setCapability(true)
})

afterEach(() => {
  delete (globalThis as unknown as { window?: Record<string, unknown> }).window
})

describe('fileImport.external capability', () => {
  it('reflects capability matrix', () => {
    setCapability(true)
    assert.equal(externalFileImportOn(), true)
    setCapability(false)
    assert.equal(externalFileImportOn(), false)
  })

  it('blocks install helpers when off', () => {
    setCapability(false)
    assert.throws(() => assertExternalFileImportAllowed(), /不支持|cannot import/)
  })

  it('classifySharePayload rejects package JSON when off', () => {
    setCapability(false)
    const out = classifySharePayload(packageShare())
    assert.equal(out.kind, 'error')
    if (out.kind === 'error') {
      assert.equal(out.message, externalFileImportForbiddenMessage())
    }
  })

  it('classifySharePayload still accepts package JSON when on', () => {
    setCapability(true)
    assert.equal(classifySharePayload(packageShare()).kind, 'package')
  })

  it('non-package JSON share is not blocked by the capability when off', () => {
    setCapability(false)
    const raw = JSON.stringify({ mimeType: 'text/plain', text: '{"a":1}' })
    const out = classifySharePayload(raw)
    assert.notEqual(
      out.kind === 'error' ? out.message : '',
      externalFileImportForbiddenMessage(),
    )
  })

  it('link forbidden message omits the file hint when off', () => {
    setCapability(false)
    assert.doesNotMatch(linkInstallForbiddenMessage(), /导入文件|import file/)
  })

  it('DiscoverView gates import controls with externalFileImportOn', () => {
    const src = readFileSync(
      join(repo, 'src/views/DiscoverView.tsx'),
      'utf8',
    )
    assert.match(src, /externalFileImportOn\(\) \? \(/)
    assert.match(src, /library\.menu\.importFile/)
  })
})