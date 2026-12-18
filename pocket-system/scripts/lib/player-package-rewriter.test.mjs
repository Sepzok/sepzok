import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  ALERT_FIRE,
  LABEL_PLACEHOLDER,
  LEGACY_PLACEHOLDER_PACKAGE,
  GUEST_USER_SEGMENT,
  LEGACY_ZAOGET_PLACEHOLDER_PACKAGE,
  PLACEHOLDER_PACKAGE,
  PLACEHOLDER_VERSION_CODE,
  PLACEHOLDER_VERSION_NAME,
  REMIND_FIRE,
  countAscii,
  packageNameFor,
  padLabel,
  padLabelUtf16,
  padVersionName,
  protectedActionsUnchanged,
  repairDexHeader,
  replaceIntLe,
  replaceUtf8SameLength,
  replaceUtf8StringPoolEntry,
  rewritePlayerIdentity,
  rewriteVersionName,
} from './player-package-rewriter.mjs'

describe('player package rewriter', () => {
  it('packageNameIsPlaceholderLength', () => {
    const name = packageNameFor('acct', 'note-1', 30)
    assert.equal(PLACEHOLDER_PACKAGE, 'app.xxxxxxxx.play.x00000000000')
    assert.equal(Buffer.byteLength(PLACEHOLDER_PACKAGE, 'utf8'), 30)
    assert.equal(Buffer.byteLength(LEGACY_PLACEHOLDER_PACKAGE, 'utf8'), 28)
    assert.equal(Buffer.byteLength(LEGACY_ZAOGET_PLACEHOLDER_PACKAGE, 'utf8'), 28)
    assert.equal(Buffer.byteLength(name, 'utf8'), 30)
    assert.equal(name.startsWith('app.u'), true)
    assert.equal(name.includes('.play.x'), true)
    assert.equal(name.includes('sepzap'), false)
    assert.equal(name.includes('pocket'), false)
    assert.match(name.slice(name.lastIndexOf('.') + 1)[0], /[a-z]/)
    assert.notEqual(name, PLACEHOLDER_PACKAGE)
  })

  it('packageNameUsesStableAccountHashNotDisplayName', () => {
    const a = packageNameFor('user-42', 'note-1', 30)
    const b = packageNameFor('user-42', 'note-1', 30)
    const other = packageNameFor('user-99', 'note-1', 30)
    assert.equal(a, b)
    assert.notEqual(a, other)
    assert.equal(a.includes('阿饼'), false)
    assert.equal(packageNameFor('阿饼', 'note-1', 30).includes('阿饼'), false)
    const guest = packageNameFor('', 'note-1', 30)
    assert.equal(guest.startsWith(`app.${GUEST_USER_SEGMENT}.play.x`), true)
    const legacy = packageNameFor('user-42', 'note-1', 28)
    assert.equal(Buffer.byteLength(legacy, 'utf8'), 28)
    assert.equal(
      a.slice('app.'.length, a.indexOf('.play.x')).slice(0, 6),
      legacy.slice('app.'.length, legacy.indexOf('.play.x')),
    )
    assert.equal(legacy.includes('sepzap'), false)
    assert.equal(legacy.includes('pocket'), false)
  })

  it('sameLengthRewriteChangesPackageAndAuthority', () => {
    const seed = Buffer.from(PLACEHOLDER_PACKAGE + '.fileprovider', 'utf8')
    const nextPkg = packageNameFor('demo')
    const out = rewritePlayerIdentity(seed, nextPkg, '日记')
    const text = out.toString('utf8')
    assert.equal(text.includes(`${nextPkg}.fileprovider`), true)
    assert.equal(text.includes(PLACEHOLDER_PACKAGE), false)
    assert.equal(text.includes(LEGACY_PLACEHOLDER_PACKAGE), false)
  })

  it('sameLengthRewriteChangesLegacyPocketPlaceholder', () => {
    const seed = Buffer.from(LEGACY_PLACEHOLDER_PACKAGE + '.fileprovider', 'utf8')
    const nextPkg = packageNameFor('', 'demo-legacy', 28)
    const out = rewritePlayerIdentity(seed, nextPkg, '日记')
    const text = out.toString('utf8')
    assert.equal(text.includes(`${nextPkg}.fileprovider`), true)
    assert.equal(text.includes(LEGACY_PLACEHOLDER_PACKAGE), false)
    assert.equal(text.includes(PLACEHOLDER_PACKAGE), false)
  })

  it('sameLengthRewriteChangesLegacyZaogetPlaceholder', () => {
    const seed = Buffer.from(LEGACY_ZAOGET_PLACEHOLDER_PACKAGE + '.fileprovider', 'utf8')
    const nextPkg = packageNameFor('', 'demo-sepzap', 28)
    const out = rewritePlayerIdentity(seed, nextPkg, '日记')
    const text = out.toString('utf8')
    assert.equal(text.includes(`${nextPkg}.fileprovider`), true)
    assert.equal(text.includes(LEGACY_ZAOGET_PLACEHOLDER_PACKAGE), false)
    assert.equal(text.includes('sepzap'), false)
  })

  it('rejectsLengthMismatch', () => {
    assert.throws(() => replaceUtf8SameLength(Buffer.from('abc'), 'aa', 'b'))
    assert.throws(() => rewritePlayerIdentity(Buffer.from('x'), 'app.short', '名'))
  })

  it('doesNotRewriteAlertOrRemindActions', () => {
    const blob = Buffer.from(
      `${PLACEHOLDER_PACKAGE}|${ALERT_FIRE}|${REMIND_FIRE}`,
      'utf8',
    )
    const after = rewritePlayerIdentity(blob, packageNameFor('x'), '名')
    assert.equal(protectedActionsUnchanged(blob, after), true)
    assert.equal(countAscii(after, ALERT_FIRE), 1)
    assert.equal(countAscii(after, REMIND_FIRE), 1)
  })

  it('shippingFireActionsFollowTheNeutralTemplate', () => {
    assert.equal(ALERT_FIRE, 'app.packrun.runtime.alert.FIRE')
    assert.equal(REMIND_FIRE, 'app.packrun.runtime.remind.FIRE')
  })

  it('paddedLabelKeepsPlaceholderByteLength', () => {
    const padded = padLabel('记账')
    assert.equal(Buffer.byteLength(LABEL_PLACEHOLDER, 'utf8'), Buffer.byteLength(padded, 'utf8'))
    assert.equal(LABEL_PLACEHOLDER.length, padLabelUtf16('记账').length)
    assert.equal(padded.length < LABEL_PLACEHOLDER.length, true)
  })

  it('dexRewriteLeavesLabelAloneSoUtf16SizeStaysValid', () => {
    const placeholder = LABEL_PLACEHOLDER
    const dexLike = Buffer.concat([
      Buffer.from([placeholder.length]),
      Buffer.from(placeholder, 'utf8'),
      Buffer.from([0]),
    ])
    const out = rewritePlayerIdentity(dexLike, packageNameFor('demo'), '试玩白屏', false)
    assert.equal(out[0], placeholder.length)
    assert.equal(out.toString('utf8').includes(placeholder), true)
  })

  it('utf8StringPoolCharLenFollowsCjkLabel', () => {
    const placeholder = LABEL_PLACEHOLDER
    const padded = padLabel('试玩白屏')
    const pool = Buffer.concat([
      Buffer.from([placeholder.length, Buffer.byteLength(placeholder, 'utf8')]),
      Buffer.from(placeholder, 'utf8'),
      Buffer.from([0]),
    ])
    const out = replaceUtf8StringPoolEntry(pool, placeholder, padded)
    assert.equal(out[0], padded.length)
    assert.equal(out[1], Buffer.byteLength(placeholder, 'utf8'))
    const payload = out.subarray(2, 2 + Buffer.byteLength(padded, 'utf8'))
    assert.equal(payload.toString('utf8'), padded)
  })

  it('utf16LeRewriteChangesPackageAndAuthority', () => {
    const nextPkg = packageNameFor('demo')
    const seed = Buffer.from(PLACEHOLDER_PACKAGE + '.fileprovider', 'utf16le')
    const out = rewritePlayerIdentity(seed, nextPkg, '日记')
    const text = out.toString('utf16le')
    assert.equal(text.includes(`${nextPkg}.fileprovider`), true)
    assert.equal(text.includes(PLACEHOLDER_PACKAGE), false)
  })

  it('repairDexHeaderUpdatesChecksumAndSha1', () => {
    const dex = Buffer.alloc(64)
    for (let i = 0; i < 64; i++) dex[i] = (i * 7) & 0xff
    dex[0] = 0x64
    dex[1] = 0x65
    dex[2] = 0x78
    dex[3] = 0x0a
    dex[8] = 1
    dex[9] = 2
    dex[10] = 3
    dex[11] = 4
    const repaired = repairDexHeader(dex)
    const sha1 = createHash('sha1').update(repaired.subarray(32)).digest()
    assert.equal(sha1.equals(repaired.subarray(12, 32)), true)
    let a = 1
    let b = 0
    for (let i = 12; i < repaired.length; i++) {
      a = (a + repaired[i]) % 65521
      b = (b + a) % 65521
    }
    const sum = ((b << 16) | a) >>> 0
    assert.equal(repaired[8], sum & 0xff)
    assert.equal(repaired[9], (sum >>> 8) & 0xff)
    assert.equal(repaired[10], (sum >>> 16) & 0xff)
    assert.equal(repaired[11], (sum >>> 24) & 0xff)
    assert.equal(repairDexHeader(Buffer.from([1, 2, 3])).equals(Buffer.from([1, 2, 3])), true)
  })

  it('paddedVersionNameSortsBeforeDexLabelPlaceholder', () => {
    const padded = padVersionName('1.0.0')
    assert.equal(LABEL_PLACEHOLDER < PLACEHOLDER_VERSION_NAME, true)
    assert.equal(padded < LABEL_PLACEHOLDER, true)
  })

  it('versionNameKeepsPlaceholderLength', () => {
    const padded = padVersionName('1.0.0')
    assert.equal(padded.length, PLACEHOLDER_VERSION_NAME.length)
    assert.equal(Buffer.byteLength(padded, 'utf8'), Buffer.byteLength(PLACEHOLDER_VERSION_NAME, 'utf8'))
    assert.equal(padded, '1.0.0'.padEnd(PLACEHOLDER_VERSION_NAME.length, ' '))
  })

  it('versionNameUsesDefaultWhenEmpty', () => {
    const padded = padVersionName('  记账  ')
    assert.equal(padded, '1.0.0'.padEnd(PLACEHOLDER_VERSION_NAME.length, ' '))
  })

  it('versionNameRewriteIsSameLengthAscii', () => {
    const next = padVersionName('2.3.1')
    const blob = Buffer.from(`ver=${PLACEHOLDER_VERSION_NAME}`, 'utf8')
    const out = rewriteVersionName(blob, next)
    assert.equal(out.toString('utf8'), `ver=${next}`)
    assert.equal(out.toString('utf8').includes(PLACEHOLDER_VERSION_NAME), false)
  })

  it('versionCodeIntReplaceIsLittleEndian', () => {
    const blob = Buffer.from([0x11, 0x52, 0x59, 0x4c, 0x50, 0x22])
    const out = replaceIntLe(blob, PLACEHOLDER_VERSION_CODE, 7)
    assert.equal(out[0], 0x11)
    assert.equal(out[1], 7)
    assert.equal(out[2], 0)
    assert.equal(out[3], 0)
    assert.equal(out[4], 0)
    assert.equal(out[5], 0x22)
  })
})
