import type { StudioHarnessPack } from '../harnessPacks/types.ts'
import { runAppAgent } from './app.ts'
import { runCodingAgent } from './coding.ts'
import { isMinicpmHarnessPack } from './minicpm.ts'
import type { StudioAgentRunInput } from './types.ts'

export async function runHarnessPack(
  pack: StudioHarnessPack,
  options: StudioAgentRunInput,
) {
  const input = { ...options, harnessPack: pack }
  if (pack.workspace === 'project' || pack.domain === 'coding') {
    return runCodingAgent(input)
  }
  if (
    isMinicpmHarnessPack(pack) ||
    pack.workspace === 'draw' ||
    pack.domain === 'draw' ||
    pack.workspace === 'skin' ||
    pack.domain === 'skin' ||
    pack.workspace === 'scene' ||
    pack.domain === 'scene' ||
    pack.workspace === 'play' ||
    pack.domain === 'play' ||
    pack.workspace === 'p3d' ||
    pack.domain === 'p3d'
  ) {
    throw new Error(`官方包已去掉：${pack.id}`)
  }
  return runAppAgent(input)
}
