import { renderSVG } from 'uqr'

/** Encode join text as a crisp SVG QR (host UI; not a light-app API). */
export function encodeJoinQrSvg(text: string): string {
  return renderSVG(text, { boostEcc: true, border: 2, pixelSize: 4 })
}
