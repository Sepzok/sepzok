import type { AppFileMap } from '../../types.ts'
import { assertWorkspaceFileBudget } from '../agent/tools/execute/fileTools.ts'
import { bytesToBase64 } from '../bytes.ts'
import { downloadArtMediaBlob, listArtMedia } from '../cloud/index.ts'
import type { EnsureArtMediaResult } from './types.ts'

function toDataUrl(mime: string, bytes: Uint8Array): string {
  return `data:${mime};base64,${bytesToBase64(bytes)}`
}

/**
 * Ensure ops-curated art media is present in workspace.files as a data URL
 * string at assets/{id}.{ext}. Relative ./assets/*.png is invalid in srcdoc —
 * apps must use the data URL content (read_file / paste into img.src).
 */
export async function ensureWorkspaceArtMedia(
  files: AppFileMap,
  mediaId: string,
  options?: { overwrite?: boolean },
): Promise<EnsureArtMediaResult> {
  const id = mediaId.trim()
  if (!id) throw new Error('ensure_art_media: id 必填')

  const items = await listArtMedia()
  const meta = items.find((m) => m.id === id)
  if (!meta) {
    throw new Error(
      `未知美术资源：${id}。请先 list_art_media（Ops 上传的散资源，非 asset-kit）`,
    )
  }

  const workspacePath = `assets/${meta.id}.${meta.ext}`
  const existing = files[workspacePath]
  const previousBody = typeof existing === 'string' ? existing : null
  if (
    typeof existing === 'string' &&
    existing.length > 0 &&
    !options?.overwrite
  ) {
    return {
      id: meta.id,
      workspacePath,
      mime: meta.mime,
      ext: meta.ext,
      bytes: meta.bytes,
      sha256: meta.sha256,
      written: false,
      dataUrlPreview: existing.slice(0, 64),
    }
  }

  const { body, sha256, mime } = await downloadArtMediaBlob(meta.id)
  const dataUrl = toDataUrl(mime || meta.mime, body)
  assertWorkspaceFileBudget(workspacePath, dataUrl)
  files[workspacePath] = dataUrl

  return {
    id: meta.id,
    workspacePath,
    mime: mime || meta.mime,
    ext: meta.ext,
    bytes: body.byteLength,
    sha256: sha256 || meta.sha256,
    written: true,
    previousBody,
    dataUrlPreview: dataUrl.slice(0, 64),
  }
}
