// Source readers for tests and scripts that assert on Studio source text.
// StudioView.tsx, studio.css and useStudioAgentRun.ts are being split into
// directories; these helpers return the concatenated text so assertions keep
// reading "the Studio view" instead of a single physical file.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

function listSourceFiles(dir) {
  if (!existsSync(dir)) return []
  const out = []
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...listSourceFiles(full))
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) {
      out.push(full)
    }
  }
  return out
}

function readJoined(rootFile, dir) {
  const parts = [readFileSync(rootFile, 'utf8')]
  for (const file of listSourceFiles(dir)) parts.push(readFileSync(file, 'utf8'))
  return parts.join('\n')
}

/** StudioView.tsx (composition root first) plus src/views/studio/view/**. */
export function readStudioViewSource(root = ROOT) {
  return readJoined(
    join(root, 'src/views/StudioView.tsx'),
    join(root, 'src/views/studio/view'),
  )
}

function expandCssImports(file, seen = new Set()) {
  if (seen.has(file)) throw new Error(`css @import cycle: ${file}`)
  seen.add(file)
  const text = readFileSync(file, 'utf8')
  return text.replace(
    /@import\s+(?:url\(\s*)?['"]([^'"]+)['"]\s*\)?\s*;?/g,
    (_match, rel) => expandCssImports(resolve(dirname(file), rel), new Set(seen)),
  )
}

/** src/styles/studio.css with every @import expanded in order. */
export function readStudioCss(root = ROOT) {
  return expandCssImports(join(root, 'src/styles/studio.css'))
}

/** useStudioAgentRun.ts plus src/views/studio/agentRun/**. */
export function readStudioAgentRunSource(root = ROOT) {
  return readJoined(
    join(root, 'src/views/studio/useStudioAgentRun.ts'),
    join(root, 'src/views/studio/agentRun'),
  )
}

/** The replay entry and its phase, registry, and cassette implementations. */
export function readCreateReplaySource(root = ROOT) {
  return [
    'createReplay.ts',
    'createReplayPhases.ts',
    'createReplayFixtureRegistry.ts',
    'createReplayCassette.ts',
  ].map((name) => readFileSync(join(root, 'src/lib/studio', name), 'utf8')).join('\n')
}
