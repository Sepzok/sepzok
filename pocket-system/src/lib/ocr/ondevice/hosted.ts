import { MODELSCOPE_RESOLVE_BASE } from '../../llm/ondevice/hosted.ts'
import { OCR_PINNED_REVISION } from './packs.generated.ts'

const PINNED_REVISION = OCR_PINNED_REVISION

/** RapidAI/RapidOCR files pinned to the published tag (not floating master). */
export function rapidOcrModelScopeUrl(repoPath: string): string {
  const path = repoPath.replace(/^\/+/, '').trim()
  const encoded = path
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/')
  return `${MODELSCOPE_RESOLVE_BASE}/RapidAI/RapidOCR/resolve/${PINNED_REVISION}/${encoded}`
}
