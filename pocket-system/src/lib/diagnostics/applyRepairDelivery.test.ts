import assert from 'node:assert/strict'
import { before, describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  parseRepairPackageRaw,
  pickRepairExisting,
  resolveRepairInstallTarget,
} from './applyRepairDelivery.ts'
import { setLocaleForTests } from '../i18n/runtime.ts'
import type { PocketApp } from '../../types.ts'

const here = dirname(fileURLToPath(import.meta.url))

before(() => {
  setLocaleForTests('zh-CN')
})

describe('resolveRepairInstallTarget', () => {
  it('prefers the delivery app id', () => {
    assert.equal(
      resolveRepairInstallTarget({
        repairAppId: 'app_sent',
        packageAppId: 'app_pkg',
      }),
      'app_sent',
    )
  })

  it('falls back to the package id', () => {
    assert.equal(
      resolveRepairInstallTarget({ packageAppId: 'app_pkg' }),
      'app_pkg',
    )
  })

  it('returns undefined when neither id is present', () => {
    assert.equal(resolveRepairInstallTarget({}), undefined)
  })
})

describe('parseRepairPackageRaw', () => {
  it('rejects a leftover pocket-app object', () => {
    assert.throws(
      () =>
        parseRepairPackageRaw({
          format: 'pocket-app',
          version: 1,
          exportedAt: '2026-09-13T00:00:00.000Z',
          app: {
            name: '立体几何小课堂',
            files: { 'index.html': '<p>fixed</p>' },
          },
        }),
      /应用包格式无法识别/,
    )
  })
})

describe('pickRepairExisting', () => {
  it('matches the sent id and ignores other apps', () => {
    const apps = [
      { id: 'app_other', packageKey: 'pocket.journal' },
      { id: 'app_sent', packageKey: 'pocket.journal' },
    ] as PocketApp[]
    assert.equal(pickRepairExisting(apps, 'app_sent')?.id, 'app_sent')
    assert.equal(pickRepairExisting(apps, 'missing'), undefined)
    assert.equal(pickRepairExisting(apps, ''), undefined)
  })
})

describe('applyRepairPackage transcript', () => {
  it('wires install extras onto the existing app messages', () => {
    const src = readFileSync(join(here, 'applyRepairDelivery.ts'), 'utf8')
    assert.match(src, /buildRepairThreadMessages/)
    assert.match(src, /buildRepairInstalledMessages/)
    assert.match(src, /mergePackageOntoApp/)
    assert.match(src, /diagnosticId\?: string/)
    assert.match(src, /thread\?: RepairThreadEntry/)
    assert.doesNotMatch(src, /notifyRepairTranscript/)
  })
  it('notes the install onto existing messages without replacing them', async () => {
    const { appendRepairMessages, buildRepairInstalledMessages } = await import(
      './repairTranscript.ts'
    )
    const existing = {
      id: 'app_sent',
      name: '试一试',
      description: '',
      files: { 'index.html': '<p>old</p>' },
      entry: 'index.html',
      messages: [
        {
          id: 'u1',
          role: 'user' as const,
          content: '做一个记账',
          createdAt: 1,
          kind: 'chat' as const,
        },
      ],
      createdAt: 1,
      updatedAt: 1,
    }
    const pkgFiles = { 'index.html': '<p>new</p>' }
    const { app, added } = appendRepairMessages(
      { ...existing, files: pkgFiles },
      buildRepairInstalledMessages({
        previousFiles: existing.files,
        nextFiles: pkgFiles,
        diagnosticId: 'diag_fix',
        at: 2,
      }),
    )
    assert.equal(app.messages[0]?.content, '做一个记账')
    assert.equal(added.length, 1)
    assert.equal(added[0]?.kind, 'chat')
    assert.match(added[0]?.content || '', /已安装修复后的版本/)
    assert.equal(
      app.messages.some((m) => m.kind === 'status'),
      false,
    )
  })
})
