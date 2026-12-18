package app.sepzok.runtime.lan

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class MineHostCapabilityMeshTest {
    @Before
    fun clear() {
        MineHostCapabilityMesh.clearSessionsForTest()
    }

    @Test
    fun micAndCameraAreProductSensorSlots() {
        assertTrue(MineHostCapabilityMesh.isProductSensorSlot("speech.mic"))
        assertTrue(MineHostCapabilityMesh.isProductSensorSlot("device.camera"))
        assertFalse(MineHostCapabilityMesh.isProductSensorSlot("chat.reply"))
    }

    @Test
    fun openRequiresShareReadyForMicAndCamera() {
        assertFalse(
            MineHostCapabilityMesh.mayOpenSensorSession(
                slot = "speech.mic",
                allowSensors = false,
                slotReady = true,
            ),
        )
        assertFalse(
            MineHostCapabilityMesh.mayOpenSensorSession(
                slot = "speech.mic",
                allowSensors = true,
                slotReady = false,
            ),
        )
        assertTrue(
            MineHostCapabilityMesh.mayOpenSensorSession(
                slot = "device.camera",
                allowSensors = true,
                slotReady = true,
            ),
        )
        assertFalse(
            MineHostCapabilityMesh.mayOpenSensorSession(
                slot = "device.camera",
                allowSensors = true,
                slotReady = false,
            ),
        )
        assertTrue(
            MineHostCapabilityMesh.mayOpenSensorSession(
                slot = "speech.mic",
                allowSensors = true,
                slotReady = true,
            ),
        )
    }

    @Test
    fun circleVerdictMatchesConformanceLayer() {
        assertEquals("unauthorized", MineHostCapabilityMesh.hostMeshCircleVerdict("none", false))
        assertEquals("forbidden", MineHostCapabilityMesh.hostMeshCircleVerdict("peer", false))
        assertEquals("forbidden", MineHostCapabilityMesh.hostMeshCircleVerdict("owner", false))
        assertEquals("allow", MineHostCapabilityMesh.hostMeshCircleVerdict("peer", true))
    }

    @Test
    fun micCaptureRequiresConsentedLiveSessionAndCallerPeer() {
        val caller = "http://192.168.1.8:8791"
        val shareOff = MineHostCapabilityMesh.SharePrefs(true, false, false)
        val shareOn = MineHostCapabilityMesh.SharePrefs(true, true, false)
        assertEquals(
            "share_disabled",
            MineHostCapabilityMesh.slotVerdict(
                slot = "speech.mic",
                method = "oneshot",
                share = shareOff,
                session = null,
                callerPeerOrigin = caller,
            ),
        )
        assertEquals(
            "bad_session",
            MineHostCapabilityMesh.slotVerdict(
                slot = "speech.mic",
                method = "oneshot",
                share = shareOn,
                session = null,
                callerPeerOrigin = caller,
            ),
        )
        val pending =
            MineHostCapabilityMesh.Session(
                id = "hs_pending",
                slot = "speech.mic",
                peerOrigin = caller,
                consented = false,
            )
        assertEquals(
            "consent_required",
            MineHostCapabilityMesh.slotVerdict(
                slot = "speech.mic",
                method = "oneshot",
                share = shareOn,
                session = pending,
                callerPeerOrigin = caller,
            ),
        )
        val ok = pending.copy(consented = true)
        assertEquals(
            "allow",
            MineHostCapabilityMesh.slotVerdict(
                slot = "speech.mic",
                method = "oneshot",
                share = shareOn,
                session = ok,
                callerPeerOrigin = caller,
            ),
        )
        assertEquals(
            "peer_mismatch",
            MineHostCapabilityMesh.slotVerdict(
                slot = "speech.mic",
                method = "oneshot",
                share = shareOn,
                session = ok,
                callerPeerOrigin = "http://10.0.0.9:8791",
            ),
        )
        val camera =
            MineHostCapabilityMesh.Session(
                id = "hs_cam",
                slot = "device.camera",
                peerOrigin = caller,
                consented = true,
            )
        assertEquals(
            "bad_session",
            MineHostCapabilityMesh.slotVerdict(
                slot = "speech.mic",
                method = "oneshot",
                share = shareOn,
                session = camera,
                callerPeerOrigin = caller,
            ),
        )
    }

    @Test
    fun cameraCaptureRequiresConsentedLiveSessionAndCallerPeer() {
        val caller = "http://192.168.1.8:8791"
        val shareOn = MineHostCapabilityMesh.SharePrefs(true, true, false)
        assertEquals(
            "bad_session",
            MineHostCapabilityMesh.slotVerdict(
                slot = "device.camera",
                method = "oneshot",
                share = shareOn,
                session = null,
                callerPeerOrigin = caller,
            ),
        )
        val mic =
            MineHostCapabilityMesh.Session(
                id = "hs_mic",
                slot = "speech.mic",
                peerOrigin = caller,
                consented = true,
            )
        assertEquals(
            "bad_session",
            MineHostCapabilityMesh.slotVerdict(
                slot = "device.camera",
                method = "snapshot",
                share = shareOn,
                session = mic,
                callerPeerOrigin = caller,
            ),
        )
        val ok =
            MineHostCapabilityMesh.Session(
                id = "hs_cam",
                slot = "device.camera",
                peerOrigin = caller,
                consented = true,
            )
        assertEquals(
            "allow",
            MineHostCapabilityMesh.slotVerdict(
                slot = "device.camera",
                method = "snapshot",
                share = shareOn,
                session = ok,
                callerPeerOrigin = caller,
            ),
        )
        assertEquals(
            "peer_mismatch",
            MineHostCapabilityMesh.slotVerdict(
                slot = "device.camera",
                method = "snapshot",
                share = shareOn,
                session = ok,
                callerPeerOrigin = "http://10.0.0.9:8791",
            ),
        )
    }

    @Test
    fun sessionDataIsSeparateFromSensorsAndDefaultsOff() {
        assertTrue(MineHostCapabilityMesh.isProductSessionSlot("session.data"))
        assertFalse(MineHostCapabilityMesh.isProductSensorSlot("session.data"))
        assertFalse(
            MineHostCapabilityMesh.mayOpenSessionDataSession(
                slot = "session.data",
                allowSession = false,
                slotReady = true,
            ),
        )
        assertTrue(
            MineHostCapabilityMesh.mayOpenSessionDataSession(
                slot = "session.data",
                allowSession = true,
                slotReady = true,
            ),
        )
    }

    @Test
    fun sessionDataRejectsBaseUrlStyleVerbs() {
        val denied =
            SessionDataHttp.dispatch(
                "modules.install",
                org.json.JSONObject()
                    .put("callerId", "app_demo")
                    .put("callerName", "Demo")
                    .put("spaceId", "s1")
                    .put("allowWrite", true),
            )
        assertEquals(false, denied.getBoolean("ok"))
        assertEquals("verb_rejected", denied.getJSONObject("body").getString("code"))

        val writeDenied =
            SessionDataHttp.dispatch(
                "unlink",
                org.json.JSONObject()
                    .put("callerId", "app_demo")
                    .put("callerName", "Demo")
                    .put("spaceId", "s1")
                    .put("model", "note.note")
                    .put("id", "r1")
                    .put("allowWrite", false),
            )
        assertEquals(false, writeDenied.getBoolean("ok"))
        assertEquals("write_denied", writeDenied.getJSONObject("body").getString("code"))
    }

    @Test
    fun sessionDataHeaderNameFallsBackForNonLatin() {
        assertEquals("app_demo", SessionDataHttp.headerName("会话数据", "app_demo"))
        assertEquals("Demo App", SessionDataHttp.headerName("Demo App", "app_demo"))
    }

}