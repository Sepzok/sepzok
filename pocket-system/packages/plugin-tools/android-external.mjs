/**
 * Builds one external Android channel. The channel's build document goes under its own
 * external root (`<root>/generated/android/channel-build-<id>.json`), never into the
 * open or assembly documents. Then Gradle runs with that document.
 *
 * Usage: npm run android:external -- <channelId> [--write-only] [--check] [--release] [--task <gradle task>]
 *   --write-only  write the document and stop before Gradle
 *   --check       compare the document on disk with the expected content and stop
 *   --release     default task uses the Release build type (Debug otherwise)
 *   --task        run this Gradle task instead of :app:assemble<Flavor><BuildType>
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveAssemblyRoot } from './assembly-root.mjs'
import { androidModuleMap } from './check.mjs'
import { ensureChannelCatalogLoaded, externalAndroidDocument, stableJson, writeChannelDocuments } from './android-channel-build.mjs'
import { pluginLockCommitErrors } from './plugin-lock.mjs'
import { lockCarrierPaths, pluginRoots } from './plugin-roots.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const USAGE =
  'usage: npm run android:external -- <channelId> [--write-only] [--check] [--release] [--task <gradle task>]'

function cap(value) {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

export function parseArgs(argv) {
  let id = null
  const opts = { id: '', writeOnly: false, check: false, release: false, task: null }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--write-only') opts.writeOnly = true
    else if (arg === '--check') opts.check = true
    else if (arg === '--release') opts.release = true
    else if (arg === '--task') {
      const value = argv[i + 1]
      if (value === undefined || value.startsWith('--')) throw new Error('--task needs a gradle task name')
      opts.task = value
      i += 1
    } else if (arg.startsWith('--')) throw new Error(`unknown option ${arg}; ${USAGE}`)
    else if (id === null) id = arg
    else throw new Error(`unexpected argument ${arg}; ${USAGE}`)
  }
  if (!id) throw new Error(USAGE)
  if (opts.writeOnly && opts.check) throw new Error('--write-only and --check cannot be combined')
  opts.id = id
  return opts
}

/** Returns the process exit code. */
export function runExternalAndroid(argv, openRoot = join(here, '../..')) {
  const opts = parseArgs(argv)
  const roots = { openRoot, assemblyRoot: resolveAssemblyRoot(openRoot) }
  // A channel build checks lock commits. A local plugin:check does not, unless
  // SEPZOK_PLUGIN_LOCK_VERIFY=1 is set. No lock file means there is nothing to compare.
  const commitErrors = pluginLockCommitErrors(lockCarrierPaths(pluginRoots(roots)))
  if (commitErrors.length) throw new Error(commitErrors.join('\n'))
  const { expected, errors } = androidModuleMap(roots)
  if (errors.length) throw new Error(errors.join('\n'))
  const file = externalAndroidDocument(roots, expected, opts.id)

  if (opts.check) {
    const now = existsSync(file.path) ? readFileSync(file.path, 'utf8') : ''
    if (now !== stableJson(file.document)) {
      throw new Error(`channel build drift ${file.path}; run npm run android:external -- ${opts.id} --write-only`)
    }
    console.log(`channel build ok ${file.path}`)
    return 0
  }

  writeChannelDocuments([file])
  console.log(`wrote ${file.path}`)
  if (opts.writeOnly) return 0

  const flavor = file.gradleFlavors[0]
  const buildType = opts.release ? 'Release' : 'Debug'
  const task = opts.task || `:app:assemble${cap(flavor)}${buildType}`
  const android = join(openRoot, 'apps/mobile-shell/android')
  // Android Studio's JBR; a shell JAVA_HOME on a newer Homebrew JDK breaks the Android build.
  const jbr = '/Applications/Android Studio.app/Contents/jbr/Contents/Home'
  const javaHome = existsSync(join(jbr, 'bin/java')) ? jbr : process.env.JAVA_HOME || ''
  const run = spawnSync('gradle', [`-Ppocket.channelBuild=${file.path}`, task, '--console=plain'], {
    cwd: android,
    stdio: 'inherit',
    env: {
      ...process.env,
      ...(javaHome ? { JAVA_HOME: javaHome, PATH: `${javaHome}/bin:${process.env.PATH || ''}` } : {}),
      VITE_CHANNEL_ID: opts.id,
    },
  })
  if (run.error) throw run.error
  return run.status ?? 1
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    if (resolveAssemblyRoot()) await ensureChannelCatalogLoaded()
    process.exit(runExternalAndroid(process.argv.slice(2)))
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err))
    process.exit(1)
  }
}
