import { spawnSync } from 'node:child_process'
import { availableParallelism } from 'node:os'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// Both scaffolding suites invoke write-generated.mjs in this checkout. Keep
// them apart from each other and from readers of the generated registries.
const writers = new Set([
  'packages/plugin-tools/external-plugin-web.test.mjs',
  'packages/plugin-tools/new.test.mjs',
].map((file) => resolve(file)))

export function runPluginTests(files, spawn = spawnSync) {
  if (!files.length) throw new Error('Missing plugin test files')
  const serial = []
  const parallel = []
  for (const file of files) {
    if (writers.has(resolve(file))) serial.push(file)
    else parallel.push(file)
  }

  let failed = false
  const limit = Math.max(1, Math.min(4, availableParallelism() - 1))
  // Check for stale generated files before scaffolding can rewrite them.
  for (const [group, concurrency] of [[parallel, limit], [serial, 1]]) {
    if (!group.length) continue
    const result = spawn(process.execPath, [
      '--import', './scripts/register-plugin-test.mjs', '--experimental-strip-types',
      '--test', `--test-concurrency=${concurrency}`, ...group,
    ], { stdio: 'inherit' })
    if (result.error) throw result.error
    if (result.signal) throw new Error(`Plugin tests interrupted by ${result.signal}`)
    if (result.status !== 0) failed = true
  }
  return failed ? 1 : 0
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = runPluginTests(process.argv.slice(2))
}
