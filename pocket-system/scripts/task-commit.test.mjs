import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const tool = fileURLToPath(new URL('./task-commit.mjs', import.meta.url))
function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'task-commit-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')))
  for (const who of ['AUTHOR', 'COMMITTER']) {
    env['GIT_' + who + '_NAME'] = 'Fixture'
    env['GIT_' + who + '_EMAIL'] = 'fixture@example.invalid'
  }
  function run(program, args, ok = true) {
    const result = spawnSync(program, args, { cwd, env, encoding: 'utf8', input: 'fixture\n' })
    assert.equal(result.status, ok ? 0 : 1, result.stderr + result.stdout)
    return (result.stdout + result.stderr).trim()
  }
  const git = (...args) => run('git', args)
  const call = (...args) => run(process.execPath, [tool, ...args])
  const fail = (...args) => run(process.execPath, [tool, ...args], false)
  const write = (p, content) => writeFileSync(join(cwd, p), content)
  git('init', '-q', '-b', 'main')
  for (const f of ['a', 'b', 'c']) write(f, 'base')
  git('add', '--', 'a', 'b', 'c')
  git('commit', '-qm', 'base')
  return { cwd, git, call, fail, write }
}

test('an unrelated staged file survives and remains staged byte-for-byte', t => {
  const { cwd, git, call, write } = fixture(t)
  write('a', 'mine')
  write('b', 'staged')
  git('add', 'b')
  write('b', 'later edits')
  call('prepare', 'mine', '--', 'a')
  call('commit', 'mine')
  assert.equal(git('show', 'HEAD:a'), 'mine')
  assert.equal(git('show', 'HEAD:b'), 'base')
  assert.equal(git('show', ':b'), 'staged')
  assert.equal(readFileSync(join(cwd, 'b'), 'utf8'), 'later edits')
  assert.equal(call('list'), '')
})

test('target changes require another review and a failed hook leaves the receipt', t => {
  const { cwd, git, call, fail, write } = fixture(t)
  write('a', 'mine')
  call('prepare', 'job', '--', 'a')
  write('a', 'joint')
  assert.match(fail('commit', 'job'), /changed: a/)
  assert.match(call('list'), /changed: a/)
  call('refresh', 'job')
  const hook = join(cwd, '.git/hooks/pre-commit')
  writeFileSync(hook, '#!/bin/sh\nexit 1\n', { mode: 0o755 })
  fail('commit', 'job')
  assert.equal(git('show', 'HEAD:a'), 'base')
  assert.match(call('list'), /job/)
  rmSync(hook)
  call('commit', 'job')
  assert.equal(git('show', 'HEAD:a'), 'joint')
})

test('literal new files and deletions, including blocked intent-to-add', t => {
  const { cwd, git, call, fail, write } = fixture(t)
  write('new [1]', 'mine')
  write('new 1', 'foreign')
  rmSync(join(cwd, 'c'))
  write('a', 'foreign')
  git('add', 'a')
  call('prepare', 'job', '--', 'new [1]', 'c')
  assert.match(fail('commit', 'job'), /intent-to-add/)
  assert.equal(git('diff', '--cached', '--name-only'), 'a')
  git('commit', '-qm', 'foreign')
  call('commit', 'job')
  assert.equal(git('ls-files'), 'a\nb\nnew [1]')
  assert.ok(existsSync(join(cwd, 'new 1')))
})

test('skip already delivered paths and avoid an empty follow-up commit', t => {
  const { git, call, write } = fixture(t)
  write('a', 'new')
  write('b', 'new')
  call('prepare', 'both', '--', 'a', 'b')
  call('prepare', 'second', '--', 'b')
  git('commit', '--only', '-qm', 'parallel', '--', 'a')
  call('commit', 'both')
  const head = git('rev-parse', 'HEAD')
  call('commit', 'second')
  assert.equal(git('rev-parse', 'HEAD'), head)
  assert.equal(call('list'), '')
})

test('refuse partial staging and directory or escaping pathspecs', t => {
  const { git, call, fail, write } = fixture(t)
  write('a', 'staged')
  git('add', 'a')
  write('a', 'more')
  call('prepare', 'partial', '--', 'a')
  assert.match(fail('commit', 'partial'), /partial staging/)
  assert.equal(git('show', ':a'), 'staged')
  for (const path of ['.', '../anything', '.git/config', '/tmp']) {
    assert.match(fail('prepare', 'bad', '--', path), /literal repository-relative/)
  }
})

test('refresh retains only the paths still needing work after a parallel delivery', t => {
  const { git, call, fail, write } = fixture(t)
  write('a', 'reviewed')
  write('b', 'reviewed')
  call('prepare', 'job', '--', 'a', 'b')
  git('commit', '--only', '-qm', 'part one', '--', 'a')
  write('b', 'revised')
  assert.match(fail('commit', 'job'), /changed: b/)
  call('refresh', 'job')
  write('a', 'unrelated later work')
  call('commit', 'job')
  assert.equal(git('show', 'HEAD:a'), 'reviewed')
  assert.equal(git('show', 'HEAD:b'), 'revised')
  assert.equal(git('diff', '--name-only'), 'a')
})

test('another commit changing the same base cannot be silently reverted', t => {
  const { git, call, fail, write } = fixture(t)
  write('a', 'reviewed')
  call('prepare', 'job', '--', 'a')
  write('a', 'other')
  git('commit', '--only', '-qm', 'other work', '--', 'a')
  write('a', 'reviewed')
  assert.match(fail('commit', 'job'), /new base: a/)
  assert.equal(git('show', 'HEAD:a'), 'other')
})
