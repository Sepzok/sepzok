/**
 * Parse pairing payloads: JSON, pairing URL, or raw qrcode key.
 */
function parsePairingUrl(text) {
  var u
  try {
    u = new URL(String(text || '').trim())
  } catch (e) {
    throw new Error('看不出这是登录码')
  }
  var marker = '/v1/openclaw-weixin/q/'
  var i = u.pathname.indexOf(marker)
  if (i >= 0) {
    var key = decodeURIComponent(u.pathname.slice(i + marker.length).split('/')[0] || '').trim()
    if (!key) throw new Error('这个码不完整')
    return {
      qrcode: key,
      img: String(text).trim(),
      baseurl: u.origin + u.pathname.slice(0, i),
    }
  }
  var parts = u.pathname.split('/').filter(Boolean)
  var qIdx = parts.lastIndexOf('q')
  if (qIdx >= 0 && parts[qIdx + 1]) {
    return {
      qrcode: decodeURIComponent(parts[qIdx + 1]).trim(),
      img: String(text).trim(),
      baseurl: '',
    }
  }
  throw new Error('看不出这是登录码')
}

function parseQrInput(raw) {
  var text = String(raw || '').trim()
  if (!text) throw new Error('还没有登录码')
  if (text.charAt(0) === '{') {
    var parsed
    try {
      parsed = JSON.parse(text)
    } catch (e) {
      throw new Error('这段内容看不懂')
    }
    var row = parsed && typeof parsed === 'object' ? parsed.data || parsed.result || parsed : null
    if (!row || typeof row !== 'object') throw new Error('这段内容看不懂')
    var qrcode = String(row.qrcode || row.qrcode_key || row.key || '').trim()
    var img = String(row.qrcode_img_content || row.qrcodeImgContent || row.url || '').trim()
    if (!qrcode && img) {
      try {
        return parsePairingUrl(img)
      } catch (e) {}
    }
    if (!qrcode) throw new Error('这段内容里没有登录码')
    return {
      qrcode: qrcode,
      img: img,
      baseurl: String(row.baseurl || row.baseUrl || '').trim(),
    }
  }
  if (/^https?:\/\//i.test(text)) return parsePairingUrl(text)
  if (/^[A-Za-z0-9_-]{8,256}$/.test(text)) return { qrcode: text, img: '', baseurl: '' }
  throw new Error('看不出这是登录码')
}

function inferApiBase(img, fallback) {
  if (!img) return fallback || ''
  try {
    var parsed = parsePairingUrl(img)
    return parsed.baseurl || fallback || ''
  } catch (e) {
    try {
      return new URL(img).origin
    } catch (err) {
      return fallback || ''
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { parseQrInput, inferApiBase, parsePairingUrl }
}
