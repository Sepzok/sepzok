import { createSign, generateKeyPairSync, X509Certificate } from 'node:crypto'
import { packSignerCommonName } from './pack-signer-name.mjs'

function derLength(n) {
  if (n < 0x80) return Buffer.from([n])
  const bytes = []
  let v = n
  while (v > 0) {
    bytes.unshift(v & 0xff)
    v >>>= 8
  }
  return Buffer.from([0x80 | bytes.length, ...bytes])
}

function derTlv(tag, body) {
  const len = derLength(body.length)
  return Buffer.concat([Buffer.from([tag]), len, body])
}

function derSequence(...parts) {
  return derTlv(0x30, Buffer.concat(parts))
}

function derSet(inner) {
  return derTlv(0x31, inner)
}

function derExplicit(tag, inner) {
  return derTlv(0xa0 | tag, inner)
}

function derInteger(value) {
  let hex = BigInt(value).toString(16)
  if (hex.length % 2) hex = '0' + hex
  let bytes = Buffer.from(hex, 'hex')
  if (bytes[0] & 0x80) bytes = Buffer.concat([Buffer.from([0]), bytes])
  return derTlv(0x02, bytes)
}

function derBitString(payload) {
  return derTlv(0x03, Buffer.concat([Buffer.from([0x00]), payload]))
}

function derUtf8(text) {
  return derTlv(0x0c, Buffer.from(String(text), 'utf8'))
}

function derUtcTime(value) {
  return derTlv(0x17, Buffer.from(value, 'ascii'))
}

function derOid(dotted) {
  const parts = dotted.split('.').map((n) => Number(n))
  const body = []
  body.push(parts[0] * 40 + parts[1])
  for (let i = 2; i < parts.length; i++) {
    let n = parts[i]
    const stack = [n & 0x7f]
    n >>>= 7
    while (n > 0) {
      stack.push((n & 0x7f) | 0x80)
      n >>>= 7
    }
    for (let j = stack.length - 1; j >= 0; j--) body.push(stack[j])
  }
  return derTlv(0x06, Buffer.from(body))
}

function utcTime(date) {
  const p = (n) => String(n).padStart(2, '0')
  const yy = p(date.getUTCFullYear() % 100)
  return (
    yy +
    p(date.getUTCMonth() + 1) +
    p(date.getUTCDate()) +
    p(date.getUTCHours()) +
    p(date.getUTCMinutes()) +
    p(date.getUTCSeconds()) +
    'Z'
  )
}

function derName(cn) {
  const oid = derOid('2.5.4.3')
  const value = derUtf8(cn)
  return derSequence(derSet(derSequence(oid, value)))
}

const sha256WithRsaAlgorithm = derSequence(
  derOid('1.2.840.113549.1.1.11'),
  Buffer.from([0x05, 0x00]),
)

export function createPlayerPackKeyPair() {
  return generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'der' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  })
}

export function selfSignedPlayerCertDer(privateKeyPem, publicKeyDer, commonName, years = 20) {
  const now = new Date()
  const notAfter = new Date(now)
  notAfter.setUTCFullYear(notAfter.getUTCFullYear() + years)
  const serial = BigInt(Date.now())
  const name = derName(commonName)
  const tbs = derSequence(
    derExplicit(0, derInteger(2n)),
    derInteger(serial),
    sha256WithRsaAlgorithm,
    name,
    derSequence(derUtcTime(utcTime(now)), derUtcTime(utcTime(notAfter))),
    name,
    publicKeyDer,
  )
  const sign = createSign('SHA256')
  sign.update(tbs)
  const signature = sign.sign(privateKeyPem)
  return derSequence(tbs, sha256WithRsaAlgorithm, derBitString(signature))
}

export function pemEncode(kind, der) {
  const b64 = Buffer.from(der).toString('base64')
  const lines = b64.match(/.{1,64}/g) || []
  return `-----BEGIN ${kind}-----\n${lines.join('\n')}\n-----END ${kind}-----\n`
}

export function createPlayerPackPem(commonName) {
  const pair = createPlayerPackKeyPair()
  const certDer = selfSignedPlayerCertDer(
    pair.privateKey,
    pair.publicKey,
    packSignerCommonName(commonName),
  )
  return {
    keyPem: pair.privateKey,
    certPem: pemEncode('CERTIFICATE', certDer),
    cert: new X509Certificate(certDer),
  }
}
