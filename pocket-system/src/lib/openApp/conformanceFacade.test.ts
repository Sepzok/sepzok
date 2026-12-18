/**
 * Runs the sibling open-app shared conformance suite against the Sepzok
 * protocol facade (deterministic engines). Suite lives only in open-app/conformance.
 */
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, isAbsolute, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const here = dirname(fileURLToPath(import.meta.url))

/** Sibling of the main checkout. Worktrees keep their git dir in the main checkout. */
function resolveOpenAppRoot(): string {
  const repoRoot = execFileSync(
    'git',
    ['-C', here, 'rev-parse', '--show-toplevel'],
    { encoding: 'utf8' },
  ).trim()
  const common = execFileSync(
    'git',
    ['-C', repoRoot, 'rev-parse', '--git-common-dir'],
    { encoding: 'utf8' },
  ).trim()
  const commonAbs = isAbsolute(common) ? common : join(repoRoot, common)
  const mainCheckout = dirname(commonAbs)
  return join(dirname(mainCheckout), 'open-app')
}

const openAppRoot = resolveOpenAppRoot()
const siblingSuite =
  existsSync(join(openAppRoot, 'conformance/run.ts')) &&
  existsSync(join(openAppRoot, 'conformance/sepzok-facade.test.ts'))

describe('open-app conformance via Sepzok facade', () => {
  it('sibling suite is present and passes (incl. sepzok-facade)', {
    skip: !siblingSuite,
  }, () => {
    const result = spawnSync(
      'npx',
      ['tsx', '--test', 'conformance/conformance.test.ts', 'conformance/sepzok-facade.test.ts'],
      {
        cwd: openAppRoot,
        encoding: 'utf8',
        env: { ...process.env, FORCE_COLOR: '0' },
        timeout: 120_000,
      },
    )
    if (result.status !== 0) {
      assert.fail(
        `sibling conformance failed (status=${result.status}):\n${result.stdout}\n${result.stderr}`,
      )
    }
  })
})
