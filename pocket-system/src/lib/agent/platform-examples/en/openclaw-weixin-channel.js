/**
 * Sepzok platform example: CloudBase computer-chat weixin channel
 * Source of truth for Agent tool read_platform_example id=openclaw-weixin-channel
 * Sandboxed fetch to Sepzok cloud (Origin: null is allowed
 * on /v1/openclaw-weixin/* and /ilink/bot/*).
 *
 * Scan the pairing QR (pairing URL), then claim.
 * API root: pairing URL, else sepzok.cloud.getApiBase() — never a typed URL.
 * Scan live: sepzok.media.scanQr (host preview decodes; no BarcodeDetector required).
 * Fallback: sepzok.media.pick then BarcodeDetector if present, else paste JSON
 * { qrcode, qrcode_img_content }.
 * Do not rely on iframe getUserMedia / <input type=file> — OEM WebViews fail often.
 * After claim, publish to sepzok.connections (kind openclaw) so Kouxin and
 * later apps can reuse the pairing — see connections-reuse.
 * Chat send is still text on the channel; show picked images locally.
 */

function hasSepzokMedia() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.media &&
    typeof sepzok.media.pick === 'function'
  )
}

async function scanPairingQr() {
  if (!hasSepzokMedia() || typeof sepzok.media.scanQr !== 'function') {
    return null
  }
  var scanned = await sepzok.media.scanQr()
  if (!scanned || scanned.cancelled) return null
  return scanned.rawValue || null
}

async function pickScanImage(source) {
  if (!hasSepzokMedia()) {
    throw new Error('sepzok.media is not available here (needs the album/camera plugin)')
  }
  var result = await sepzok.media.pick({
    source: source === 'camera' ? 'camera' : 'album',
    maxCount: 1,
    purpose: 'display',
  })
  var image = result && result.images && result.images[0]
  if (!image || !image.dataUrl) return null
  return image
}

async function decodeQr(source) {
  if (typeof BarcodeDetector !== 'function') {
    throw new Error('This environment cannot decode a code; paste JSON')
  }
  var codes = await new BarcodeDetector({ formats: ['qr_code'] }).detect(source)
  if (!codes[0] || !codes[0].rawValue) throw new Error('No QR code was recognized')
  return codes[0].rawValue
}

function parsePairingPayload(raw) {
  var text = String(raw || '').trim()
  if (text.charAt(0) === '{') {
    var row = JSON.parse(text)
    row = row.data || row.result || row
    return { qrcode: String(row.qrcode || ''), img: String(row.qrcode_img_content || '') }
  }
  var u = new URL(text)
  var marker = '/v1/openclaw-weixin/q/'
  var i = u.pathname.indexOf(marker)
  if (i < 0) throw new Error('Not a channel pairing link')
  return {
    qrcode: u.pathname.slice(i + marker.length).split('/')[0],
    img: text,
    apiBase: u.origin + u.pathname.slice(0, i),
  }
}

function hostApiBase() {
  if (typeof sepzok === 'undefined' || !sepzok.cloud || typeof sepzok.cloud.getApiBase !== 'function') {
    return ''
  }
  return String(sepzok.cloud.getApiBase() || '').replace(/\/$/, '')
}

function resolveClaimBase(parsed) {
  var fromQr = parsed && (parsed.apiBase || parsed.baseurl)
  if (fromQr) return String(fromQr).replace(/\/$/, '')
  var host = hostApiBase()
  if (!host) throw new Error('Cannot reach the online service. Sign in in Settings first.')
  return host
}

async function claimOpenClawQr(parsed) {
  var qrcode = parsed && parsed.qrcode
  var res = await fetch(resolveClaimBase(parsed) + '/v1/openclaw-weixin/claim', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ qrcode: qrcode }),
  })
  var data = await res.json()
  if (!res.ok) throw new Error(data.message || data.error || 'claim failed')
  if (typeof sepzok !== 'undefined' && sepzok.connections) {
    sepzok.connections.publish({
      kind: 'openclaw',
      id: 'openclaw',
      label: 'Desktop assistant',
      payload: {
        qrcode: qrcode,
        apiBase: resolveClaimBase(parsed),
        userToken: data.userToken || '',
      },
    })
  }
  return data
}

void scanPairingQr
void pickScanImage
void decodeQr
void parsePairingPayload
void claimOpenClawQr
