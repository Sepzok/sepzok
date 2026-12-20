import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { AGENT_TOOLS } from './tools.ts'

describe('harness agent tools registration', () => {
  it('registers search_harness_rules and read_harness_rule on AGENT_TOOLS', () => {
    const names = AGENT_TOOLS.map((t) => t.function.name)
    assert.ok(names.includes('search_harness_rules'))
    assert.ok(names.includes('read_harness_rule'))
    assert.ok(names.includes('list_direction_nodes'))
    assert.ok(names.includes('expand_direction_node'))
    assert.ok(names.includes('search_app_history'))
    assert.ok(names.includes('read_app_history'))
    assert.ok(names.includes('list_app_storage'))
    assert.ok(names.includes('run_data_migration'))
    assert.ok(names.includes('run_db_migration'))
    assert.ok(names.includes('restore_app_version'))
    const list = AGENT_TOOLS.find((t) => t.function.name === 'list_direction_nodes')
    assert.match(String(list?.function.description ?? ''), /应用|游戏|六类/)
  })

  it('search_harness_rules requires query param', () => {
    const tool = AGENT_TOOLS.find((t) => t.function.name === 'search_harness_rules')
    assert.ok(tool)
    const params = tool!.function.parameters as {
      required?: string[]
    }
    assert.deepEqual(params.required, ['query'])
  })

  it('read_harness_rule requires id param', () => {
    const tool = AGENT_TOOLS.find((t) => t.function.name === 'read_harness_rule')
    assert.ok(tool)
    const params = tool!.function.parameters as {
      required?: string[]
    }
    assert.deepEqual(params.required, ['id'])
  })
})
