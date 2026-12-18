import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { loadPlugins, validatePlugin } from './contract.mjs'
import { diffNames, kernelDriftErrors } from './guards/kernel-diff.mjs'
import { scaffoldPlugin } from './new.mjs'

test('a plugin directory and channel manifest leave kernel source unchanged', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kernel-diff-'))
  const kernel = join(dir, 'src/kernel.ts')
  mkdirSync(join(dir, 'src'), { recursive: true })
  writeFileSync(kernel, 'export const kernel = 1\n')
  const before = readFileSync(kernel)
  try {
    scaffoldPlugin(dir, 'demo-extra')
    assert.equal(readFileSync(kernel).equals(before), true)
    const plugins = loadPlugins(join(dir, 'plugins'))
    assert.deepEqual(validatePlugin(plugins.get('demo-extra'), plugins), [])
    assert.deepEqual(kernelDriftErrors(['plugins/demo-extra/plugin.json']), [])
    assert.deepEqual(
      kernelDriftErrors(['plugins/demo-extra/plugin.json', 'channels/android-oss-sideload.json', 'src/App.tsx']),
      ['kernel file src/App.tsx changed in a plugin and channel manifest diff'],
    )
    assert.deepEqual(
      kernelDriftErrors(['plugins/demo-extra/plugin.json', 'src/App.tsx', 'docs/PRODUCT_SURFACE.md']),
      [],
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('git diff reports a kernel edit that arrived with a plugin', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kernel-diff-git-'))
  const git = (args) =>
    execFileSync('git', args, {
      cwd: dir,
      env: {
        ...process.env,
        GIT_AUTHOR_NAME: 'Sepzok',
        GIT_AUTHOR_EMAIL: 'dev@sepzok.com',
        GIT_COMMITTER_NAME: 'Sepzok',
        GIT_COMMITTER_EMAIL: 'dev@sepzok.com',
      },
    })
  try {
    git(['init'])
    mkdirSync(join(dir, 'src'), { recursive: true })
    mkdirSync(join(dir, 'plugins/old'), { recursive: true })
    mkdirSync(join(dir, 'plugins/demo'), { recursive: true })
    writeFileSync(join(dir, 'src/app.ts'), 'export const app = 1\n')
    writeFileSync(join(dir, 'plugins/old/plugin.json'), '{}\n')
    git(['add', 'src/app.ts', 'plugins/old/plugin.json'])
    git(['commit', '-m', 'base'])
    writeFileSync(join(dir, 'src/app.ts'), 'export const app = 2\n')
    writeFileSync(join(dir, 'plugins/demo/plugin.json'), '{}\n')
    const errors = kernelDriftErrors(diffNames(dir))
    assert.ok(errors.some((error) => error.includes('src/app.ts')))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
