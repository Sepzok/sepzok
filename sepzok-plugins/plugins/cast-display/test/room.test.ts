import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { OFFICIAL_SPEECH_PACKS_BASE } from '../../../src/lib/cloud/officialEndpoints.ts'
import {
  applyAckXfer,
  applyApprove,
  applyBeginPackage,
  applyBeginXfer,
  applyCommitPackage,
  applyCommitXfer,
  applyCreateRequest,
  applyPutChunk,
  applyPutPackage,
  applyPutXferChunk,
  applyRelease,
  createBlankRoom,
  DisplayHttpError,
  nextMatchCode,
  PACKAGE_CHUNK_CHARS,
  publicRequest,
  publicState,
  readXferFile,
  roomPhase,
} from '../web/displayCast/room.ts'
import { GUEST_IFRAME_SANDBOX } from '../web/displayCast/guestSrcdoc.ts'
import {
  DISPLAY_GUEST_OCCUPIED_IDLE_MS,
  DISPLAY_GUEST_OCCUPIED_POLL_MS,
  DISPLAY_GUEST_PENDING_IDLE_MS,
  DISPLAY_GUEST_WAIT_IDLE_MS,
} from '../web/displayCast/displayGuestIdle.mjs'
import {
  renderDisplayClaimHtml,
  renderDisplayGuestHtml,
  renderDisplayLandingHtml,
} from '../web/displayCast/guestHtml.ts'

const TINY_PKG = JSON.stringify({
  format: 'sepzok-app',
  version: 1,
  app: {
    name: '展板',
    files: { 'index.html': '<!doctype html><p>ok</p>' },
  },
})

describe('display room handshake', () => {
  it('request does not mint a claim token and hides secrets', () => {
    const opened = applyCreateRequest(createBlankRoom())
    assert.match(opened.request.matchCode, /^\d{4}$/)
    assert.equal(opened.request.claimToken, null)
    assert.equal(roomPhase(opened.room), 'pending')
    const pub = publicState(opened.room)
    assert.equal('ownerToken' in pub, false)
    assert.equal('claimToken' in pub, false)
    assert.equal('claimNonce' in pub, false)
    const owned = publicState(opened.room, { includeOwner: true })
    assert.equal(owned.claimNonce, opened.room.claimNonce)
    assert.ok(!(pub.pending as { requestId?: string }[])[0]?.requestId)
  })

  it('does not reuse an open four-digit match code', () => {
    const first = applyCreateRequest(createBlankRoom())
    const second = applyCreateRequest(first.room)
    assert.notEqual(first.request.matchCode, second.request.matchCode)
    const again = nextMatchCode(second.room)
    assert.match(again, /^\d{4}$/)
    assert.notEqual(again, first.request.matchCode)
    assert.notEqual(again, second.request.matchCode)
  })

  it('approve requires ownerToken and voids the other request', () => {
    const a = applyCreateRequest(createBlankRoom())
    const b = applyCreateRequest(a.room)
    assert.throws(
      () => applyApprove(b.room, 'wrong', a.request.requestId),
      /只有这台大屏/,
    )
    const approved = applyApprove(b.room, b.room.ownerToken, a.request.requestId)
    const denied = approved.room.requests.find(
      (row) => row.requestId === b.request.requestId,
    )
    assert.equal(denied?.status, 'denied')
    assert.equal(roomPhase(approved.room), 'occupied')
    const pub = publicState(approved.room)
    assert.equal(pub.claimNonce, undefined)
    const peek = publicRequest(
      approved.room.requests.find((row) => row.requestId === a.request.requestId)!,
    )
    assert.equal(peek.status, 'approved')
    assert.ok(peek.claimToken)
  })

  it('rotates claim nonce on release so the old code dies', () => {
    const req = applyCreateRequest(createBlankRoom())
    const approved = applyApprove(
      req.room,
      req.room.ownerToken,
      req.request.requestId,
    )
    const before = approved.room.claimNonce
    const packed = applyPutPackage(approved.room, approved.claimToken, TINY_PKG)
    const afterPut = packed.packageTicket
    assert.notEqual(afterPut, approved.room.packageTicket)
    const released = applyRelease(packed, approved.claimToken)
    assert.notEqual(released.claimNonce, before)
    assert.equal(released.occupierClaimToken, null)
    assert.equal(released.packageText, null)
    assert.notEqual(released.packageTicket, afterPut)
    assert.throws(
      () => applyCreateRequest({ ...released, occupierClaimToken: 'x' }),
      /已经有人在用/,
    )
  })

  it('assembles a package from chunks', () => {
    const req = applyCreateRequest(createBlankRoom())
    const approved = applyApprove(
      req.room,
      req.room.ownerToken,
      req.request.requestId,
    )
    const begun = applyBeginPackage(
      approved.room,
      approved.claimToken,
      TINY_PKG.length,
    )
    assert.equal(begun.chunkSize, PACKAGE_CHUNK_CHARS)
    const mid = Math.ceil(TINY_PKG.length / 2)
    const first = applyPutChunk(begun.room, approved.claimToken, {
      uploadId: begun.uploadId,
      index: 0,
      total: 2,
      data: TINY_PKG.slice(0, mid),
    })
    const midState = publicState(first, { includeOwner: true })
    const pack = midState.packageProgress as {
      receivedChunks?: number
      totalChunks?: number
    }
    assert.equal(pack.receivedChunks, 1)
    assert.equal(pack.totalChunks, 2)
    const second = applyPutChunk(first, approved.claimToken, {
      uploadId: begun.uploadId,
      index: 1,
      total: 2,
      data: TINY_PKG.slice(mid),
    })
    assert.throws(
      () => applyCommitPackage(first, approved.claimToken, begun.uploadId),
      /上传还没齐/,
    )
    const committed = applyCommitPackage(
      second,
      approved.claimToken,
      begun.uploadId,
      '展板',
    )
    assert.equal(committed.packageText, TINY_PKG)
    assert.equal(committed.appName, '展板')
    assert.equal(committed.packageUpload, null)
  })
})

