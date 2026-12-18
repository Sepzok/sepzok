import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { checkBudget } from './check-file-line-budget.mjs'

function repoWith(files) {
  const dir = mkdtempSync(join(tmpdir(), 'line-budget-'))
  execFileSync('git', ['init', '-q'], { cwd: dir })
  for (const [rel, lines] of Object.entries(files)) {
    const full = join(dir, rel)
    mkdirSync(join(full, '..'), { recursive: true })
    writeFileSync(full, 'x\n'.repeat(lines))
  }
  execFileSync('git', ['add', '-A'], { cwd: dir })
  return dir
}

describe('check-file-line-budget', () => {
  it('passes a listed file at its ceiling and hints when it shrinks', () => {
    const dir = repoWith({ 'src/a.ts': 1600, 'src/b.ts': 1550 })
    const { errors, hints } = checkBudget(
      dir,
      new Map([['src/a.ts', 1600], ['src/b.ts', 1600]]),
      1500,
    )
    assert.deepEqual(errors, [])
    assert.equal(hints.length, 1)
  })

  it('fails when a listed file grows by one line', () => {
    const dir = repoWith({ 'src/a.ts': 1601 })
    const { errors } = checkBudget(dir, new Map([['src/a.ts', 1600]]), 1500)
    assert.equal(errors.length, 1)
    assert.match(errors[0], /只许降不许升/)
  })

  it('does not count packed plugin assets as source lines', () => {
    const dir = repoWith({
      'plugins/example-ping/android/src/main/res/raw/table.gz': 2000,
      'plugins/example-ping/doc_assets/clip.webm': 2000,
      'plugins/example-ping/web/index.ts': 10,
    })
    const { errors } = checkBudget(dir, new Map(), 1500)
    assert.deepEqual(errors, [])
  })

  it('counts files behind a tracked plugin directory symlink', () => {
    const parent = mkdtempSync(join(tmpdir(), 'line-budget-link-'))
    const pluginRepo = join(parent, 'sepzok-plugins')
    const pluginFile = join(pluginRepo, 'plugins/example-ping/web/index.ts')
    mkdirSync(join(pluginFile, '..'), { recursive: true })
    writeFileSync(pluginFile, 'x\n'.repeat(1501))
    const buildFile = join(pluginRepo, 'plugins/example-ping/android/build/out.txt')
    mkdirSync(join(buildFile, '..'), { recursive: true })
    writeFileSync(buildFile, 'x\n'.repeat(2000))
    execFileSync('git', ['init', '-q'], { cwd: pluginRepo })
    execFileSync('git', ['add', '-A'], { cwd: pluginRepo })
    const host = join(parent, 'host')
    mkdirSync(host)
    execFileSync('git', ['init', '-q'], { cwd: host })
    symlinkSync(join(pluginRepo, 'plugins'), join(host, 'plugins'), 'dir')
    execFileSync('git', ['add', '--', 'plugins'], { cwd: host })
    const { errors } = checkBudget(host, new Map(), 1500)
    assert.equal(errors.length, 1)
    assert.match(errors[0], /plugins\/example-ping\/web\/index\.ts/)
  })

  it('counts a plugin directory toward the same line limit', () => {
    const dir = repoWith({ 'plugins/example-ping/web/index.ts': 1501 })
    const { errors } = checkBudget(dir, new Map(), 1500)
    assert.equal(errors.length, 1)
    assert.match(errors[0], /plugins\/example-ping\/web\/index\.ts/)
  })

  it('fails an unlisted file over the limit but ignores tests and generated files', () => {
    const dir = repoWith({
      'src/new.ts': 1501,
      'src/new.test.ts': 3000,
      'src/gen.generated.ts': 3000,
    })
    const { errors } = checkBudget(dir, new Map(), 1500)
    assert.equal(errors.length, 1)
    assert.match(errors[0], /src\/new\.ts/)
  })

  it('ignores a tracked file deleted in the worktree', () => {
    const dir = repoWith({ 'src/gone-disk.ts': 2000 })
    unlinkSync(join(dir, 'src/gone-disk.ts'))
    const { errors } = checkBudget(dir, new Map(), 1500)
    assert.deepEqual(errors, [])
  })

  it('fails a listed file that dropped to the limit or vanished', () => {
    const dir = repoWith({ 'src/a.ts': 1500 })
    const { errors } = checkBudget(
      dir,
      new Map([['src/a.ts', 1700], ['src/gone.ts', 1700]]),
      1500,
    )
    assert.equal(errors.length, 2)
  })

  it('enforces the Studio ceiling separately from the global limit', () => {
    const dir = repoWith({
      'src/views/studio/big.ts': 900,
      'src/views/studio/ok.ts': 100,
    })
    const { errors } = checkBudget(
      dir,
      new Map(),
      1500,
      new Map([['src/views/studio/big.ts', 900]]),
      800,
    )
    assert.deepEqual(errors, [])
    const grown = checkBudget(
      dir,
      new Map(),
      1500,
      new Map([['src/views/studio/big.ts', 850]]),
      800,
    )
    assert.equal(grown.errors.length, 1)
    assert.match(grown.errors[0], /Studio 名单上限/)
    const unlisted = checkBudget(dir, new Map(), 1500, new Map(), 800)
    assert.equal(unlisted.errors.length, 1)
    assert.match(unlisted.errors[0], /Studio 上限/)
  })
})
