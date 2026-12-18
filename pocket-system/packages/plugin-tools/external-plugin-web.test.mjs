import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { PLUGIN_ROOTS_ENV } from './plugin-roots.mjs'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')
const NEW = join(repoRoot, 'packages/plugin-tools/new.mjs')
const ID = 'ext-web-probe'
const REGISTER = ['--import', './scripts/register-ts-resolve.mjs', '--experimental-strip-types']

function envWithout(keys) {
  const env = { ...process.env }
  for (const key of keys) delete env[key]
  return env
}

test('an external plugin scaffolded with --out loads through sepzok-plugin-api and passes its own test', () => {
  const base = mkdtempSync(join(tmpdir(), 'ext-web-'))
  const out = join(base, 'ext')
  try {
    const created = spawnSync(process.execPath, [NEW, ID, 'capability', '--out', out], {
      cwd: repoRoot,
      encoding: 'utf8',
      env: envWithout(['SEPZOK_ASSEMBLY_ROOT', PLUGIN_ROOTS_ENV]),
      timeout: 600000,
    })
    assert.equal(created.status, 0, created.stderr)

    const pluginDir = join(out, 'plugins', ID)
    const load = spawnSync(
      process.execPath,
      [
        ...REGISTER,
        '-e',
        `import('${join(pluginDir, 'web/index.ts')}').then((m) => console.log(m.plugin.manifest.id))`,
      ],
      { cwd: repoRoot, encoding: 'utf8', env: envWithout(['SEPZOK_ASSEMBLY_ROOT', PLUGIN_ROOTS_ENV]), timeout: 120000 },
    )
    assert.equal(load.status, 0, load.stderr)
    assert.equal(load.stdout.trim().split('\n').pop(), ID)

    const suite = spawnSync(
      process.execPath,
      [...REGISTER, '--test', join(pluginDir, 'test/plugin.test.ts')],
      { cwd: repoRoot, encoding: 'utf8', env: envWithout(['SEPZOK_ASSEMBLY_ROOT', PLUGIN_ROOTS_ENV]), timeout: 120000 },
    )
    assert.equal(suite.status, 0, `${suite.stdout}\n${suite.stderr}`)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})
