import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const runDir = join(here, '../../views/studio/agentRun')

describe('StudioRunBackend', () => {
  it('agentRun modules use scope.studioBackend instead of re-probing native', () => {
    for (const name of [
      '02-buildEventPorts.ts',
      'executeStudioAgentRun.ts',
      '04-askContinue.ts',
      '06-send.ts',
      '08-foregroundResume.ts',
    ]) {
      const src = readFileSync(join(runDir, name), 'utf8')
      assert.doesNotMatch(src, /isStudioAgentNativeAvailable\s*\(/)
      assert.match(src, /scope\.studioBackend/)
    }
    const runAgent = readFileSync(join(runDir, '03-runAgent.ts'), 'utf8')
    assert.doesNotMatch(runAgent, /isStudioAgentNativeAvailable\s*\(/)
    assert.match(runAgent, /executeStudioAgentRun\(scope/)
  })

  it('useStudioAgentRun resolves the backend once', () => {
    const src = readFileSync(
      join(here, '../../views/studio/useStudioAgentRun.ts'),
      'utf8',
    )
    assert.match(src, /resolveStudioRunBackend\(\)/)
    assert.match(src, /useMemo\(\(\) => resolveStudioRunBackend\(\), \[\]\)/)
  })
})
