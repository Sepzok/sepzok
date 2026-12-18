/**
 * Pre-send intercept: detect HTTP gateway share in text / QR images.
 * Does not open UI — caller opens modal with requestHttpGatewaySetup.
 */
import { decodeQrDataUrl } from '../runtime/hostQrScan.ts'
import {
  extractHttpGatewayShare,
  parseHttpGatewayShare,
  stripHttpGatewayShare,
  type HttpGatewayShareDraft,
} from './httpGatewayShare.ts'

export type StudioSendImage = { dataUrl: string; name?: string }

export type InterceptStudioHttpGatewayResult = {
  /** Draft to open in setup modal; null if no gateway payload. */
  draft: HttpGatewayShareDraft | null
  /** Text after stripping share payloads. */
  text: string
  /** Images that are not gateway QR payloads. */
  images: StudioSendImage[]
}

export async function interceptStudioHttpGatewaySend(input: {
  text: string
  images?: StudioSendImage[]
}): Promise<InterceptStudioHttpGatewayResult> {
  let text = String(input.text || '')
  const images = [...(input.images || [])]
  let draft: HttpGatewayShareDraft | null = null

  const fromText = extractHttpGatewayShare(text)
  if (fromText?.ok) {
    draft = fromText.draft
    text = stripHttpGatewayShare(text, fromText.matchedText)
  }

  const kept: StudioSendImage[] = []
  for (const img of images) {
    if (!img.dataUrl) {
      kept.push(img)
      continue
    }
    let qr: string | null = null
    try {
      qr = await decodeQrDataUrl(img.dataUrl)
    } catch {
      qr = null
    }
    if (!qr) {
      kept.push(img)
      continue
    }
    const parsed = parseHttpGatewayShare(qr)
    if (!parsed.ok) {
      kept.push(img)
      continue
    }
    if (!draft) draft = parsed.draft
    // drop gateway QR image from agent attachments
  }

  return { draft, text, images: kept }
}
