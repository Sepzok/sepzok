// Source readers for tests and scripts that assert on split App / RunnerFrame roots.
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

const APP_PARTS = [
  'src/App.tsx',
  'src/app/useAppOpenRun.ts',
  'src/app/useAppHostBootIdle.ts',
]

const RUNNER_FRAME_PARTS = [
  'src/components/RunnerFrame.tsx',
  'src/components/runnerFrameOnMessage.ts',
  'src/components/runnerFrameBridgeIntent.ts',
  'src/components/buildRunnerFrameRuntimeDoc.ts',
  'src/components/runnerFrameTypes.ts',
]

function readJoined(rootDir, relPaths) {
  return relPaths.map((rel) => readFileSync(join(rootDir, rel), 'utf8')).join('\n')
}

/** App.tsx first, then useAppOpenRun, then useAppHostBootIdle. */
export function readAppSource(root = ROOT) {
  return readJoined(root, APP_PARTS)
}

/** RunnerFrame.tsx first, then split runner-frame modules. */
export function readRunnerFrameSource(root = ROOT) {
  return readJoined(root, RUNNER_FRAME_PARTS)
}

const LIBRARY_VIEW_PARTS = [
  'src/views/LibraryView.tsx',
  'src/views/library/LibraryStoreHeader.tsx',
  'src/views/library/LibraryStoreDialogs.tsx',
]

/** LibraryView.tsx first, then the store header and dialogs split out of it. */
export function readLibraryViewSource(root = ROOT) {
  return readJoined(root, LIBRARY_VIEW_PARTS)
}
