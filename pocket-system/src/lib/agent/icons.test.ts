import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { resetIconCacheMemoryForTests } from '../appIcons/iconCache.ts'
import '../appIcons/catalog.ts'
import { createWorkspace, executeTool } from './tools.ts'

function call(
  workspace: ReturnType<typeof createWorkspace>,
  name: string,
  args: Record<string, unknown>,
) {
  return executeTool(workspace, {
    id: 't1',
    name,
    arguments: JSON.stringify(args),
  })
}

afterEach(() => {
  resetIconCacheMemoryForTests()
})

describe('list_icons / search_icons / set_icon', () => {
  it('lists catalog seed icons and points to search_icons', async () => {
    const ws = createWorkspace({}, {
      name: 't',
      description: '',
      entry: 'index.html',
    })
    const result = await call(ws, 'list_icons', {})
    assert.equal(result.isError, undefined)
    assert.match(result.content, /calendar/)
    assert.match(result.content, /search_icons/)
    assert.match(result.content, /update_create_plan/)
    assert.match(result.content, /paintPresets/)
    assert.match(result.content, /teal/)
  })

  it('rejects set_icon; icons belong on the plan', async () => {
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const set = await call(ws, 'set_icon', {
      id: 'clock',
      color: '#e8f0ec',
      background: '#1d3a2d',
    })
    assert.equal(set.isError, true)
    assert.match(set.content, /update_create_plan/)
    assert.equal(ws.meta.icon, undefined)

    const cleared = await call(ws, 'set_icon', { clear: true })
    assert.equal(cleared.isError, true)
    assert.equal(ws.meta.icon, undefined)
  })

  it('search_icons still lists a local Lucide id', async () => {
    const ws = createWorkspace({}, {
      name: 't',
      description: '',
      entry: 'index.html',
    })
    const search = await call(ws, 'search_icons', { query: 'alarm' })
    assert.equal(search.isError, undefined)
    assert.match(search.content, /alarm-clock/)

    const set = await call(ws, 'set_icon', { id: 'alarm-clock' })
    assert.equal(set.isError, true)
    assert.equal(ws.meta.icon, undefined)
  })
})
