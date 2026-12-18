/**
 * Studio capability packages stay behind the manifest.
 * Package names come from the manifest imports. Adding a package does not
 * require editing this script.
 */
import { readStudioCss, readStudioViewSource } from './lib/read-studio-source.mjs'
import { findStudioCapabilityIdLeaks } from './lib/studio-capability-id-leaks.mjs'
import { pluginDirs } from '../packages/plugin-tools/plugin-roots.mjs'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export {
  findStudioCapabilityIdLeaks,
  STUDIO_NO_CAPABILITY_ID_ROOTS,
} from './lib/studio-capability-id-leaks.mjs'

const isMain =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist') continue
    const abs = join(dir, name)
    const st = statSync(abs)
    if (st.isDirectory()) walk(abs, out)
    else if (/\.(tsx?|css|mjs)$/.test(name)) out.push(abs)
  }
  return out
}

function importedSpecs(text) {
  return [...text.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((match) => match[1])
}

function importsStem(text, stem) {
  return importedSpecs(text).some(
    (spec) =>
      spec === stem ||
      spec.startsWith(`${stem}/`) ||
      spec.includes(`/${stem}/`) ||
      spec.endsWith(`/${stem}`),
  )
}

function selectors(css) {
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const found = new Set()
  let i = 0
  while (i < noComments.length) {
    const open = noComments.indexOf('{', i)
    if (open < 0) break
    const head = noComments.slice(i, open).trim()
    if (head.startsWith('@')) {
      i = open + 1
      continue
    }
    for (const part of head.split(',')) {
      const sel = part.replace(/\s+/g, ' ').trim()
      if (sel) found.add(sel)
    }
    let depth = 1
    i = open + 1
    while (i < noComments.length && depth > 0) {
      if (noComments[i] === '{') depth += 1
      else if (noComments[i] === '}') depth -= 1
      i += 1
    }
  }
  return found
}

export function pluginViewImportProblems(root) {
  const problems = []
  for (const plugins of pluginDirs({ openRoot: root, assemblyRoot: null })) {
    for (const file of walk(plugins)) {
      if (!/\.tsx?$/.test(file) || /\.test\./.test(file)) continue
      const text = readFileSync(file, 'utf8')
      const relFile = relative(root, file).split('\\').join('/')
      for (const spec of importedSpecs(text)) {
        const direct = spec.includes('/views/') || spec.startsWith('views/')
        let resolvedUnderViews = false
        if (spec.startsWith('.')) {
          const target = relative(root, resolve(dirname(file), spec)).split('\\').join('/')
          resolvedUnderViews = target === 'src/views' || target.startsWith('src/views/')
        }
        if (direct || resolvedUnderViews) {
          problems.push(`${relFile} imports src/views`)
          break
        }
      }
    }
  }
  return problems
}

function run(root = resolve(dirname(fileURLToPath(import.meta.url)), '..')) {
  const manifestPath = join(root, 'src/studio-plugins/manifest.ts')
  const manifest = readFileSync(manifestPath, 'utf8')
  const specifiers = [
    ...manifest.matchAll(/from\s+['"]([^'"]+)['"]/g),
  ].map((match) => match[1])
  if (specifiers.length === 0) {
    console.error('check-light-app-plugin-boundary: manifest imports nothing')
    process.exit(1)
  }

  function packageDir(specifier) {
    const abs = resolve(dirname(manifestPath), specifier)
    return dirname(abs)
  }

  const packages = specifiers.map((specifier) => ({
    specifier,
    dir: packageDir(specifier),
    rel: relative(root, packageDir(specifier)),
  }))

  const srcFiles = walk(join(root, 'src'))
  let failed = false
  function fail(message) {
    failed = true
    console.error(message)
  }

  for (const problem of pluginViewImportProblems(root)) fail(problem)

  for (const pkg of packages) {
    const stem = pkg.rel.replace(/^src\//, '')
    for (const file of walk(pkg.dir)) {
      if (!/\.tsx?$/.test(file)) continue
      const text = readFileSync(file, 'utf8')
      if (
        importedSpecs(text).some(
          (spec) => spec.includes('/views/') || spec.startsWith('views/'),
        )
      ) {
        fail(`${relative(root, file)} imports src/views`)
      }
      for (const other of packages) {
        if (other.dir === pkg.dir) continue
        const otherStem = other.rel.replace(/^src\//, '')
        if (importsStem(text, otherStem)) {
          fail(`${relative(root, file)} imports ${other.rel}`)
        }
      }
    }
    pkg.stem = stem
  }

  const forbiddenRoots = [
    'src/lib/studio/agentCompanion.ts',
    'src/components/BaseChatPage.tsx',
    'src/components/AgentCompanionChrome.tsx',
  ]
  for (const file of srcFiles) {
    const rel = relative(root, file)
    if (rel === 'src/studio-plugins/manifest.ts') continue
    if (packages.some((pkg) => rel.startsWith(pkg.rel + '/') || rel === pkg.rel)) {
      continue
    }
    const inViews = rel.startsWith('src/views/')
    const forbidden = forbiddenRoots.includes(rel)
    if (!inViews && !forbidden) continue
    const text = readFileSync(file, 'utf8')
    for (const pkg of packages) {
      if (importsStem(text, pkg.stem)) {
        fail(`${rel} imports package ${pkg.rel}`)
      }
    }
  }

  const sheet = readFileSync(
    join(root, 'src/views/studio/StudioCreateSheet.tsx'),
    'utf8',
  )
  if (sheet.includes('registerCompanionPageBody')) {
    fail('StudioCreateSheet still calls registerCompanionPageBody')
  }
  const studioView = readStudioViewSource(root)
  for (const banned of [
    'CreateIdeaWorkbench',
    'confirmCreatePlan(',
    'VoxelPreview',
    'activateLightApp',
  ]) {
    if (studioView.includes(banned)) fail(`StudioView still contains ${banned}`)
  }

  const capabilityEntries = srcFiles.map((file) => ({
    rel: relative(root, file),
    text: readFileSync(file, 'utf8'),
  }))
  for (const rel of findStudioCapabilityIdLeaks(capabilityEntries)) {
    fail(
      `${rel} contains capability id "voxel" (use lib/studio/surfaceAllowance)`,
    )
  }

  const indexCss = readFileSync(join(root, 'src/index.css'), 'utf8')
  const studioCss = readStudioCss(root)
  const hostSelectors = selectors(studioCss)
  for (const pkg of packages) {
    for (const file of walk(pkg.dir)) {
      if (!file.endsWith('.css')) continue
      const rel = relative(root, file)
      if (indexCss.includes(`${pkg.stem}/`)) {
        fail(`index.css lists ${rel}`)
      }
      for (const sel of selectors(readFileSync(file, 'utf8'))) {
        if (hostSelectors.has(sel)) {
          fail(`selector ${sel} is in both studio.css and ${rel}`)
        }
      }
    }
  }

  if (failed) process.exit(1)
  console.log(`check-light-app-plugin-boundary: ${packages.length} packages`)
}

if (isMain) run()