describe('display xfer', () => {
  it('sends files to the computer then reads them back', () => {
    const opened = applyCreateRequest(createBlankRoom())
    const approved = applyApprove(opened.room, opened.room.ownerToken, opened.request.requestId)
    const began = applyBeginXfer(
      approved.room,
      { claimToken: approved.claimToken },
      {
        kind: 'cast',
        direction: 'to-pc',
        name: '展板',
        appId: 'app_1',
        files: [{ path: 'index.html', bytes: 5 }],
      },
    )
    const chunked = applyPutXferChunk(
      began.room,
      { claimToken: approved.claimToken },
      { uploadId: began.uploadId, path: 'index.html', index: 0, total: 1, data: '<p>ok</p>' },
    )
    const ready = applyCommitXfer(chunked, { claimToken: approved.claimToken }, began.uploadId)
    assert.equal(readXferFile(ready, began.uploadId, 'index.html'), '<p>ok</p>')
    const pub = publicState(ready, { includeOwner: true })
    assert.equal((pub.xfer as { kind?: string }).kind, 'cast')
    const acked = applyAckXfer(ready, { ownerToken: opened.room.ownerToken }, began.uploadId)
    assert.equal(acked.xfer, null)
  })

  it('rejects repair xfer', () => {
    const opened = applyCreateRequest(createBlankRoom())
    const approved = applyApprove(opened.room, opened.room.ownerToken, opened.request.requestId)
    assert.throws(
      () =>
        applyBeginXfer(
          approved.room,
          { claimToken: approved.claimToken },
          {
            kind: 'repair',
            direction: 'to-pc',
            name: '展板',
            appId: 'app_1',
            files: [{ path: 'index.html', bytes: 5 }],
          } as Parameters<typeof applyBeginXfer>[2],
        ),
      (err: unknown) =>
        err instanceof DisplayHttpError && err.code === 'bad_xfer',
    )
  })

  it('lets the computer send a file back to the phone', () => {
    const opened = applyCreateRequest(createBlankRoom())
    const approved = applyApprove(opened.room, opened.room.ownerToken, opened.request.requestId)
    const began = applyBeginXfer(
      approved.room,
      { ownerToken: opened.room.ownerToken },
      {
        kind: 'file',
        direction: 'to-phone',
        name: 'shot.jpg',
        files: [{ path: 'shot.jpg', bytes: 4, encoding: 'base64' }],
      },
    )
    const chunked = applyPutXferChunk(
      began.room,
      { ownerToken: opened.room.ownerToken },
      { uploadId: began.uploadId, path: 'shot.jpg', index: 0, total: 1, data: 'AAAA' },
    )
    const ready = applyCommitXfer(chunked, { ownerToken: opened.room.ownerToken }, began.uploadId)
    assert.equal(readXferFile(ready, began.uploadId, 'shot.jpg'), 'AAAA')
    const pub = publicState(ready, { includeOwner: true })
    const offer = pub.xfer as { direction?: string; files?: { encoding?: string }[] }
    assert.equal(offer.direction, 'to-phone')
    assert.equal(offer.files?.[0]?.encoding, 'base64')
  })

  it('exposes byte progress while a file is still uploading', () => {
    const opened = applyCreateRequest(createBlankRoom())
    const approved = applyApprove(opened.room, opened.room.ownerToken, opened.request.requestId)
    const began = applyBeginXfer(
      approved.room,
      { claimToken: approved.claimToken },
      {
        kind: 'file',
        direction: 'to-pc',
        name: 'shot.bin',
        files: [{ path: 'shot.bin', bytes: 10, encoding: 'base64' }],
      },
    )
    const started = publicState(began.room, { includeOwner: true }).xfer as {
      receivedBytes?: number
      totalBytes?: number
      status?: string
    }
    assert.equal(started.status, 'uploading')
    assert.equal(started.receivedBytes, 0)
    assert.equal(started.totalBytes, 10)
    const mid = applyPutXferChunk(
      began.room,
      { claimToken: approved.claimToken },
      { uploadId: began.uploadId, path: 'shot.bin', index: 0, total: 2, data: 'AAAA' },
    )
    const pub = publicState(mid, { includeOwner: true }).xfer as {
      receivedBytes?: number
      totalBytes?: number
    }
    assert.equal(pub.totalBytes, 10)
    assert.equal(pub.receivedBytes, 5)
  })
})

