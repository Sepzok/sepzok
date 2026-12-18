package app.sepzok.runtime.display

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

class DisplayRoomTest {
    private val tinyPkg =
        """{"format":"pocket-app","version":1,"app":{"name":"展板","files":{"index.html":"<p>ok</p>"}}}"""

    @Test
    fun requestDoesNotMintClaimToken() {
        val room = DisplayRooms.createBlank()
        val req = DisplayRooms.applyCreateRequest(room)
        assertTrue(req.matchCode.matches(Regex("^\\d{4}$")))
        assertNull(req.claimToken)
        assertEquals("pending", DisplayRooms.phase(room))
        val pub = DisplayRooms.publicState(room, false)
        assertEquals(false, pub.has("ownerToken"))
        assertEquals(false, pub.has("claimToken"))
        assertEquals(false, pub.has("claimNonce"))
        val owned = DisplayRooms.publicState(room, true)
        assertEquals(room.claimNonce, owned.getString("claimNonce"))
    }

    @Test
    fun approveRequiresOwnerAndVoidsOther() {
        val room = DisplayRooms.createBlank()
        val a = DisplayRooms.applyCreateRequest(room)
        val b = DisplayRooms.applyCreateRequest(room)
        assertNotEquals(a.matchCode, b.matchCode)
        try {
            DisplayRooms.applyApprove(room, "wrong", a.requestId)
            fail("expected owner check")
        } catch (e: DisplayHttpException) {
            assertEquals(403, e.status)
        }
        DisplayRooms.applyApprove(room, room.ownerToken, a.requestId)
        assertEquals("denied", room.requests.find { it.requestId == b.requestId }?.status)
        assertEquals("occupied", DisplayRooms.phase(room))
        val pub = DisplayRooms.publicState(room, false)
        assertEquals(false, pub.has("claimNonce"))
    }

    @Test
    fun chunksReassemblePackage() {
        val room = DisplayRooms.createBlank()
        val req = DisplayRooms.applyCreateRequest(room)
        val claim = DisplayRooms.applyApprove(room, room.ownerToken, req.requestId)
        val uploadId = DisplayRooms.applyBeginPackage(room, claim, tinyPkg.length)
        val mid = (tinyPkg.length + 1) / 2
        DisplayRooms.applyPutChunk(room, claim, uploadId, 0, 2, tinyPkg.substring(0, mid))
        try {
            DisplayRooms.applyCommitPackage(room, claim, uploadId, "")
            fail("expected incomplete upload")
        } catch (e: DisplayHttpException) {
            assertEquals(400, e.status)
        }
        DisplayRooms.applyPutChunk(room, claim, uploadId, 1, 2, tinyPkg.substring(mid))
        DisplayRooms.applyCommitPackage(room, claim, uploadId, "展板")
        assertEquals(tinyPkg, room.packageText)
        assertEquals("展板", room.appName)
        assertNull(room.packageUpload)
    }

    @Test
    fun releaseRotatesClaimNonce() {
        val room = DisplayRooms.createBlank()
        val req = DisplayRooms.applyCreateRequest(room)
        val claim = DisplayRooms.applyApprove(room, room.ownerToken, req.requestId)
        val before = room.claimNonce
        DisplayRooms.applyPutPackage(room, claim, tinyPkg, "")
        DisplayRooms.applyRelease(room, claim)
        assertNotEquals(before, room.claimNonce)
        assertNull(room.occupierClaimToken)
    }

    @Test
    fun xferRoundtripToComputer() {
        val room = DisplayRooms.createBlank()
        val req = DisplayRooms.applyCreateRequest(room)
        val claim = DisplayRooms.applyApprove(room, room.ownerToken, req.requestId)
        val files = org.json.JSONArray().put(org.json.JSONObject().put("path", "index.html").put("bytes", 8))
        val uploadId =
            DisplayRooms.applyBeginXfer(room, claim, "", "cast", "to-pc", "展板", "app_1", files)
        DisplayRooms.applyPutXferChunk(room, claim, "", uploadId, "index.html", 0, 2, "<p>新")
        val mid = DisplayRooms.publicState(room, true).getJSONObject("xfer")
        assertEquals("uploading", mid.getString("status"))
        assertEquals(8, mid.getInt("totalBytes"))
        assertEquals(4, mid.getInt("receivedBytes"))
        DisplayRooms.applyPutXferChunk(room, claim, "", uploadId, "index.html", 1, 2, "</p>")
        DisplayRooms.applyCommitXfer(room, claim, "", uploadId)
        assertEquals("<p>新</p>", DisplayRooms.readXferFile(room, uploadId, "index.html"))
        val pub = DisplayRooms.publicState(room, true)
        assertEquals("cast", pub.getJSONObject("xfer").getString("kind"))
        DisplayRooms.applyAckXfer(room, "", room.ownerToken, uploadId)
        assertNull(room.xfer)
    }

    @Test
    fun xferRejectsRepair() {
        val room = DisplayRooms.createBlank()
        val req = DisplayRooms.applyCreateRequest(room)
        val claim = DisplayRooms.applyApprove(room, room.ownerToken, req.requestId)
        val files = org.json.JSONArray().put(org.json.JSONObject().put("path", "index.html").put("bytes", 8))
        try {
            DisplayRooms.applyBeginXfer(room, claim, "", "repair", "to-pc", "展板", "app_1", files)
            fail("expected bad_xfer")
        } catch (err: DisplayHttpException) {
            assertEquals(400, err.status)
            assertEquals("bad_xfer", err.code)
        }
    }

    @Test
    fun xferRoundtripToPhoneKeepsEncoding() {
        val room = DisplayRooms.createBlank()
        val req = DisplayRooms.applyCreateRequest(room)
        DisplayRooms.applyApprove(room, room.ownerToken, req.requestId)
        val files =
            org.json.JSONArray().put(
                org.json.JSONObject()
                    .put("path", "shot.jpg")
                    .put("bytes", 4)
                    .put("encoding", "base64"),
            )
        val uploadId =
            DisplayRooms.applyBeginXfer(room, "", room.ownerToken, "file", "to-phone", "shot.jpg", "", files)
        DisplayRooms.applyPutXferChunk(room, "", room.ownerToken, uploadId, "shot.jpg", 0, 1, "AAAA")
        DisplayRooms.applyCommitXfer(room, "", room.ownerToken, uploadId)
        val pub = DisplayRooms.publicState(room, true)
        val offer = pub.getJSONObject("xfer")
        assertEquals("to-phone", offer.getString("direction"))
        assertEquals("base64", offer.getJSONArray("files").getJSONObject(0).getString("encoding"))
    }
}
