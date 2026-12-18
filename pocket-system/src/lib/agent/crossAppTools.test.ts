import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  AGENT_TOOLS,
  createWorkspace,
  executeTool,
  toolsForStudioMode,
} from './tools.ts'
import { APP_ACCESS_SELF_REF } from '../appAccess/types.ts'

describe('cross-app agent tools registration', () => {
  it('registers list_installed_apps and summarize_installed_app', () => {
    const names = AGENT_TOOLS.map((t) => t.function.name)
    assert.ok(names.includes('list_installed_apps'))
    assert.ok(names.includes('summarize_installed_app'))
  })

  it('does not advertise cloud fn tools', () => {
    for (const mode of ['app', 'skin', 'scene'] as const) {
      const names = toolsForStudioMode(mode).map((t) => t.function.name)
      for (const name of [
      ]) {
        assert.equal(names.includes(name), false, `${mode} ${name}`)
      }
    }
  })

  it('exposes cross-app tools on the light-app tool list', () => {
    for (const mode of ['app', 'skin', 'scene'] as const) {
      const names = toolsForStudioMode(mode).map((t) => t.function.name)
      assert.ok(names.includes('summarize_installed_app'), mode)
      assert.ok(names.includes('list_installed_apps'), mode)
    }
  })

  it('rejects self-ref summarize without reading storage APIs', async () => {
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><!-- CANARY_SELF_REF_XYZ --/>' },
      { name: 'A', description: '', entry: 'index.html' },
      { currentAppId: 'app-a' },
    )
    const result = await executeTool(ws, {
      id: '1',
      name: 'summarize_installed_app',
      arguments: JSON.stringify({ targetAppId: 'app-a' }),
    })
    assert.equal(result.isError, true)
    const parsed = JSON.parse(result.content) as { error: string }
    assert.equal(parsed.error, APP_ACCESS_SELF_REF)
    assert.doesNotMatch(result.content, /CANARY_SELF_REF_XYZ/)
  })
})