describe('guest html', () => {
  it('uses scripts sandbox without same-origin', () => {
    const html = renderDisplayGuestHtml({
      apiBase: '',
      code: 'abcd1234',
      claimUrl: 'http://192.168.1.8:9/display',
      cloudApiBase: null,
    })
    assert.match(html, new RegExp(GUEST_IFRAME_SANDBOX.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    assert.doesNotMatch(html, /allow-same-origin/)
    assert.match(html, /投到大屏/)
    assert.match(html, /rel="icon"/)
    assert.match(html, /data:image\/svg\+xml,/)
    assert.match(html, /displayStorage/)
    assert.match(html, /displayStore\.replace/)
    assert.match(html, /function wipeCast/)
    assert.match(html, /srcdoc = ''/)
    assert.match(html, /castGen/)
    assert.match(html, /gen !== castGen/)
    assert.match(html, /live.packageTicket !== ticket/)
    assert.match(html, /xfer\/begin/)
    assert.match(html, /xfer-progress/)
    assert.match(html, /正在接收/)
    assert.match(html, /正在发给手机/)
    assert.match(html, /revealHold/)
    assert.doesNotMatch(html, /送回手机/)
    assert.doesNotMatch(html, /保存到这台电脑/)
    assert.doesNotMatch(html, /saveRepair/)
    assert.doesNotMatch(html, /returnApp/)
    assert.doesNotMatch(html, /refreshReturnBtn/)
    assert.match(html, /fetchPackageText/)
    assert.match(html, /createObjectURL/)
    assert.match(html, /lastCastBlob/)
    assert.match(html, /src !== 'about:blank'/)
    assert.doesNotMatch(html, /frame\.srcdoc = srcdoc/)
    assert.doesNotMatch(html, /pocket-display-repair/)
    assert.doesNotMatch(html, /repairAppId/)
    assert.doesNotMatch(html, /showDirectoryPicker/)
    assert.match(html, /encoding/)
    assert.match(html, /lastXfer = ''/)
    assert.doesNotMatch(html, /\/run\/sw\.js/)
    assert.match(html, /id="idle"/)
    assert.match(html, /继续等待/)
    assert.match(html, /已经暂停等待/)
    assert.match(html, /function stopPoll/)
    assert.match(html, /function startPoll/)
    assert.match(html, /function pauseWait/)
    assert.match(html, /clearInterval\(pollTimer\)/)
    assert.match(html, new RegExp(`DISPLAY_GUEST_WAIT_IDLE_MS = ${DISPLAY_GUEST_WAIT_IDLE_MS}`))
    assert.match(html, new RegExp(`DISPLAY_GUEST_PENDING_IDLE_MS = ${DISPLAY_GUEST_PENDING_IDLE_MS}`))
    assert.match(html, new RegExp(`DISPLAY_GUEST_OCCUPIED_POLL_MS = ${DISPLAY_GUEST_OCCUPIED_POLL_MS}`))
    assert.match(html, new RegExp(`DISPLAY_GUEST_OCCUPIED_IDLE_MS = ${DISPLAY_GUEST_OCCUPIED_IDLE_MS}`))
    assert.match(html, /displayGuestPollPlan\(/)
    assert.match(html, /id="resumeCast"/)
    assert.match(html, /visibilitychange/)
    assert.doesNotMatch(html, /waitShouldPause\(st\.status/)
    assert.match(html, /resumeWait/)
    assert.doesNotMatch(html, /tick\(\)\s*;?\s*setInterval\(tick,\s*800\)/)
    assert.match(html, /id="speechToggle"/)
    assert.match(html, />设备内语音</)
    assert.doesNotMatch(html, /https:\/\/[^"'\\\s]+\/speech-packs\//)
    assert.doesNotMatch(html, /ownerToken/)
    assert.match(html, /credentials: 'same-origin'/)
    assert.doesNotMatch(html, /qr\.svg\?/)
  })

  it('inlines the host website favicon on landing and claim pages', () => {
    const landing = renderDisplayLandingHtml({ apiBase: '' })
    const claim = renderDisplayClaimHtml({ code: 'abcd1234', occupied: false })
    assert.match(landing, /id="desk"/)
    assert.match(landing, /\/v1\/display\/desk/)
    assert.doesNotMatch(landing, /\/v1\/display\/rooms/)
    assert.match(landing, /data\.ownerToken/)
    assert.doesNotMatch(landing, /localStorage/)
    assert.match(landing, /rel="icon"/)
    assert.match(landing, /data:image\/svg\+xml,/)
    assert.match(claim, /rel="icon"/)
    assert.match(claim, /data:image\/svg\+xml,/)
  })
})
