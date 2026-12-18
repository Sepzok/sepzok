export type IconRasterRequest = {
  id: number
  svg: string
  size: number
}

export type IconRasterResponse =
  | { id: number; png: string }
  | { id: number; error: string }

type WorkerScope = {
  onmessage: ((ev: MessageEvent<IconRasterRequest>) => void) | null
  postMessage(message: IconRasterResponse): void
}

const worker = self as unknown as WorkerScope

function bytesToBase64(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]!)
  }
  return btoa(bin)
}

async function rasterSvg(svg: string, size: number): Promise<string> {
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
  const bitmap = await createImageBitmap(blob)
  const canvas = new OffscreenCanvas(size, size)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('OffscreenCanvas 2d unavailable')
  ctx.clearRect(0, 0, size, size)
  ctx.drawImage(bitmap, 0, 0, size, size)
  bitmap.close()
  const out = await canvas.convertToBlob({ type: 'image/png' })
  const buf = await out.arrayBuffer()
  return bytesToBase64(new Uint8Array(buf))
}

worker.onmessage = (ev: MessageEvent<IconRasterRequest>) => {
  const msg = ev.data
  void rasterSvg(msg.svg, msg.size)
    .then((png) => {
      worker.postMessage({ id: msg.id, png })
    })
    .catch((err) => {
      const error = err instanceof Error ? err.message : String(err ?? 'raster failed')
      worker.postMessage({ id: msg.id, error })
    })
}
