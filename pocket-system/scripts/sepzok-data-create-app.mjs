import { runCreateAppCli } from './lib/sepzok-data-app-create.mjs'
import { resolvePocketDataDir } from './lib/sepzok-data-host.mjs'
import { resolveWorkspaceTreeRoot } from './lib/sepzok-data-workspace.mjs'

const code = runCreateAppCli(process.argv.slice(2), {
  root: resolveWorkspaceTreeRoot(resolvePocketDataDir()),
})
process.exit(code)
