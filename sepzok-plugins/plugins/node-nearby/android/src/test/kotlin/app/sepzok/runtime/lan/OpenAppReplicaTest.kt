package app.sepzok.runtime.lan

import app.sepzok.runtime.studio.OpenAppStorageRecords
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.File
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.nio.charset.StandardCharsets
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class OpenAppReplicaTest {
    @Test
    fun discoverModeMapsBleLanScan() {
        assertEquals(
            "ble",
            OpenAppReplicaCore.discoverMode(
                bleAvailable = true,
                bleAdvertising = true,
                running = true,
            ),
        )
        assertEquals(
            "lan_multicast",
            OpenAppReplicaCore.discoverMode(
                bleAvailable = true,
                bleAdvertising = false,
                running = true,
            ),
        )
        assertEquals(
            "scan_only",
            OpenAppReplicaCore.discoverMode(
                bleAvailable = false,
                bleAdvertising = false,
                running = false,
            ),
        )
        assertEquals(
            "lan_multicast",
            OpenAppReplicaCore.discoverMode(
                bleAvailable = true,
                bleAdvertising = true,
                running = true,
                transport = OpenAppReplicaCore.TRANSPORT_LAN,
            ),
        )
        assertEquals(
            "ble",
            OpenAppReplicaCore.discoverMode(
                bleAvailable = true,
                bleAdvertising = true,
                running = true,
                transport = OpenAppReplicaCore.TRANSPORT_BLE,
            ),
        )
    }

    @Test
    fun peerPrunePicksPairedNewestKeeper() {
        assertEquals(
            "anon:anon_desk_1",
            OpenAppReplicaCore.peerIdentityKey("anon_desk_1", "TFZ2"),
        )
        assertEquals("code:TFZ2", OpenAppReplicaCore.peerIdentityKey("", "TFZ2"))
        assertEquals("", OpenAppReplicaCore.peerIdentityKey("", "x"))
        assertEquals(
            "http://127.0.0.1:2",
            OpenAppReplicaCore.pickPeerKeeper(
                listOf(
                    Triple("http://127.0.0.1:1", 100L, false),
                    Triple("http://127.0.0.1:2", 50L, true),
                    Triple("http://127.0.0.1:3", 200L, false),
                ),
            ),
        )
        assertEquals(
            "http://127.0.0.1:3",
            OpenAppReplicaCore.pickPeerKeeper(
                listOf(
                    Triple("http://127.0.0.1:1", 100L, false),
                    Triple("http://127.0.0.1:3", 200L, false),
                ),
            ),
        )
    }

    @Test
    fun passivePairMissReasonClassifiesDiscoverGap() {
        assertEquals(
            "active_discover_ok",
            OpenAppReplicaDiscoverDiag.passivePairMissReason(
                seenViaMulticast = true,
                emulator = false,
                lockHeld = true,
                joinOk = true,
                heardOwnBeacon = true,
                multicastReceiveOk = true,
            ),
        )
        assertEquals(
            "emulator_multicast_asymmetric",
            OpenAppReplicaDiscoverDiag.passivePairMissReason(
                seenViaMulticast = false,
                emulator = true,
                lockHeld = true,
                joinOk = true,
                heardOwnBeacon = false,
                multicastReceiveOk = null,
            ),
        )
        assertEquals(
            "multicast_lock_missing",
            OpenAppReplicaDiscoverDiag.passivePairMissReason(
                seenViaMulticast = false,
                emulator = false,
                lockHeld = false,
                joinOk = true,
                heardOwnBeacon = false,
                multicastReceiveOk = null,
            ),
        )
        assertEquals(
            "multicast_join_failed",
            OpenAppReplicaDiscoverDiag.passivePairMissReason(
                seenViaMulticast = false,
                emulator = false,
                lockHeld = true,
                joinOk = false,
                heardOwnBeacon = false,
                multicastReceiveOk = null,
            ),
        )
        assertEquals(
            "multicast_receive_dead",
            OpenAppReplicaDiscoverDiag.passivePairMissReason(
                seenViaMulticast = false,
                emulator = false,
                lockHeld = true,
                joinOk = true,
                heardOwnBeacon = false,
                multicastReceiveOk = false,
            ),
        )
        assertEquals(
            "peer_multicast_not_heard",
            OpenAppReplicaDiscoverDiag.passivePairMissReason(
                seenViaMulticast = false,
                emulator = false,
                lockHeld = true,
                joinOk = true,
                heardOwnBeacon = true,
                multicastReceiveOk = true,
            ),
        )
        assertEquals(
            "multicast_probe_pending",
            OpenAppReplicaDiscoverDiag.passivePairMissReason(
                seenViaMulticast = false,
                emulator = false,
                lockHeld = true,
                joinOk = true,
                heardOwnBeacon = false,
                multicastReceiveOk = null,
            ),
        )
    }

    @Test
    fun beaconRoundTripIsAnonymousWithoutDisplayName() {
        val text = OpenAppOapBeacon.encode("http://192.168.1.8:8791/", "anon_living_room")
        assertTrue(text.contains("open-app"))
        assertTrue(text.contains("anonymous_id"))
        assertTrue(!text.contains("display_name"))
        assertTrue(!text.contains("sepzok", ignoreCase = true))
        assertTrue(!text.contains("客厅"))
        assertTrue(text.contains("short_code"))
        val b = OpenAppOapBeacon.parse(text)
        assertNotNull(b)
        assertEquals("http://192.168.1.8:8791", b!!.origin)
        assertEquals("anon_living_room", b.anonymousId)
        assertEquals("7A2S", b.shortCode)
        assertEquals("7A2S", OpenAppOapBeacon.shortCode("anon_living_room"))
        assertEquals("TFZ2", OpenAppOapBeacon.shortCode("anon_desk_1"))
        assertEquals("2ZFV", OpenAppOapBeacon.shortCode("anon_abc"))
        val legacy =
            OpenAppOapBeacon.parse("""{"protocol":"open-app","version":1,"origin":"http://192.168.1.8:9"}""")
        assertEquals("http://192.168.1.8:9", legacy!!.origin)
        assertEquals(
            OpenAppOapBeacon.legacyAnonymousId("http://192.168.1.8:9"),
            legacy.anonymousId,
        )
        assertEquals(
            OpenAppOapBeacon.legacyAnonymousId("http://192.168.1.8:9/"),
            OpenAppOapBeacon.legacyAnonymousId("http://192.168.1.8:9"),
        )
        val wireOnly =
            OpenAppOapBeacon.parse(
                """{"protocol":"open-app","version":1,"origin":"http://192.168.1.8:9","short_code":"TFZ2"}""",
            )
        assertEquals("TFZ2", wireOnly!!.shortCode)
        assertTrue(
            wireOnly.shortCode !=
                OpenAppOapBeacon.shortCode(
                    OpenAppOapBeacon.legacyAnonymousId("http://192.168.1.8:9"),
                ),
        )
        assertNull(OpenAppOapBeacon.parse("""{"protocol":"ocp","version":1,"origin":"http://x"}"""))
    }

    @Test
    fun changesEndpointOmitsLocalTierRows() {
        val local =
            OpenAppStorageRecords.Record(
                packageKey = "demo.notes",
                key = "secret",
                value = "本机",
                updatedAt = "2026-01-01T00:00:00.000Z",
                sync = OpenAppStorageRecords.SYNC_LOCAL,
            )
        val linked =
            OpenAppStorageRecords.Record(
                packageKey = "demo.notes",
                key = "shared",
                value = "互联",
                updatedAt = "2026-01-01T00:00:00.000Z",
                sync = OpenAppStorageRecords.SYNC_LINKED,
            )
        val http =
            OpenAppReplicaHttp(
                ownerToken = "tok",
                localOrigin = { "http://127.0.0.1:9" },
                pairsBroker = OpenAppPairBroker(),
                mineClaimBroker = OpenAppMineClaimBroker(),
                listRecords = { listOf(local, linked) },
                importRecords = {},
            )
        val res = http.handle("GET", "/v1/replica/changes", "Bearer tok", null)
        assertEquals(200, res.status)
        assertTrue(res.body.contains("shared"))
        assertTrue(res.body.contains("\"sync\":\"linked\""))
        assertTrue(!res.body.contains("secret"))
        assertTrue(!res.body.contains("本机"))
    }

    @Test
    fun emulatorAdvertiseOriginUsesLoopbackForHostAdbForward() {
        assertEquals(
            "http://127.0.0.1:48123",
            OpenAppReplicaCore.advertiseOrigin("10.0.2.15", 48123, true),
        )
        assertEquals(
            "http://192.168.1.8:8791",
            OpenAppReplicaCore.advertiseOrigin("192.168.1.8", 8791, false),
        )
        assertEquals("10.0.2.2", OpenAppReplicaCore.EMU_HOST_GATEWAY)
    }

    @Test
    fun lanPickPrefersWifiOverVpnPointToPointAndCgNat() {
        assertEquals(
            "192.168.2.173",
            LanCore.pickLanIpv4(
                listOf(
                    LanCandidate(
                        name = "tun0",
                        host = "198.18.0.1",
                        pointToPoint = true,
                    ),
                    LanCandidate(name = "wlan0", host = "192.168.2.173"),
                ),
            ),
        )
        assertEquals(
            "10.0.0.5",
            LanCore.pickLanIpv4(
                listOf(
                    LanCandidate(name = "tun0", host = "198.18.0.1"),
                    LanCandidate(name = "wlan0", host = "10.0.0.5"),
                ),
            ),
        )
        assertNull(
            LanCore.pickLanIpv4(
                listOf(
                    LanCandidate(name = "wlan0", host = "169.254.1.2"),
                    LanCandidate(name = "eth0", host = "192.168.1.2", up = false),
                ),
            ),
        )
    }

    @Test
    fun httpReplicaAlignsStorageBetweenTwoInMemoryHosts() {
        val storeA = ConcurrentHashMap<String, OpenAppStorageRecords.Record>()
        val storeB = ConcurrentHashMap<String, OpenAppStorageRecords.Record>()
        storeB[
            OpenAppStorageRecords.recordId("demo.notes", "title"),
        ] =
            OpenAppStorageRecords.Record(
                packageKey = "demo.notes",
                key = "title",
                value = "手机侧",
                updatedAt = "2026-01-02T00:00:00.000Z",
                sync = OpenAppStorageRecords.SYNC_LINKED,
            )
        val tokenA = "tok-a"
        val tokenB = "tok-b"
        val httpA =
            OpenAppReplicaHttp(
                ownerToken = tokenA,
                localOrigin = { "http://127.0.0.1:9" },
                pairsBroker = OpenAppPairBroker(),
                mineClaimBroker = OpenAppMineClaimBroker(),
                listRecords = { storeA.values.toList() },
                importRecords = { rows ->
                    for (r in rows) {
                        val id = OpenAppStorageRecords.recordId(r.packageKey, r.key)
                        val (merged, _) = OpenAppStorageRecords.merge(storeA[id], r)
                        storeA[id] = merged
                    }
                },
            )
        val httpB =
            OpenAppReplicaHttp(
                ownerToken = tokenB,
                localOrigin = { "http://127.0.0.1:10" },
                pairsBroker = OpenAppPairBroker(),
                mineClaimBroker = OpenAppMineClaimBroker(),
                listRecords = { storeB.values.toList() },
                importRecords = { rows ->
                    for (r in rows) {
                        val id = OpenAppStorageRecords.recordId(r.packageKey, r.key)
                        val (merged, _) = OpenAppStorageRecords.merge(storeB[id], r)
                        storeB[id] = merged
                    }
                },
            )
        val serverB = serve(httpB)
        try {
            val result =
                OpenAppReplicaClient.alignWithPeer(
                    peerOrigin = serverB.origin,
                    peerOwnerToken = tokenB,
                    localOrigin = "http://127.0.0.1:9",
                    localRecords = storeA.values.toList(),
                    applyRemote = { rows ->
                        storeA.clear()
                        for (r in rows) {
                            storeA[OpenAppStorageRecords.recordId(r.packageKey, r.key)] = r
                        }
                    },
                )
            assertTrue(result.applied >= 1)
            val id = OpenAppStorageRecords.recordId("demo.notes", "title")
            assertEquals("手机侧", storeA[id]?.value)
        } finally {
            serverB.close()
        }
        val disco = httpA.handle("GET", "/v1", null, null)
        assertEquals(200, disco.status)
        assertTrue(disco.body.contains("open-app"))
    }

    @Test
    fun httpAnnounceRegistersPeerIdentity() {
        val seen = ConcurrentHashMap<String, Pair<String, String>>()
        val http =
            OpenAppReplicaHttp(
                ownerToken = "tok-b",
                localOrigin = { "http://127.0.0.1:2" },
                pairsBroker = OpenAppPairBroker(),
                mineClaimBroker = OpenAppMineClaimBroker(),
                listRecords = { emptyList() },
                importRecords = {},
                localAnonymousId = { "anon_phone_1" },
                localShortCode = { OpenAppOapBeacon.shortCode("anon_phone_1") },
                onAnnouncePeer = { origin, anon, code ->
                    seen[origin] = anon to code
                },
            )
        val server = serve(http)
        try {
            val expected = OpenAppOapBeacon.shortCode("anon_desk_1")
            OpenAppReplicaClient.postAnnounce(
                peerOrigin = server.origin,
                origin = "http://192.168.1.8:8791",
                anonymousId = "anon_desk_1",
                shortCode = expected,
            )
            assertEquals("anon_desk_1" to expected, seen["http://192.168.1.8:8791"])
            val legacyCode =
                OpenAppOapBeacon.shortCode(
                    OpenAppOapBeacon.legacyAnonymousId("http://192.168.1.8:8791"),
                )
            assertTrue(expected != legacyCode)
            val v1 = http.handle("GET", "/v1", null, null)
            assertEquals(200, v1.status)
            assertTrue(v1.body.contains("anonymous_id"))
            assertTrue(v1.body.contains("short_code"))
            assertTrue(v1.body.contains("anon_phone_1"))
        } finally {
            server.close()
        }
    }

    @Test
    fun mineClaimOutgoingStaysOpenUntilDeferredAcceptResolvesIt() {
        val broker = OpenAppMineClaimBroker()
        val session = broker.beginOutgoing("https://node.example", "dev-1", "托管")
        assertTrue(broker.hasOutgoing(session.claimId))
        assertTrue(
            broker.finishOutgoingAccept(
                session.claimId,
                "https://node.example",
                "node-anon",
                "托管",
                "node-anon",
            ),
        )
        assertTrue(!broker.hasOutgoing(session.claimId))
        assertEquals(true, broker.takeResolvedOutgoing(session.claimId)?.accepted)
    }

    @Test
    fun outgoingOfferCanCancelAndHasOutgoingTracksSession() {
        val broker = OpenAppPairBroker()
        val session = broker.beginOutgoing("http://192.168.1.10:5000")
        assertTrue(broker.hasOutgoing(session.offerId))
        broker.cancelOutgoing(session.offerId)
        assertTrue(!broker.hasOutgoing(session.offerId))
    }

    @Test
    fun rankRelocationCandidatesPrefersAnonymousIdOverSameHostOnly() {
        val ranked =
            OpenAppReplicaCore.rankRelocationCandidates(
                staleOrigin = "http://192.168.1.188:55766",
                bondAnonymousId = "anon_handpan",
                peers =
                    listOf(
                        Triple("http://192.168.1.188:111", "anon_other", 9_000L),
                        Triple("http://192.168.1.188:52096", "anon_handpan", 5_000L),
                        Triple("http://10.0.0.2:9", "anon_handpan", 8_000L),
                    ),
            )
        // Identity match first (newer seenAt), never the other node on same host.
        assertEquals(
            listOf("http://10.0.0.2:9", "http://192.168.1.188:52096"),
            ranked,
        )
        val hostOnly =
            OpenAppReplicaCore.rankRelocationCandidates(
                staleOrigin = "http://192.168.1.188:55766",
                bondAnonymousId = "",
                peers =
                    listOf(
                        Triple("http://192.168.1.188:52096", "anon_x", 1L),
                        Triple("http://10.0.0.2:9", "anon_y", 9L),
                    ),
            )
        assertEquals(listOf("http://192.168.1.188:52096"), hostOnly)
    }

    @Test
    fun shouldRelocateBondByAnonymousIdEvenWhenOldOriginAbsent() {
        assertTrue(
            OpenAppReplicaCore.shouldRelocateBond(
                bondOrigin = "http://192.168.1.188:55766",
                freshOrigin = "http://192.168.1.188:52096",
                bondAnonymousId = "anon_handpan",
                beaconAnonymousId = "anon_handpan",
            ),
        )
        // Different nodes on same host must not relocate by host alone.
        assertTrue(
            !OpenAppReplicaCore.shouldRelocateBond(
                bondOrigin = "http://192.168.1.188:55766",
                freshOrigin = "http://192.168.1.188:52096",
                bondAnonymousId = "anon_handpan",
                beaconAnonymousId = "anon_other_node",
            ),
        )
        assertTrue(
            !OpenAppReplicaCore.shouldRelocateBond(
                bondOrigin = "http://192.168.1.188:55766",
                freshOrigin = "http://192.168.1.188:52096",
                bondAnonymousId = "",
                beaconAnonymousId = "anon_handpan",
                matchByTokenProbe = false,
            ),
        )
        assertTrue(
            OpenAppReplicaCore.shouldRelocateBond(
                bondOrigin = "http://192.168.1.188:55766",
                freshOrigin = "http://192.168.1.188:52096",
                bondAnonymousId = "",
                beaconAnonymousId = "anon_handpan",
                matchByTokenProbe = true,
            ),
        )
        assertTrue(
            OpenAppReplicaCore.sameLanHost(
                "http://192.168.1.188:55766",
                "http://192.168.1.188:52096",
            ),
        )
    }

    @Test
    fun moveBondPreservesAnonymousIdAcrossPortChurn() {
        val broker = OpenAppPairBroker()
        broker.setBond(
            "http://192.168.1.188:55766",
            "saas_tok",
            autoConnect = true,
            anonymousId = "anon_handpan",
        )
        assertTrue(
            broker.moveBond(
                "http://192.168.1.188:55766",
                "http://192.168.1.188:52096",
            ),
        )
        assertNull(broker.bondFor("http://192.168.1.188:55766"))
        val moved = broker.bondFor("http://192.168.1.188:52096")
        assertNotNull(moved)
        assertEquals("saas_tok", moved!!.token)
        assertEquals("anon_handpan", moved.anonymousId)
        assertTrue(moved.autoConnect)
    }

    @Test
    fun finishOutgoingAcceptStoresAnonymousId() {
        val broker = OpenAppPairBroker()
        val session = broker.beginOutgoing("http://192.168.1.188:9")
        assertTrue(
            broker.finishOutgoingAccept(
                offerId = session.offerId,
                fromOrigin = "http://192.168.1.188:9",
                peerToken = "tok-peer",
                autoConnect = true,
                anonymousId = "anon_desk",
            ),
        )
        assertEquals("anon_desk", broker.bondFor("http://192.168.1.188:9")!!.anonymousId)
    }

    @Test
    fun confirmPairExchangesOwnerTokensWithoutPriorBearer() {
        val brokerA = OpenAppPairBroker()
        val brokerB = OpenAppPairBroker()
        val httpA =
            OpenAppReplicaHttp(
                ownerToken = "tok-a",
                localOrigin = { "http://127.0.0.1:1" },
                pairsBroker = brokerA,
                mineClaimBroker = OpenAppMineClaimBroker(),
                listRecords = { emptyList() },
                importRecords = {},
            )
        val httpB =
            OpenAppReplicaHttp(
                ownerToken = "tok-b",
                localOrigin = { "http://127.0.0.1:2" },
                pairsBroker = brokerB,
                mineClaimBroker = OpenAppMineClaimBroker(),
                listRecords = { emptyList() },
                importRecords = {},
            )
        val serverA = serve(httpA)
        val serverB = serve(httpB)
        try {
            val session = brokerA.beginOutgoing(serverB.origin)
            OpenAppReplicaClient.postPairOffer(
                peerOrigin = serverB.origin,
                offerId = session.offerId,
                fromOrigin = serverA.origin,
                displayName = "运行存储",
                pairCode = session.pairCode,
                anonymousId = "anon_desk_1",
                shortCode = "TFZ2",
            )
            val incoming = brokerB.listIncoming()
            assertEquals(1, incoming.size)
            assertEquals(session.offerId, incoming[0].id)
            assertEquals(session.pairCode, incoming[0].pairCode)
            assertEquals("anon_desk_1", incoming[0].anonymousId)
            assertEquals("TFZ2", incoming[0].shortCode)
            val accept =
                OpenAppReplicaClient.postPairAccept(
                    initiatorOrigin = serverA.origin,
                    offerId = session.offerId,
                    fromOrigin = serverB.origin,
                    ownerToken = "tok-b",
                    anonymousId = "anon_phone_1",
                    shortCode = OpenAppOapBeacon.shortCode("anon_phone_1"),
                )
            assertEquals("tok-a", accept.ownerToken)
            assertEquals("tok-b", brokerA.tokenFor(serverB.origin))
            assertTrue(brokerA.autoConnect(serverB.origin))
            assertEquals(
                "anon_phone_1",
                brokerA.bondFor(serverB.origin)!!.anonymousId,
            )
        } finally {
            serverA.close()
            serverB.close()
        }
    }

    @Test
    fun pairChangesHidesMineSpaceFromOtherPeersAndExposesToMinePeers() {
        val mine =
            OpenAppStorageRecords.Record(
                packageKey = "mine.notes",
                key = "secret",
                value = "本人",
                updatedAt = "2026-01-01T00:00:00.000Z",
                sync = OpenAppStorageRecords.SYNC_LINKED,
            )
        val shared =
            OpenAppStorageRecords.Record(
                packageKey = "shared.chat",
                key = "msg",
                value = "互联",
                updatedAt = "2026-01-01T00:00:00.000Z",
                sync = OpenAppStorageRecords.SYNC_LINKED,
            )
        val mineOrigins = mutableSetOf<String>()
        val minePackages = mutableSetOf("mine.notes")
        val http =
            OpenAppReplicaHttp(
                ownerToken = "tok",
                localOrigin = { "http://127.0.0.1:9" },
                pairsBroker = OpenAppPairBroker(),
                mineClaimBroker = OpenAppMineClaimBroker(),
                listRecords = { listOf(mine, shared) },
                importRecords = {},
                isMinePeerOrigin = { mineOrigins.contains(it.trim().trimEnd('/')) },
                isMineSpacePackage = { minePackages.contains(it) },
            )
        val otherPair =
            http.handle(
                "POST",
                "/v1/replica/pairs",
                "Bearer tok",
                """{"peer_origin":"http://10.0.0.2:1"}""",
            )
        assertEquals(201, otherPair.status)
        val otherTok = JSONObject(otherPair.body).getString("token")
        val otherChanges =
            http.handle("GET", "/v1/replica/changes", "Bearer $otherTok", null)
        assertEquals(200, otherChanges.status)
        assertTrue(otherChanges.body.contains("shared.chat"))
        assertTrue(!otherChanges.body.contains("mine.notes"))
        assertTrue(!otherChanges.body.contains("本人"))

        mineOrigins.add("http://192.168.1.8:8791")
        val minePair =
            http.handle(
                "POST",
                "/v1/replica/pairs",
                "Bearer tok",
                """{"peer_origin":"http://192.168.1.8:8791"}""",
            )
        val mineTok = JSONObject(minePair.body).getString("token")
        val mineChanges =
            http.handle("GET", "/v1/replica/changes", "Bearer $mineTok", null)
        assertEquals(200, mineChanges.status)
        assertTrue(mineChanges.body.contains("mine.notes"))
        assertTrue(mineChanges.body.contains("本人"))
        assertTrue(!mineChanges.body.contains("shared.chat"))
    }

    @Test
    fun hostCapabilityRoutesRequireMinePeer() {
        val mineOrigins = mutableSetOf<String>()
        val http =
            OpenAppReplicaHttp(
                ownerToken = "tok",
                localOrigin = { "http://127.0.0.1:9" },
                pairsBroker = OpenAppPairBroker(),
                mineClaimBroker = OpenAppMineClaimBroker(),
                listRecords = { emptyList() },
                importRecords = {},
                isMinePeerOrigin = { mineOrigins.contains(it.trim().trimEnd('/')) },
            ).withHostCapabilityHandlers(
                list = {
                    JSONArray().put(
                        JSONObject().put("slot", "chat.reply").put("ready", true),
                    )
                },
                rpc = { _, _, _, _ ->
                    JSONObject()
                        .put("ok", true)
                        .put("status", 200)
                        .put("body", JSONObject().put("text", "ok"))
                },
                session = { _, _, _ ->
                    JSONObject()
                        .put("ok", true)
                        .put("status", 200)
                        .put("body", JSONObject().put("sessionId", "hs_test"))
                },
            )
        val otherPair =
            http.handle(
                "POST",
                "/v1/replica/pairs",
                "Bearer tok",
                """{"peer_origin":"http://10.0.0.2:1"}""",
            )
        val otherTok = JSONObject(otherPair.body).getString("token")
        assertEquals(
            403,
            http.handle("GET", "/v1/replica/host-capabilities", "Bearer $otherTok", null).status,
        )
        assertEquals(
            403,
            http.handle(
                "POST",
                "/v1/replica/host-rpc",
                "Bearer $otherTok",
                """{"slot":"chat.reply","method":"chat","body":{}}""",
            ).status,
        )
        assertEquals(
            403,
            http.handle(
                "POST",
                "/v1/replica/host-session",
                "Bearer $otherTok",
                """{"op":"open","slot":"speech.mic"}""",
            ).status,
        )

        mineOrigins.add("http://192.168.1.8:8791")
        val minePair =
            http.handle(
                "POST",
                "/v1/replica/pairs",
                "Bearer tok",
                """{"peer_origin":"http://192.168.1.8:8791"}""",
            )
        val mineTok = JSONObject(minePair.body).getString("token")
        val caps =
            http.handle("GET", "/v1/replica/host-capabilities", "Bearer $mineTok", null)
        assertEquals(200, caps.status)
        assertTrue(caps.body.contains("chat.reply"))
        val rpc =
            http.handle(
                "POST",
                "/v1/replica/host-rpc",
                "Bearer $mineTok",
                """{"slot":"chat.reply","method":"chat","body":{}}""",
            )
        assertEquals(200, rpc.status)
        assertTrue(rpc.body.contains("\"ok\":true") || rpc.body.contains("\"text\""))
        val session =
            http.handle(
                "POST",
                "/v1/replica/host-session",
                "Bearer $mineTok",
                """{"op":"open","slot":"speech.mic"}""",
            )
        assertEquals(200, session.status)
        assertTrue(session.body.contains("hs_test"))
    }

    @Test
    fun otherPeerAlignExcludesMineSpacePackages() {
        val storeB = ConcurrentHashMap<String, OpenAppStorageRecords.Record>()
        storeB[OpenAppStorageRecords.recordId("mine.notes", "x")] =
            OpenAppStorageRecords.Record(
                packageKey = "mine.notes",
                key = "x",
                value = "leak",
                updatedAt = "2026-01-02T00:00:00.000Z",
                sync = OpenAppStorageRecords.SYNC_LINKED,
            )
        storeB[OpenAppStorageRecords.recordId("shared.chat", "y")] =
            OpenAppStorageRecords.Record(
                packageKey = "shared.chat",
                key = "y",
                value = "ok",
                updatedAt = "2026-01-02T00:00:00.000Z",
                sync = OpenAppStorageRecords.SYNC_LINKED,
            )
        val httpB =
            OpenAppReplicaHttp(
                ownerToken = "tok-b",
                localOrigin = { "http://127.0.0.1:10" },
                pairsBroker = OpenAppPairBroker(),
                mineClaimBroker = OpenAppMineClaimBroker(),
                listRecords = { storeB.values.toList() },
                importRecords = {},
                isMineSpacePackage = { it == "mine.notes" },
            )
        val serverB = serve(httpB)
        try {
            val storeA = ConcurrentHashMap<String, OpenAppStorageRecords.Record>()
            OpenAppReplicaClient.alignWithPeer(
                peerOrigin = serverB.origin,
                peerOwnerToken = "tok-b",
                localOrigin = "http://127.0.0.1:9",
                localRecords = emptyList(),
                applyRemote = { rows ->
                    storeA.clear()
                    for (r in rows) {
                        storeA[OpenAppStorageRecords.recordId(r.packageKey, r.key)] = r
                    }
                },
                mineSpaceOnly = false,
                isMineSpacePackage = { it == "mine.notes" },
            )
            assertEquals("ok", storeA[OpenAppStorageRecords.recordId("shared.chat", "y")]?.value)
            assertTrue(storeA[OpenAppStorageRecords.recordId("mine.notes", "x")] == null)
        } finally {
            serverB.close()
        }
    }

    @Test
    fun mineSpaceOnlyPeerFilterSkipsPackagesNotInReplacedSet() {
        // Simulates JS replaceMineSpacePackagesNative for one peer (only desk.notes).
        val allowed = setOf("desk.notes")
        val minePeerOrigin = "http://127.0.0.1:12"
        val storeB = ConcurrentHashMap<String, OpenAppStorageRecords.Record>()
        storeB[OpenAppStorageRecords.recordId("desk.notes", "a")] =
            OpenAppStorageRecords.Record(
                packageKey = "desk.notes",
                key = "a",
                value = "for-desk",
                updatedAt = "2026-01-02T00:00:00.000Z",
                sync = OpenAppStorageRecords.SYNC_LINKED,
            )
        storeB[OpenAppStorageRecords.recordId("phone.only", "b")] =
            OpenAppStorageRecords.Record(
                packageKey = "phone.only",
                key = "b",
                value = "not-for-desk",
                updatedAt = "2026-01-02T00:00:00.000Z",
                sync = OpenAppStorageRecords.SYNC_LINKED,
            )
        val httpB =
            OpenAppReplicaHttp(
                ownerToken = "tok-peer",
                localOrigin = { "http://127.0.0.1:11" },
                pairsBroker = OpenAppPairBroker(),
                mineClaimBroker = OpenAppMineClaimBroker(),
                listRecords = { storeB.values.toList() },
                importRecords = {},
                isMinePeerOrigin = {
                    it.trim().trimEnd('/') == minePeerOrigin
                },
                isMineSpacePackage = { allowed.contains(it) },
            )
        val serverB = serve(httpB)
        try {
            val storeA = ConcurrentHashMap<String, OpenAppStorageRecords.Record>()
            OpenAppReplicaClient.alignWithPeer(
                peerOrigin = serverB.origin,
                peerOwnerToken = "tok-peer",
                localOrigin = minePeerOrigin,
                localRecords = emptyList(),
                applyRemote = { rows ->
                    storeA.clear()
                    for (r in rows) {
                        storeA[OpenAppStorageRecords.recordId(r.packageKey, r.key)] = r
                    }
                },
                mineSpaceOnly = true,
                isMineSpacePackage = { allowed.contains(it) },
            )
            assertEquals(
                "for-desk",
                storeA[OpenAppStorageRecords.recordId("desk.notes", "a")]?.value,
            )
            assertNull(storeA[OpenAppStorageRecords.recordId("phone.only", "b")])
        } finally {
            serverB.close()
        }
    }

    private data class LiveServer(
        val origin: String,
        val close: () -> Unit,
    )

    private fun serve(handler: OpenAppReplicaHttp): LiveServer {
        val sock = ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"))
        val running = AtomicBoolean(true)
        val pool = Executors.newCachedThreadPool()
        pool.execute {
            while (running.get()) {
                try {
                    val client = sock.accept()
                    pool.execute { handleSocket(client, handler) }
                } catch (_: Throwable) {
                    if (!running.get()) break
                }
            }
        }
        val origin = "http://127.0.0.1:${sock.localPort}"
        return LiveServer(origin) {
            running.set(false)
            try {
                sock.close()
            } catch (_: Throwable) {
            }
            pool.shutdownNow()
        }
    }

    private fun handleSocket(socket: Socket, handler: OpenAppReplicaHttp) {
        try {
            socket.soTimeout = 5000
            val input = BufferedInputStream(socket.getInputStream())
            val header = ByteArray(8192)
            var n = 0
            var end = -1
            while (n < header.size) {
                val b = input.read()
                if (b < 0) break
                header[n++] = b.toByte()
                if (n >= 4 &&
                    header[n - 4] == '\r'.code.toByte() &&
                    header[n - 3] == '\n'.code.toByte() &&
                    header[n - 2] == '\r'.code.toByte() &&
                    header[n - 1] == '\n'.code.toByte()
                ) {
                    end = n
                    break
                }
            }
            if (end < 0) return
            val headerText = String(header, 0, end, StandardCharsets.US_ASCII)
            val lines = headerText.split("\r\n")
            val parts = lines[0].split(' ')
            val method = parts[0]
            val path = parts[1]
            var contentLength = 0
            var authorization: String? = null
            for (i in 1 until lines.size) {
                val line = lines[i]
                if (line.isEmpty()) break
                val colon = line.indexOf(':')
                if (colon <= 0) continue
                val name = line.substring(0, colon).trim().lowercase()
                val value = line.substring(colon + 1).trim()
                if (name == "content-length") contentLength = value.toIntOrNull() ?: 0
                if (name == "authorization") authorization = value
            }
            val body =
                if (contentLength > 0) {
                    val buf = ByteArray(contentLength)
                    var off = 0
                    while (off < contentLength) {
                        val r = input.read(buf, off, contentLength - off)
                        if (r < 0) break
                        off += r
                    }
                    String(buf, 0, off, StandardCharsets.UTF_8)
                } else {
                    null
                }
            val res = handler.handle(method, path, authorization, body)
            val bytes = res.body.toByteArray(StandardCharsets.UTF_8)
            val out = BufferedOutputStream(socket.getOutputStream())
            val head =
                "HTTP/1.1 ${res.status} OK\r\nContent-Type: ${res.contentType}\r\n" +
                    "Content-Length: ${bytes.size}\r\nConnection: close\r\n\r\n"
            out.write(head.toByteArray(StandardCharsets.US_ASCII))
            out.write(bytes)
            out.flush()
        } finally {
            try {
                socket.close()
            } catch (_: Throwable) {
            }
        }
    }
}
