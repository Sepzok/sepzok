import { it } from 'node:test'
import { itAssembledFrom } from '../../../packages/plugin-tools/assembly-mode.mjs'

/**
 * Cases that need units from the private assembly (account, official AI access, cloud ASR and TTS, …).
 * They run when SEPZOK_ASSEMBLY_ROOT is set. Open-only mode skips them with
 * `open-only mode: no assembly root`.
 */
export const itAssembled: typeof it = itAssembledFrom(it) as typeof it
