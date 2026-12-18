import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import type { PocketApp } from '../../types.ts'
import {
  lightAppGrantLabelsEpoch,
  resolveLightAppGrantLabelMap,
  resolveLightAppPeerName,
} from '../../components/capabilityGrantPromptDisplay.ts'

const here = dirname(fileURLToPath(import.meta.url))

function app(partial: Partial<PocketApp> & Pick<PocketApp, 'id' | 'name'>): PocketApp {
  return {
    description: '',
    files: {},
    entry: 'index.html',
    messages: [],
    createdAt: 1,
    updatedAt: 1,
    ...partial,
  }
}

describe('light-app grant labels', () => {
  it('uses the installed app name for light: and pkg:', async () => {
    const notes = app({
      id: 'provide-1',
      name: '记一条',
      packageKey: 'notes.inbox',
      quickActions: [{ id: 'write', label: '记下' }],
    })
    assert.equal(resolveLightAppPeerName([notes], 'light:provide-1').name, '记一条')
    const map = await resolveLightAppGrantLabelMap(
      [
        {
          connectionId: 'pkg:notes.inbox',
          capabilities: ['write'],
          description: '已配置的外部连接',
        },
        { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] },
      ],
      async () => [notes],
    )
    assert.equal(map.get('pkg:notes.inbox||write')?.name, '记一条')
    assert.equal(map.get('sepzok-llm||chat_completions')?.state, 'missing')
  })

  it('does not invent a name from a description, template, or sample id', () => {
    const missing = resolveLightAppPeerName([], 'light:e2e-action-provide')
    assert.equal(missing.state, 'missing')
    assert.equal(missing.name, '')
    assert.notEqual(
      resolveLightAppPeerName(
        [app({ id: 'x', name: '记一条', description: '已配置的外部连接' })],
        'pkg:not-installed',
      ).name,
      '记一条',
    )
  })

  it('changes epoch when the request set changes', () => {
    assert.notEqual(
      lightAppGrantLabelsEpoch([{ connectionId: 'pkg:a', capabilities: ['write'] }]),
      lightAppGrantLabelsEpoch([{ connectionId: 'pkg:b', capabilities: ['write'] }]),
    )
  })

  it('prompt reads the library once per request set and keeps cancel available', () => {
    const src = readFileSync(
      join(here, '../../components/CapabilityGrantPrompt.tsx'),
      'utf8',
    )
    const display = readFileSync(
      join(here, '../../components/capabilityGrantPromptDisplay.ts'),
      'utf8',
    )
    assert.match(src, /labelsEpoch/)
    assert.doesNotMatch(src, /\}, \[lightAppGrant, labelsEpoch, requests\]\)/)
    assert.match(src, /onCancel=\{\(\) => finish\('cancelled'\)\}/)
    assert.doesNotMatch(display, /OFFICIAL_TEMPLATES|getOfficialTemplate|getApp/)
    assert.match(display, /matchAppForConnection/)
  })
})
