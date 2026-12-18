import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  canHostScanQr,
  canLiveScanQr,
  decodeQrImageData,
  normalizePasteScanText,
} from './hostQrScan.ts'

const here = path.dirname(fileURLToPath(import.meta.url))

const QR_PAYLOAD = 'POCKET-QR'
const QR_SIZE = 25
const QR_BITS =
  '0000000000000000000000000000000000000000000000000000111111101101001111111000010000010011110100000100001011101000100010111010000101110101111101011101000010111010110010101110100001000001010010010000010000111111101010101111111000000000000110110000000000001000101111110111110010000010001011011100001101000000111010001100111101100000110000111000111100110000001001110010111000001000000000000111011101011100001111111011101100110110000100000100011100001100000010111010101100101000100001011101000111001111110000101110100111001011000000010000010001001110010100001111111010101110110110000000000000000000000000000000000000000000000000000'

function rasterizeQrBits(bits: string, size: number, scale: number) {
  const width = size * scale
  const data = new Uint8ClampedArray(width * width * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dark = bits[y * size + x] === '1'
      const tone = dark ? 0 : 255
      for (let sy = 0; sy < scale; sy++) {
        for (let sx = 0; sx < scale; sx++) {
          const i = ((y * scale + sy) * width + x * scale + sx) * 4
          data[i] = tone
          data[i + 1] = tone
          data[i + 2] = tone
          data[i + 3] = 255
        }
      }
    }
  }
  return { data, width, height: width }
}

describe('hostQrScan', () => {
  it('live scan is unavailable without getUserMedia', () => {
    assert.equal(canLiveScanQr(), false)
  })

  it('is available with getUserMedia even without BarcodeDetector', () => {
    const nav = globalThis.navigator as Navigator & {
      mediaDevices?: { getUserMedia?: unknown }
    }
    const prevDevices = nav.mediaDevices
    try {
      Object.defineProperty(nav, 'mediaDevices', {
        configurable: true,
        value: {
          getUserMedia: async () => {
            throw new Error('not used')
          },
        },
      })
      assert.equal(typeof (globalThis as { BarcodeDetector?: unknown }).BarcodeDetector, 'undefined')
      assert.equal(canHostScanQr(), true)
    } finally {
      if (prevDevices) {
        Object.defineProperty(nav, 'mediaDevices', {
          configurable: true,
          value: prevDevices,
        })
      } else {
        delete (nav as { mediaDevices?: unknown }).mediaDevices
      }
    }
  })

  it('decodes a static QR image with jsQR', () => {
    const image = rasterizeQrBits(QR_BITS, QR_SIZE, 8)
    assert.equal(decodeQrImageData(image), QR_PAYLOAD)
  })

  it('scan and viewfinder chrome use theme tokens, not kraft hex', () => {
    const scan = readFileSync(path.join(here, 'hostQrScan.ts'), 'utf8')
    const camera = readFileSync(path.join(here, 'hostCameraSession.ts'), 'utf8')
    for (const src of [scan, camera]) {
      assert.doesNotMatch(src, /#f4f1ea|#ebe6dc|#fffdf8|#f6f1e8|#c45c26|#5c564c|#1c1914/)
      assert.match(src, /var\(--color-bg\)/)
      assert.match(src, /var\(--color-text\)/)
      assert.match(src, /var\(--color-bg-elevated\)/)
      assert.match(src, /var\(--color-text-muted\)/)
      assert.match(src, /var\(--color-border\)/)
    }
    assert.match(scan, /var\(--color-accent\)/)
  })

  it('normalizes pasted connection text and rejects empty', () => {
    assert.equal(normalizePasteScanText('  sepzok-device:v1:{"a":1}  '), 'sepzok-device:v1:{"a":1}')
    assert.equal(normalizePasteScanText(''), null)
    assert.equal(normalizePasteScanText('   '), null)
    assert.equal(normalizePasteScanText(null), null)
  })

  it('live and pick scan chrome offer album + paste; cancel paths keep scan open', () => {
    const scan = readFileSync(path.join(here, 'hostQrScan.ts'), 'utf8')
    assert.match(scan, /mountScanAlternateActions/)
    assert.match(scan, /chrome\.media\.scan\.pickAlbum/)
    assert.match(scan, /chrome\.media\.scan\.pasteText/)
    assert.match(scan, /readClipboardText/)
    assert.match(scan, /normalizePasteScanText/)
    // Album / camera cancel must not finish the whole scan as cancelled.
    assert.match(scan, /Cancelled picker — keep scan open/)
    assert.match(scan, /Cancelled camera capture — keep sheet open/)
    assert.match(scan, /chrome\.media\.scan\.pasteEmpty/)
    // detect viewfinder stays free of scan-only alternates.
    const camera = readFileSync(path.join(here, 'hostCameraSession.ts'), 'utf8')
    assert.doesNotMatch(camera, /mountScanAlternateActions/)
    assert.doesNotMatch(camera, /pasteText/)
  })
})
