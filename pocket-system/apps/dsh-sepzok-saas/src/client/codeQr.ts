import { renderSVG } from 'uqr'

/** Encode connection-code text as SVG QR (plugin UI; mirrors host joinQr). */
export function encodeCodeQrSvg(text: string): string {
  return renderSVG(text, { boostEcc: true, border: 2, pixelSize: 4 })
}
