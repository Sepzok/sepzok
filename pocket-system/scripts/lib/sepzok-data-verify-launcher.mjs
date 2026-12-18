import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const VERIFY_APP_MARKER = 'pocket-desktop-agent-kit: verify-app'
export const VERSION_APP_MARKER = 'pocket-desktop-agent-kit: version-app'

/**
 * Thin launcher written into the data root. Points at this checkout's script
 * via absolute paths rewritten on each seed.
 * @param {string} repoRoot
 * @param {{ marker: string, scriptRel: string, missingError: string, missingMessage: string, npmHint: string }} opts
 */
export function buildDataRootLauncherSource(repoRoot, opts) {
  const root = String(repoRoot || '').replace(/\\/g, '/')
  const script = `${root}/${opts.scriptRel}`
  const register = `${root}/scripts/register-ts-resolve.mjs`
  return `// ${opts.marker}
// Rewritten on each kit seed. Do not hand-edit.
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO_SCRIPT = ${JSON.stringify(script)}
const REPO_REGISTER = ${JSON.stringify(register)}
const DATA_ROOT = dirname(fileURLToPath(import.meta.url))

if (!existsSync(REPO_SCRIPT) || !existsSync(REPO_REGISTER)) {
  process.stdout.write(
    JSON.stringify({
      ok: false,
      error: ${JSON.stringify(opts.missingError)},
      message: ${JSON.stringify(opts.missingMessage)},
      script: REPO_SCRIPT,
    }) + '\\n',
  )
  process.exit(1)
}

const result = spawnSync(
  process.execPath,
  [
    '--import',
    REPO_REGISTER,
    '--experimental-strip-types',
    REPO_SCRIPT,
    '--root',
    DATA_ROOT,
    ...process.argv.slice(2),
  ],
  { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 },
)

if (result.stdout) process.stdout.write(result.stdout)
if (result.stderr) process.stderr.write(result.stderr)
if (result.error) {
  process.stdout.write(
    JSON.stringify({
      ok: false,
      error: 'launcher_spawn_failed',
      message: result.error.message,
    }) + '\\n',
  )
  process.exit(1)
}
process.exit(result.status == null ? 1 : result.status)
`
}

/**
 * @param {string} repoRoot absolute path to pocket-system checkout
 */
export function buildVerifyAppLauncherSource(repoRoot) {
  return buildDataRootLauncherSource(repoRoot, {
    marker: VERIFY_APP_MARKER,
    scriptRel: 'scripts/sepzok-data-verify.mjs',
    missingError: 'verifier_missing',
    missingMessage:
      'Sepzok verify script not found for this checkout. Open the Sepzok repo (Vite / npm run dev:macos-store) so the kit can re-seed, or run npm run sepzok-data:verify from the repo.',
    npmHint: 'sepzok-data:verify',
  })
}

/**
 * @param {string} repoRoot
 */
export function buildVersionAppLauncherSource(repoRoot) {
  return buildDataRootLauncherSource(repoRoot, {
    marker: VERSION_APP_MARKER,
    scriptRel: 'scripts/sepzok-data-version.mjs',
    missingError: 'versioner_missing',
    missingMessage:
      'Sepzok version script not found for this checkout. Open the Sepzok repo (Vite / npm run dev:macos-store) so the kit can re-seed, or run npm run sepzok-data:version from the repo.',
    npmHint: 'sepzok-data:version',
  })
}

export function defaultRepoRootFromKitModule() {
  return join(dirname(fileURLToPath(import.meta.url)), '../..')
}

export { existsSync }
