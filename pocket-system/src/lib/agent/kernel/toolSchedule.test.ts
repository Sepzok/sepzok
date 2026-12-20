import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  DEFAULT_MAX_PARALLEL_TOOL_CALLS,
  isConcurrencySafe,
  planToolGroups,
} from './toolSchedule.ts'

function write(path: string, extra?: Record<string, unknown>) {
  return {
    name: 'write_file',
    arguments: JSON.stringify({ path, contents: 'x', ...extra }),
  }
}

describe('toolSchedule fail-closed', () => {
  it('unknown tools are exclusive', () => {
    assert.equal(isConcurrencySafe('mystery_tool', '{}'), false)
    assert.equal(isConcurrencySafe('set_meta', '{"name":"a"}'), false)
    assert.equal(isConcurrencySafe('check_preview', '{}'), false)
    assert.equal(isConcurrencySafe('ensure_art_media', '{}'), false)
    assert.equal(isConcurrencySafe('sprite_build', '{}'), false)
    assert.equal(isConcurrencySafe('run_data_migration', '{}'), false)
    assert.equal(isConcurrencySafe('run_db_migration', '{}'), false)
    assert.equal(isConcurrencySafe('restore_app_version', '{}'), false)
    assert.equal(isConcurrencySafe('commit_app_version', '{}'), false)
  })

  it('read-only names are parallel', () => {
    assert.equal(isConcurrencySafe('read_file', '{"path":"a.js"}'), true)
    assert.equal(isConcurrencySafe('list_files', '{}'), true)
    assert.equal(isConcurrencySafe('list_platform_examples', '{}'), true)
    assert.equal(isConcurrencySafe('grep_file', '{"path":"a.js"}'), true)
    assert.equal(isConcurrencySafe('search_harness_rules', '{}'), true)
    assert.equal(isConcurrencySafe('list_direction_nodes', '{}'), true)
    assert.equal(isConcurrencySafe('expand_direction_node', '{}'), true)
    assert.equal(isConcurrencySafe('search_app_history', '{}'), true)
    assert.equal(isConcurrencySafe('read_app_history', '{}'), true)
    assert.equal(isConcurrencySafe('summarize_installed_app', '{}'), true)
    assert.equal(isConcurrencySafe('list_app_storage', '{}'), true)
    assert.equal(isConcurrencySafe('list_app_versions', '{}'), true)
  })

  it('write is parallel only when path is free', () => {
    assert.equal(isConcurrencySafe('write_file', '{"path":"a.html"}'), true)
    assert.equal(
      isConcurrencySafe('write_file', '{"path":"a.html"}', {
        inFlightPaths: ['a.html'],
      }),
      false,
    )
    assert.equal(
      isConcurrencySafe('write_file', '{"path":"b.css"}', {
        inFlightPaths: ['a.html'],
      }),
      true,
    )
    assert.equal(
      isConcurrencySafe('write_file', '{"path":"a.html","append":true}', {
        inFlightPaths: ['a.html'],
      }),
      false,
    )
  })

  it('markdown and data writes can share a group', () => {
    assert.equal(
      isConcurrencySafe('write_file', '{"path":"index.md"}', {
        studioMode: 'app',
      }),
      true,
    )
    assert.equal(
      isConcurrencySafe('write_file', '{"path":"page.data.json"}', {
        studioMode: 'app',
      }),
      true,
    )
    assert.equal(
      isConcurrencySafe('write_file', '{"path":"index.html"}', {
        studioMode: 'app',
      }),
      true,
    )
  })
})

describe('planToolGroups', () => {
  it('puts html/css/js writes in one parallel group', () => {
    const groups = planToolGroups([
      write('index.html'),
      write('styles.css'),
      write('main.js'),
    ])
    assert.equal(groups.length, 1)
    assert.deepEqual(
      groups[0].map((c) => JSON.parse(String(c.arguments)).path),
      ['index.html', 'styles.css', 'main.js'],
    )
  })

  it('does not put three writes to the same index.html in one group', () => {
    const groups = planToolGroups([
      write('index.html'),
      write('index.html'),
      write('index.html'),
    ])
    assert.equal(groups.length, 3)
    for (const group of groups) assert.equal(group.length, 1)
  })

  it('maxParallel 1 makes each write its own group', () => {
    const groups = planToolGroups(
      [write('index.html'), write('styles.css'), write('main.js')],
      { maxParallelToolCalls: 1 },
    )
    assert.equal(groups.length, 3)
    for (const group of groups) assert.equal(group.length, 1)
  })

  it('caps a parallel group at 4', () => {
    assert.equal(DEFAULT_MAX_PARALLEL_TOOL_CALLS, 4)
    const groups = planToolGroups([
      write('a.html'),
      write('b.css'),
      write('c.js'),
      write('d.json'),
      write('e.md'),
    ])
    assert.equal(groups.length, 2)
    assert.equal(groups[0].length, 4)
    assert.equal(groups[1].length, 1)
  })

  it('keeps exclusive tools as barriers in model order', () => {
    const groups = planToolGroups([
      { name: 'read_file', arguments: '{"path":"a.js"}' },
      { name: 'read_file', arguments: '{"path":"b.js"}' },
      { name: 'check_preview', arguments: '{}' },
      write('c.css'),
    ])
    assert.equal(groups.length, 3)
    assert.equal(groups[0].length, 2)
    assert.equal(groups[1][0].name, 'check_preview')
    assert.equal(groups[2][0].name, 'write_file')
  })
})
