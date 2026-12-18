import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, realpathSync, rmSync, symlinkSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'

// Exercise the real tools with the current sources, including unstaged edits.
function cloneCurrent(source, root, extraRoots) {
  const repo = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: source, encoding: 'utf8' }).trim()
  execFileSync('git', ['clone', '-q', '--shared', '--no-checkout', repo, root])
  // Guards enumerate the source index, including staged additions and renames.
  // The shared clone can read those blobs. Keep unstaged edits out of its index.
  const entries = execFileSync('git', ['ls-files', '--stage', '-z'], {
    cwd: source, maxBuffer: 64 * 1024 * 1024,
  })
  execFileSync('git', ['read-tree', '--empty'], { cwd: root })
  execFileSync('git', ['update-index', '-z', '--index-info'], { cwd: root, input: entries })
  execFileSync('git', ['checkout-index', '--all'], { cwd: root })
  const gitPaths = (args) => execFileSync('git', args, { cwd: source, encoding: 'utf8' })
    .split('\0').filter(Boolean)
  const changed = gitPaths(['diff', '--relative', '--no-renames', '--name-only', '-z', 'HEAD'])
  const added = gitPaths(['ls-files', '-o', '--exclude-standard', '-z', '--', ...extraRoots])
  for (const rel of [...changed, ...added]) {
    if (rel === 'plugins' || rel === 'channels') continue
    const from = join(source, rel)
    const to = join(root, rel)
    const stat = lstatSync(from, { throwIfNoEntry: false })
    if (stat?.isDirectory()) continue
    rmSync(to, { force: true })
    if (!stat) continue
    mkdirSync(dirname(to), { recursive: true })
    if (stat.isSymbolicLink()) symlinkSync(readlinkSync(from), to)
    else if (stat.isFile()) copyFileSync(from, to)
  }
}

// Open and assembled Android outputs differ (preview flavors and method tables).
// Never regenerate either set in the developer's checkout during the other test.
export function channelCheckout(base, source, assembly = null) {
  const root = join(realpathSync(base), 'checkout', 'pocket-system')
  if (existsSync(root)) return root
  cloneCurrent(source, root, ['packages', 'scripts', 'src'])
  symlinkSync(join(source, 'node_modules'), join(root, 'node_modules'), 'dir')
  // The fixture has its own channel files. A developer's release locks must
  // not choose the plugin revisions used by an external sample channel.
  function mount(from, to, pluginRepo) {
    for (const name of ['plugins', 'channels']) {
      const target = join(to, name)
      if (lstatSync(target, { throwIfNoEntry: false })?.isSymbolicLink()) rmSync(target)
      if (existsSync(target)) continue
      if (name === 'plugins') {
        // Gradle resolves real paths and the layout guard uses git ls-files.
        // Keep the sibling layout and plugin index inside the fixture.
        const repo = join(dirname(to), pluginRepo)
        cloneCurrent(dirname(realpathSync(join(from, name))), repo, [name])
        symlinkSync(relative(to, join(repo, name)), target, 'dir')
        continue
      }
      mkdirSync(target)
      for (const file of readdirSync(join(from, name))) {
        if (file.endsWith('.json')) copyFileSync(realpathSync(join(from, name, file)), join(target, file))
      }
    }
  }
  mount(source, root, 'sepzok-plugins')
  if (assembly) {
    const mirror = join(base, 'assembly')
    mkdirSync(mirror)
    mount(assembly, mirror, 'external-plugin-fixture')
    for (const name of ['apple', 'android', 'catalog', 'private', 'plugin-contract']) {
      symlinkSync(join(assembly, name), join(mirror, name), 'dir')
    }
  }
  return root
}

export function prepareOpenAndroid(root, env) {
  // The two catalogs are shared by both builds. A stale source must still fail
  // when preparing the open-only Gradle documents and method table.
  const shared = [
    'src/lib/androidHostPlugins.generated.ts',
    'apps/mobile-shell/android/plugin-api/src/main/kotlin/app/sepzok/plugin/AbsentCatalog.generated.kt',
  ]
  const before = shared.map((file) => readFileSync(join(root, file)))
  execFileSync(process.execPath, [join(root, 'packages/plugin-tools/write-android-modules.mjs')], {
    cwd: root, env, encoding: 'utf8',
  })
  for (const [i, file] of shared.entries()) {
    if (!readFileSync(join(root, file)).equals(before[i])) throw new Error(`open catalog drift: ${file}`)
  }
}
