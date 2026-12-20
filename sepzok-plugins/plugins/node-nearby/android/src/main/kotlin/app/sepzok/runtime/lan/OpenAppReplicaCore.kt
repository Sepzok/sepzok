package app.sepzok.runtime.lan

import android.content.Context
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.util.Log
import app.sepzok.plugin.DeviceEnvironment
import app.sepzok.plugin.OpenAppStoreBridge
import app.sepzok.runtime.lan.generated.CapabilityRegistry
import app.sepzok.runtime.studio.OpenAppStorageRecords
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.net.DatagramPacket
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.MulticastSocket
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.net.URL
import java.nio.charset.StandardCharsets
import java.util.Collections
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import org.json.JSONArray
import org.json.JSONObject

/**
 * System-side OAP replica: UDP discover + confirm pair + HTTP changes/import.
 * Same contract as macos-store so phone and Mac run+store can align on LAN.
 *
 * Primary path: discover → [rpc] `requestPair` → peer confirms → tokens exchanged.
 * [rpc] `setPeerToken` remains for harness only.
 *
 * Emulator: multicast usually does not reach the host Wi‑Fi. Beacons advertise
 * `http://127.0.0.1:{port}` (host reaches via `adb forward`) and are also unicast
 * to [EMU_HOST_GATEWAY]. Host→emulator discovery uses [rpc] `notePeer` from the
 * host discover bridge (see `scripts/emu-oap-discover-bridge.mjs`).
 */
class OpenAppReplicaCore(private val context: Context) {
    private val lock = Any()
    private val executor = Executors.newCachedThreadPool()
    private val scheduler = Executors.newSingleThreadScheduledExecutor()
    private val running = AtomicBoolean(false)
    private val exposed = AtomicBoolean(false)
    private val alignInFlight = ConcurrentHashMap.newKeySet<String>()
    private val peers = ConcurrentHashMap<String, PeerRow>()
    private val promptedPeers = ConcurrentHashMap.newKeySet<String>()
    /** Last unicast identity reply per peer origin (ms) — reverse discover when multicast fails. */
    private val lastUnicastReplyAt = ConcurrentHashMap<String, Long>()
    private val probeCache = PeerProbeCache(PEER_PROBE_CACHE_MS)
    /** Origins with a background probe refresh already queued. */
    private val probeRefreshInFlight = ConcurrentHashMap.newKeySet<String>()
    val pairsBroker = OpenAppPairBroker()
    val mineClaimBroker = OpenAppMineClaimBroker()

    /** Self-echo of our own beacon (multicast receive path alive). */
    @Volatile
    private var heardOwnBeacon = false
    @Volatile
    private var exposedAtMs = 0L
    /** Developer diag: MulticastLock held after start. */
    @Volatile
    private var multicastLockHeld = false
    /** Developer diag: NIC name used for join, or empty = any. */
    @Volatile
    private var multicastBindIface = ""
    /** Developer diag: group join succeeded (primary or fallback). */
    @Volatile
    private var multicastJoinOk = false

    private var server: ServerSocket? = null
    private var multicast: MulticastSocket? = null
    private var multicastLock: WifiManager.MulticastLock? = null
    private var beaconTask: ScheduledFuture<*>? = null
    private var lanIp: String? = null
    private var port: Int = 0
    /** Origin peers should dial (loopback on emulator after adb forward). */
    private var origin: String = ""
    /** Bind address origin (`http://10.0.2.15:…` on emulator). */
    private var bindOrigin: String = ""
    private var emulatorMode: Boolean = false
    private var http: OpenAppReplicaHttp? = null
    private val localDisplayName: String = resolveLocalDisplayName(context)
    private val localAnonymousId: String = resolveLocalAnonymousId(context)
    private val bleLink = OapBleLink(context.applicationContext)
    private var shareHotspot: WifiManager.LocalOnlyHotspotReservation? = null
    @Volatile private var shareSsid: String = ""
    @Volatile private var sharePassword: String = ""
    /** Legacy exclusive prefer (older clients). Derived from channels when reporting. */
    @Volatile
    private var discoverTransport: String = TRANSPORT_BLE
    /** Independent discovery switches — both may be on. */
    @Volatile
    private var discoverBle: Boolean = true
    @Volatile
    private var discoverLan: Boolean = true

    /** UI: incoming pair offer (show code + Allow / Reject + auto-connect). */
    @Volatile
    var onIncomingOffer: ((OpenAppPairBroker.Offer) -> Unit)? = null
    /** Peer POST /v1/replica/action — host queues quickAction / port like local invoke. */
    var onPeerAction: ((packageKey: String, action: String, payload: Any?) -> Unit)? = null

    /**
     * Mine host-rpc: slot → native engine envelope JSON
     * (`{ok,status,body}`). Null when engines not wired yet.
     */
    var onHostRpc:
        ((slot: String, method: String, body: JSONObject) -> JSONObject)? = null

    /** Slot readiness for host-capabilities (engine linked, not share gate). */
    var onHostSlotReady: ((slot: String) -> Boolean)? = null

    /** Sensor consent UI: return true if user allowed this session. */
    var onHostSessionConsent: ((slot: String, sessionId: String) -> Boolean)? = null

    /** Owner UI: pick a space id from display names (session.data multi-space). */
    var onSessionDataSpacePick: ((spaces: List<Pair<String, String>>) -> String?)? = null

    /** UI: discovered unpaired peer (optional prompt to start connect). */
    @Volatile
    var onPeerDiscovered: ((origin: String, label: String) -> Unit)? = null

    /** UI: local pair code while waiting for peer allow. */
    @Volatile
    var onOutgoingPairCode: ((peerOrigin: String, pairCode: String) -> Unit)? = null

    private val prefs =
        context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    init {
        loadBondsFromPrefs()
        loadDiscoverChannels()
        pairsBroker.onIncomingChanged = {
            val first = pairsBroker.listIncoming().firstOrNull()
            if (first != null) {
                // Pair offer carries initiator identity — register before Allow so short code matches.
                onPeerBeacon(
                    first.fromOrigin,
                    first.anonymousId,
                    first.shortCode,
                    viaMulticast = false,
                    viaBle = true,
                )
                onIncomingOffer?.invoke(first)
            }
        }
        pairsBroker.onBonded = { peer, auto ->
            persistBonds()
            markPeerPaired(peer, autoConnect = auto)
            if (auto) scheduleAlign(peer)
        }
        bleLink.onPeerIdentity = { id ->
            for (o in id.lanOrigins) {
                onPeerBeacon(
                    o,
                    id.anonymousId,
                    id.shortCode,
                    viaMulticast = false,
                    viaBle = true,
                )
            }
        }
        bleLink.onPairOffer = { offer ->
            pairsBroker.ingestIncoming(
                offerId = offer.offerId,
                fromOrigin = offer.fromOrigin,
                displayName = "",
                pairCode = offer.pairCode,
                anonymousId = offer.anonymousId,
                shortCode = offer.shortCode,
            )
            onPeerBeacon(
                offer.fromOrigin,
                offer.anonymousId,
                offer.shortCode,
                viaMulticast = false,
                viaBle = true,
            )
        }
        bleLink.onPairAccept = { accept ->
            if (
                pairsBroker.finishOutgoingAccept(
                    offerId = accept.offerId,
                    fromOrigin = accept.fromOrigin,
                    peerToken = accept.peerToken,
                    autoConnect = accept.autoConnect,
                    anonymousId = accept.anonymousId,
                )
            ) {
                persistBonds()
                onPeerBeacon(
                    accept.fromOrigin,
                    accept.anonymousId,
                    accept.shortCode,
                    viaMulticast = false,
                    viaBle = true,
                )
            }
        }
        bleLink.onOriginPush = { id ->
            for (o in id.lanOrigins) {
                onPeerBeacon(
                    o,
                    id.anonymousId,
                    id.shortCode,
                    viaMulticast = false,
                    viaBle = true,
                )
            }
        }
        bleLink.onShareLan = { share ->
            if (share.active) {
                shareSsid = share.ssid
                sharePassword = share.password
            } else if (shareHotspot == null) {
                shareSsid = ""
                sharePassword = ""
            }
        }
    }

    val ownerToken: String
        get() {
            val existing = prefs.getString(KEY_OWNER, null)?.trim().orEmpty()
            if (existing.isNotEmpty()) return existing
            val created = "and_" + UUID.randomUUID().toString().replace("-", "").take(24)
            prefs.edit().putString(KEY_OWNER, created).apply()
            return created
        }

    var peerOwnerToken: String
        get() = prefs.getString(KEY_PEER, "")?.trim().orEmpty()
        set(value) {
            prefs.edit().putString(KEY_PEER, value.trim()).apply()
        }

    fun rpc(method: String, bodyJson: String?): String {
        return try {
            val body =
                if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
            when (method) {
                "available" ->
                    ok(JSONObject().put("available", LanCore.detectLanIpv4() != null))
                // Listen-only: HTTP + receive beacons; no outbound broadcast until setExposed.
                "start" -> ok(start(expose = false))
                "startListen" -> ok(start(expose = false))
                "setExposed" -> {
                    val on = body.optBoolean("exposed", true)
                    if (on) {
                        if (!running.get()) start(expose = true)
                        else setExposed(true)
                    } else {
                        setExposed(false)
                    }
                    ok(status())
                }
                "setDiscoverTransport" -> {
                    val transport = body.optString("transport", "").trim()
                    if (transport != TRANSPORT_BLE && transport != TRANSPORT_LAN) {
                        err(400, "transport must be ble or lan_multicast")
                    } else {
                        setDiscoverTransport(transport)
                        ok(status())
                    }
                }
                "setDiscoverChannels" -> {
                    val ble = body.optBoolean("ble", discoverBle)
                    val lan = body.optBoolean("lan", discoverLan)
                    setDiscoverChannels(ble = ble, lan = lan)
                    ok(status())
                }
                "stop" -> {
                    stop()
                    ok(JSONObject().put("ok", true))
                }
                "status" -> {
                    refreshLanBindIfStale()
                    ok(status())
                }
                "probePeer" -> {
                    val peer = body.optString("peer_origin", "").trim().trimEnd('/')
                    val fresh = body.optBoolean("fresh", false)
                    if (peer.isEmpty()) {
                        err(400, "peer_origin required")
                    } else if (fresh) {
                        // User-driven connect / remap: may relocate, then real probe.
                        val live = ensureReachableBondOrigin(peer)
                        ok(
                            JSONObject()
                                .put("ok", true)
                                .put("reachable", probePeerReachable(live, forceFresh = true))
                                .put("origin", live)
                                .put("resolved", live != peer),
                        )
                    } else {
                        // Status polls must not block the WebView JS bridge.
                        val cached = probeCache.getFresh(peer)
                        if (cached != null) {
                            ok(
                                JSONObject()
                                    .put("ok", true)
                                    .put("reachable", cached)
                                    .put("origin", peer)
                                    .put("resolved", false),
                            )
                        } else {
                            val stale = probeCache.getStale(peer)
                            scheduleProbeRefresh(peer)
                            ok(
                                JSONObject()
                                    .put("ok", true)
                                    .put("reachable", stale ?: false)
                                    .put("origin", peer)
                                    .put("resolved", false),
                            )
                        }
                    }
                }
                // HTTPS WebView cannot fetch cleartext LAN peers — native GET for open-app /v1.
                "peerGetJson" -> {
                    val peer = body.optString("peer_origin", "").trim().trimEnd('/')
                    val path = body.optString("path", "").trim()
                    if (peer.isEmpty() || path.isEmpty()) {
                        err(400, "peer_origin and path required")
                    } else if (!isAllowedPeerGetJsonPath(path)) {
                        err(400, "path not allowed")
                    } else {
                        ok(peerGetJson(peer, path))
                    }
                }
                "shareLanStart" -> ok(startShareHotspot())
                "shareLanStop" -> {
                    stopShareHotspot()
                    ok(JSONObject().put("ok", true))
                }
                "shareLanStatus" ->
                    ok(
                        JSONObject()
                            .put("ok", true)
                            .put("active", shareHotspot != null)
                            .put("ssid", shareSsid)
                            .put("password", sharePassword),
                    )
                "pushLanOrigins" -> {
                    pushLanOriginsOverBle()
                    ok(JSONObject().put("ok", true))
                }
                "setPeerToken" -> {
                    peerOwnerToken = body.optString("peer_owner_token", "")
                    ok(JSONObject().put("ok", true).put("auto_align", peerOwnerToken.isNotEmpty()))
                }
                "notePeer" -> {
                    val peer = body.optString("peer_origin", "").trim().trimEnd('/')
                    val anon =
                        body.optString("anonymous_id", "").trim().ifEmpty {
                            // Prefer shared legacy seed from origin; ignore display_name for codes.
                            if (peer.isNotEmpty()) OpenAppOapBeacon.legacyAnonymousId(peer) else ""
                        }
                    val wireCode = body.optString("short_code", "").trim()
                    if (peer.isEmpty()) {
                        err(400, "peer_origin required")
                    } else if (isLocalOrigin(peer)) {
                        ok(JSONObject().put("ok", true).put("ignored", true))
                    } else {
                        onPeerBeacon(
                            peer,
                            anon,
                            wireCode,
                            viaMulticast = false,
                            viaBle = false,
                            viaScan = true,
                        )
                        ok(JSONObject().put("ok", true).put("origin", peer))
                    }
                }
                "requestPair" -> {
                    val peer = body.optString("peer_origin", "").trim().trimEnd('/')
                    if (peer.isEmpty()) {
                        err(400, "peer_origin required")
                    } else if (pairsBroker.isPaired(peer)) {
                        err(400, "已信任该设备，请直接连接")
                    } else if (!probePeerReachable(peer, forceFresh = true)) {
                        // Fail fast — do not hang the JS bridge on postPairOffer (8s+)
                        // when the peer is on another network / behind a system proxy.
                        err(503, LAN_UNREACHABLE_CONNECT)
                    } else {
                        val code = requestPairBlocking(peer)
                        ok(
                            JSONObject()
                                .put("ok", true)
                                .put("peer_origin", peer)
                                .put("pair_code", code),
                        )
                    }
                }
                "connect" -> {
                    val peer = body.optString("peer_origin", "").trim().trimEnd('/')
                    if (peer.isEmpty()) {
                        err(400, "peer_origin required")
                    } else {
                        val live = ensureReachableBondOrigin(peer)
                        if (!probePeerReachable(live, forceFresh = true)) {
                            err(503, LAN_UNREACHABLE_CONNECT)
                        } else {
                            val token = resolvePeerToken(live)
                            if (token.isEmpty()) {
                                err(400, "尚未信任该设备，请先连接并确认配对码")
                            } else {
                                val r = alignBlocking(live, token)
                                markPeerAligned(live, paired = true)
                                ok(
                                    JSONObject()
                                        .put("ok", true)
                                        .put("applied", r.applied)
                                        .put("exported", r.exported)
                                        .put("origin", live)
                                        .put("resolved", live != peer),
                                )
                            }
                        }
                    }
                }
                "acceptPair" -> {
                    val offerId = body.optString("offer_id", "").trim()
                    val auto = body.optBoolean("auto_connect", true)
                    val affinity =
                        OpenAppPairBroker.normalizeAffinity(
                            body.optString("affinity", OpenAppPairBroker.AFFINITY_NONE),
                        )
                    if (offerId.isEmpty()) {
                        err(400, "offer_id required")
                    } else {
                        acceptPairBlocking(
                            offerId,
                            autoConnect = auto,
                            affinity = affinity,
                        )
                        ok(
                            JSONObject()
                                .put("ok", true)
                                .put("offer_id", offerId)
                                .put("auto_connect", auto || affinity == OpenAppPairBroker.AFFINITY_FREQUENT)
                                .put("affinity", affinity),
                        )
                    }
                }
                "setAutoConnect" -> {
                    val peer = body.optString("peer_origin", "").trim().trimEnd('/')
                    val enabled = body.optBoolean("auto_connect", true)
                    if (peer.isEmpty() || !pairsBroker.isPaired(peer)) {
                        err(400, "peer_origin required or not trusted")
                    } else {
                        pairsBroker.setAutoConnect(peer, enabled)
                        persistBonds()
                        markPeerPaired(peer, autoConnect = pairsBroker.autoConnect(peer))
                        ok(
                            JSONObject()
                                .put("ok", true)
                                .put("auto_connect", pairsBroker.autoConnect(peer))
                                .put("affinity", pairsBroker.affinity(peer)),
                        )
                    }
                }
                "setPeerAffinity" -> {
                    val peer = body.optString("peer_origin", "").trim().trimEnd('/')
                    val affinity =
                        OpenAppPairBroker.normalizeAffinity(body.optString("affinity", ""))
                    if (peer.isEmpty() || !pairsBroker.isPaired(peer)) {
                        err(400, "peer_origin required or not trusted")
                    } else {
                        pairsBroker.setAffinity(peer, affinity)
                        persistBonds()
                        markPeerPaired(peer, autoConnect = pairsBroker.autoConnect(peer))
                        ok(
                            JSONObject()
                                .put("ok", true)
                                .put("affinity", pairsBroker.affinity(peer))
                                .put("auto_connect", pairsBroker.autoConnect(peer)),
                        )
                    }
                }
                "forgetPeer" -> {
                    val peer = body.optString("peer_origin", "").trim().trimEnd('/')
                    if (peer.isEmpty()) {
                        err(400, "peer_origin required")
                    } else {
                        pairsBroker.forget(peer)
                        persistBonds()
                        peers.remove(peer)
                        ok(JSONObject().put("ok", true).put("peer_origin", peer))
                    }
                }
                "rejectPair" -> {
                    val offerId = body.optString("offer_id", "").trim()
                    if (offerId.isEmpty()) {
                        err(400, "offer_id required")
                    } else {
                        pairsBroker.rejectIncoming(offerId)
                        ok(JSONObject().put("ok", true))
                    }
                }
                "requestMineClaim" -> {
                    val peer = body.optString("peer_origin", "").trim().trimEnd('/')
                    val targetDeviceId = body.optString("target_device_id", "").trim()
                    val targetName = body.optString("target_name", "").trim()
                    val fromDeviceId = body.optString("from_device_id", "").trim()
                        .ifEmpty { localAnonymousId }
                    val claimPermit = body.optString("claim_permit", "").trim()
                    if (peer.isEmpty() || targetDeviceId.isEmpty()) {
                        err(400, "peer_origin and target_device_id required")
                    } else if (!pairsBroker.isPaired(peer)) {
                        err(400, "peer not paired")
                    } else {
                        val claimId =
                            requestMineClaimBlocking(
                                peer,
                                targetDeviceId,
                                targetName.ifEmpty { "设备" },
                                fromDeviceId,
                                claimPermit,
                            )
                        ok(JSONObject().put("ok", true).put("claim_id", claimId))
                    }
                }
                "acceptMineClaim" -> {
                    val claimId = body.optString("claim_id", "").trim()
                    if (claimId.isEmpty()) {
                        err(400, "claim_id required")
                    } else {
                        acceptMineClaimBlocking(claimId)
                        ok(JSONObject().put("ok", true).put("claim_id", claimId))
                    }
                }
                "rejectMineClaim" -> {
                    val claimId = body.optString("claim_id", "").trim()
                    if (claimId.isEmpty()) {
                        err(400, "claim_id required")
                    } else {
                        rejectMineClaimBlocking(claimId)
                        ok(JSONObject().put("ok", true).put("claim_id", claimId))
                    }
                }
                "takeMineClaimResolved" -> {
                    val claimId = body.optString("claim_id", "").trim()
                    val resolved =
                        if (claimId.isEmpty()) {
                            mineClaimBroker.listResolvedOutgoing().firstOrNull()
                        } else {
                            mineClaimBroker.takeResolvedOutgoing(claimId)
                        }
                    if (resolved == null) {
                        ok(JSONObject().put("ok", true).put("resolved", JSONObject.NULL))
                    } else {
                        if (claimId.isEmpty()) {
                            mineClaimBroker.takeResolvedOutgoing(resolved.claimId)
                        }
                        ok(
                            JSONObject()
                                .put("ok", true)
                                .put(
                                    "resolved",
                                    JSONObject()
                                        .put("claim_id", resolved.claimId)
                                        .put("accepted", resolved.accepted)
                                        .put("peer_origin", resolved.peerOrigin)
                                        .put("target_device_id", resolved.targetDeviceId)
                                        .put("target_name", resolved.targetName)
                                        .put("peer_device_id", resolved.peerDeviceId)
                                        .put("peer_name", resolved.peerName)
                                        .put("peer_anonymous_id", resolved.peerAnonymousId),
                                ),
                        )
                    }
                }
                "listOffers" -> {
                    val arr = JSONArray()
                    for (o in pairsBroker.listIncoming()) {
                        arr.put(
                            JSONObject()
                                .put("offer_id", o.id)
                                .put("from_origin", o.fromOrigin)
                                .put("display_name", o.displayName)
                                .put("pair_code", o.pairCode)
                                .put("created_at", o.createdAt),
                        )
                    }
                    ok(JSONObject().put("offers", arr))
                }
                "alignNow" -> {
                    val peer = body.optString("peer_origin", "").trim().trimEnd('/')
                    val token =
                        body.optString("owner_token", "").ifBlank {
                            resolvePeerToken(peer)
                        }
                    val mineOnly =
                        if (body.has("mine_space_only")) {
                            body.optBoolean("mine_space_only", false)
                        } else {
                            null
                        }
                    val packagesArr = body.optJSONArray("packages")
                    val alignPackages: Set<String>? =
                        if (packagesArr == null) {
                            null
                        } else {
                            val next = LinkedHashSet<String>()
                            for (i in 0 until packagesArr.length()) {
                                val pk = packagesArr.optString(i, "").trim()
                                if (pk.isNotEmpty()) next.add(pk)
                            }
                            next
                        }
                    if (peer.isEmpty() || token.isEmpty()) {
                        err(400, "尚未配对：请先选择设备并确认配对")
                    } else {
                        val live = ensureReachableBondOrigin(peer)
                        val liveToken =
                            if (live == peer) {
                                token
                            } else {
                                resolvePeerToken(live).ifEmpty { token }
                            }
                        if (!probePeerReachable(live, forceFresh = true)) {
                            err(503, LAN_UNREACHABLE_ALIGN)
                        } else {
                            val r =
                                alignBlocking(
                                    live,
                                    liveToken,
                                    mineSpaceOnlyOverride = mineOnly,
                                    packageAllowlist = alignPackages,
                                )
                            ok(
                                JSONObject()
                                    .put("ok", true)
                                    .put("applied", r.applied)
                                    .put("exported", r.exported)
                                    .put("by_package", r.byPackage)
                                    .put("origin", live)
                                    .put("resolved", live != peer),
                            )
                        }
                    }
                }
                "setMinePeer" -> {
                    val peer = body.optString("peer_origin", "").trim().trimEnd('/')
                    val mine = body.optBoolean("mine", true)
                    if (peer.isEmpty()) {
                        err(400, "peer_origin required")
                    } else {
                        setMinePeerOrigin(peer, mine)
                        ok(JSONObject().put("ok", true).put("peer_origin", peer).put("mine", mine))
                    }
                }
                "setMineSpaceApp" -> {
                    val pk = body.optString("package_key", "").trim()
                    val inMine = body.optBoolean("in_mine", true)
                    if (pk.isEmpty()) {
                        err(400, "package_key required")
                    } else {
                        setMineSpacePackage(pk, inMine)
                        if (inMine) {
                            OpenAppStoreBridge.grantLinkedStorage(
                                context.applicationContext.filesDir,
                                pk,
                            )
                        }
                        ok(
                            JSONObject()
                                .put("ok", true)
                                .put("package_key", pk)
                                .put("in_mine", inMine),
                        )
                    }
                }
                "setMineSpacePackages" -> {
                    val arr = body.optJSONArray("packages")
                    val next = LinkedHashSet<String>()
                    if (arr != null) {
                        for (i in 0 until arr.length()) {
                            val pk = arr.optString(i, "").trim()
                            if (pk.isNotEmpty()) next.add(pk)
                        }
                    }
                    replaceMineSpacePackages(next)
                    val filesDir = context.applicationContext.filesDir
                    for (pk in next) {
                        OpenAppStoreBridge.grantLinkedStorage(filesDir, pk)
                    }
                    ok(
                        JSONObject()
                            .put("ok", true)
                            .put("packages", JSONArray(next.toList())),
                    )
                }
                "peerCatalog" -> {
                    val peer = body.optString("peer_origin", "").trim().trimEnd('/')
                    val token = resolvePeerToken(peer)
                    if (peer.isEmpty() || token.isEmpty() || !pairsBroker.isPaired(peer)) {
                        err(401, "尚未配对：无法查看对端应用")
                    } else {
                        val data = OpenAppReplicaClient.fetchCatalog(peer, token)
                        ok(JSONObject().put("data", data))
                    }
                }
                "pullPackage" -> {
                    val peer = body.optString("peer_origin", "").trim().trimEnd('/')
                    val pk = body.optString("package_key", "").trim()
                    val includeStorage = body.optBoolean("include_storage", false)
                    val token = resolvePeerToken(peer)
                    if (peer.isEmpty() || pk.isEmpty() || token.isEmpty() || !pairsBroker.isPaired(peer)) {
                        err(401, "尚未配对：无法拉取应用包")
                    } else {
                        val pack =
                            OpenAppReplicaClient.fetchPackage(
                                peer,
                                token,
                                pk,
                                includeStorage = includeStorage,
                            )
                        // App-only: strip any storage array even if peer misbehaves.
                        val cleaned =
                            try {
                                val o = JSONObject(pack)
                                if (!includeStorage) o.remove("storage")
                                else {
                                    val arr = o.optJSONArray("storage") ?: JSONArray()
                                    val linked = JSONArray()
                                    for (i in 0 until arr.length()) {
                                        val row = arr.optJSONObject(i) ?: continue
                                        if (
                                            OpenAppStorageRecords.parseSync(row.optString("sync")) ==
                                                OpenAppStorageRecords.SYNC_LINKED
                                        ) {
                                            linked.put(row)
                                        }
                                    }
                                    o.put("storage", linked)
                                }
                                o.toString()
                            } catch (_: Exception) {
                                pack
                            }
                        ok(JSONObject().put("ok", true).put("pack_json", cleaned))
                    }
                }
                "pushPackage" -> {
                    val peer = body.optString("peer_origin", "").trim().trimEnd('/')
                    val packJson = body.optString("pack_json", "").trim()
                    val token = resolvePeerToken(peer)
                    if (peer.isEmpty() || packJson.isEmpty() || token.isEmpty() || !pairsBroker.isPaired(peer)) {
                        err(401, "尚未配对：无法推送应用包")
                    } else {
                        OpenAppReplicaClient.pushPackage(peer, token, packJson)
                        ok(JSONObject().put("ok", true))
                    }
                }
                "invokeAction" -> {
                    val peer = body.optString("peer_origin", "").trim().trimEnd('/')
                    val pk = body.optString("package_key", "").trim()
                    val action = body.optString("action", "").trim()
                    val token = resolvePeerToken(peer)
                    if (
                        peer.isEmpty() ||
                            pk.isEmpty() ||
                            action.isEmpty() ||
                            token.isEmpty() ||
                            !pairsBroker.isPaired(peer) ||
                            !isMinePeerOrigin(peer)
                    ) {
                        err(403, "只有「我的设备」可调用对端动作")
                    } else {
                        OpenAppReplicaClient.invokeAction(
                            peer,
                            token,
                            origin,
                            pk,
                            action,
                            body.opt("payload"),
                        )
                        ok(JSONObject().put("ok", true))
                    }
                }
                "hostCapabilities" -> {
                    val peer = body.optString("peer_origin", "").trim().trimEnd('/')
                    val token = resolvePeerToken(peer)
                    if (peer.isEmpty() || token.isEmpty() || !pairsBroker.isPaired(peer) || !isMinePeerOrigin(peer)) {
                        err(403, "只有「我的设备」可查询宿主能力")
                    } else {
                        val slots =
                            OpenAppReplicaClient.fetchHostCapabilities(peer, token, origin)
                        ok(JSONObject().put("ok", true).put("slots", slots))
                    }
                }
                "hostRpc" -> {
                    val peer = body.optString("peer_origin", "").trim().trimEnd('/')
                    val slot =
                        MineHostCapabilityMesh.rewriteHostCapabilitySlot(
                            body.optString("slot", "").trim(),
                        )
                    val method = body.optString("method", "").trim()
                    val token = resolvePeerToken(peer)
                    if (
                        peer.isEmpty() ||
                            slot.isEmpty() ||
                            method.isEmpty() ||
                            token.isEmpty() ||
                            !pairsBroker.isPaired(peer) ||
                            !isMinePeerOrigin(peer)
                    ) {
                        err(403, "只有「我的设备」可调用宿主能力")
                    } else {
                        val rpcBody =
                            when (val raw = body.opt("body")) {
                                is JSONObject -> raw
                                else -> JSONObject()
                            }
                        val res =
                            DeliveryCache.spill(
                                context.filesDir,
                                slot,
                                OpenAppReplicaClient.hostRpc(
                                    peer,
                                    token,
                                    origin,
                                    slot,
                                    method,
                                    rpcBody,
                                ),
                            )
                        ok(res)
                    }
                }
                "hostSession" -> {
                    val peer = body.optString("peer_origin", "").trim().trimEnd('/')
                    val token = resolvePeerToken(peer)
                    if (peer.isEmpty() || token.isEmpty() || !pairsBroker.isPaired(peer) || !isMinePeerOrigin(peer)) {
                        err(403, "只有「我的设备」可开传感器会话")
                    } else {
                        val res = OpenAppReplicaClient.hostSession(peer, token, origin, body)
                        ok(res)
                    }
                }
                "setHostShare" -> {
                    val allowCompute =
                        if (body.has("allowCompute")) body.optBoolean("allowCompute") else null
                    val allowSensors =
                        if (body.has("allowSensors")) body.optBoolean("allowSensors") else null
                    val allowSession =
                        if (body.has("allowSession")) body.optBoolean("allowSession") else null
                    val saved =
                        MineHostCapabilityMesh.saveShare(
                            context,
                            allowCompute,
                            allowSensors,
                            allowSession,
                        )
                    ok(saved)
                }
                "getHostShare" -> {
                    val share = MineHostCapabilityMesh.loadShare(context)
                    ok(
                        JSONObject()
                            .put("allowCompute", share.allowCompute)
                            .put("allowSensors", share.allowSensors)
                            .put("allowSession", share.allowSession),
                    )
                }
                "grantLinkedStorage" -> {
                    val pk = body.optString("package_key", "").trim()
                    if (pk.isEmpty()) {
                        err(400, "package_key required")
                    } else {
                        OpenAppStoreBridge.grantLinkedStorage(
                            context.applicationContext.filesDir,
                            pk,
                        )
                        ok(JSONObject().put("ok", true).put("package_key", pk))
                    }
                }
                "setStorage" -> {
                    val pk = body.optString("package_key", "").trim()
                    val key = body.optString("key", "").trim()
                    val value = body.optString("value", "")
                    val sync =
                        OpenAppStorageRecords.parseSync(body.optString("sync", ""))
                    if (pk.isEmpty() || key.isEmpty()) {
                        err(400, "package_key and key required")
                    } else {
                        val filesDir = context.applicationContext.filesDir
                        if (sync == OpenAppStorageRecords.SYNC_LINKED) {
                            OpenAppStoreBridge.grantLinkedStorage(filesDir, pk)
                        }
                        val okWrite =
                            OpenAppStoreBridge.setOpenAppStorageKey(
                                filesDir,
                                pk,
                                key,
                                value,
                                sync,
                            )
                        if (!okWrite) {
                            err(400, "setStorage failed")
                        } else {
                            ok(
                                JSONObject()
                                    .put("ok", true)
                                    .put("package_key", pk)
                                    .put("key", key)
                                    .put("sync", sync),
                            )
                        }
                    }
                }
                else -> err(400, "未知副本方法：$method")
            }
        } catch (e: Throwable) {
            Log.e(TAG, "openAppReplicaRpc failed", e)
            err(500, e.message ?: "副本服务异常")
        }
    }

    /** Boot: listen only — never auto-broadcast identity. */
    fun ensureStarted() {
        if (LanCore.detectLanIpv4() == null) return
        if (running.get()) return
        try {
            start(expose = false)
        } catch (e: Throwable) {
            Log.w(TAG, "ensureStarted failed", e)
        }
    }

    fun shutdown() {
        stop()
    }

    private fun start(expose: Boolean): JSONObject {
        val ip =
            LanCore.detectLanIpv4()
                ?: throw IllegalStateException("现在没有同一 Wi-Fi，副本发现不可用")
        synchronized(lock) {
            if (running.get()) {
                if (expose) setExposed(true)
                return status()
            }
            emulatorMode = DeviceEnvironment.isEmulator()
            // Emulator: adb forward lands on guest 127.0.0.1 — must not bind only 10.0.2.15.
            val bindHost = if (emulatorMode) "0.0.0.0" else ip
            val sock = ServerSocket(0, 50, InetAddress.getByName(bindHost))
            server = sock
            lanIp = ip
            port = sock.localPort
            bindOrigin = "http://$ip:$port"
            origin = advertiseOrigin(ip, port, emulatorMode)
            val filesDir = context.applicationContext.filesDir
            http =
                OpenAppReplicaHttp(
                    ownerToken = ownerToken,
                    localOrigin = { origin },
                    displayName = localDisplayName,
                    pairsBroker = pairsBroker,
                    mineClaimBroker = mineClaimBroker,
                    listRecords = {
                        OpenAppStoreBridge.listAllOpenAppStorageRecords(filesDir)
                    },
                    importRecords = { rows ->
                        OpenAppStoreBridge.applyOpenAppStorageRecords(filesDir, rows)
                    },
                    localAnonymousId = { localAnonymousId },
                    localShortCode = { OpenAppOapBeacon.shortCode(localAnonymousId) },
                    localDeviceId = { localAnonymousId },
                    localDeviceName = { localDisplayName },
                    onAcceptPeerIdentity = { peerOrigin, anon, code ->
                        onPeerBeacon(peerOrigin, anon, code, viaMulticast = false)
                    },
                    onAnnouncePeer = { peerOrigin, anon, code ->
                        onPeerBeacon(peerOrigin, anon, code, viaMulticast = false)
                    },
                    isMinePeerOrigin = { isMinePeerOrigin(it) },
                    isMineSpacePackage = { mayExportMinePackage(it) },
                    onAcceptMinePackage = { pk -> setMineSpacePackage(pk, true) },
                ).withCatalog(
                    list = {
                        OpenAppStoreBridge.listCatalogApps(filesDir).map { row ->
                            OpenAppReplicaHttp.CatalogApp(
                                row.packageKey,
                                row.name,
                                row.icon,
                                row.actions,
                                row.ports,
                            )
                        }
                    },
                    export = { pk, includeStorage ->
                        OpenAppStoreBridge.exportOpenAppPackageJson(
                            filesDir,
                            pk,
                            includeLinkedStorage = includeStorage,
                        )
                    },
                ).withImportPackage { packJson ->
                    OpenAppStoreBridge.importOpenAppPackageJson(filesDir, packJson) != null
                }.withActionHandler { pk, action, payload ->
                    if (!OpenAppStoreBridge.hasDeclaredActionOrPort(filesDir, pk, action)) {
                        false
                    } else {
                        enqueuePeerAction(pk, action, payload)
                        true
                    }
                }.withHostCapabilityHandlers(
                    list = {
                        MineHostCapabilityMesh.listAdverts(context) { slot ->
                            onHostSlotReady?.invoke(slot) == true
                        }
                    },
                    rpc = { slot, method, body, peerOrigin ->
                        dispatchHostRpc(slot, method, body, peerOrigin)
                    },
                    session = { op, peerOrigin, body ->
                        dispatchHostSession(op, peerOrigin, body)
                    },
                )
            running.set(true)
            acceptLoop(sock)
            startMulticastReceive()
            applyDiscoverTransport()
            if (expose) setExposed(true)
            Log.i(
                TAG,
                "open-app replica listen-only origin=$origin bind=$bindOrigin emu=$emulatorMode exposed=${exposed.get()}",
            )
            return status()
        }
    }

    private fun startBleIfPossible() {
        try {
            bleLink.start(
                OapBleWire.Identity(
                    anonymousId = localAnonymousId,
                    shortCode = OpenAppOapBeacon.shortCode(localAnonymousId),
                    lanOrigins = if (origin.isBlank()) emptyList() else listOf(origin),
                ),
            )
        } catch (e: Throwable) {
            Log.w(TAG, "ble start skipped", e)
        }
    }

    private fun loadDiscoverChannels() {
        if (prefs.contains(KEY_DISCOVER_BLE) || prefs.contains(KEY_DISCOVER_LAN)) {
            discoverBle = prefs.getBoolean(KEY_DISCOVER_BLE, true)
            discoverLan = prefs.getBoolean(KEY_DISCOVER_LAN, true)
        } else {
            val raw = prefs.getString(KEY_DISCOVER_TRANSPORT, TRANSPORT_BLE)?.trim().orEmpty()
            if (raw == TRANSPORT_LAN) {
                discoverBle = false
                discoverLan = true
            } else {
                // Default: both on so nearby list fills from either path.
                discoverBle = true
                discoverLan = true
            }
        }
        discoverTransport =
            when {
                discoverBle && !discoverLan -> TRANSPORT_BLE
                !discoverBle && discoverLan -> TRANSPORT_LAN
                else -> TRANSPORT_BLE
            }
    }

    private fun setDiscoverTransport(transport: String) {
        val next = if (transport == TRANSPORT_LAN) TRANSPORT_LAN else TRANSPORT_BLE
        if (next == TRANSPORT_LAN) {
            setDiscoverChannels(ble = false, lan = true)
        } else {
            setDiscoverChannels(ble = true, lan = false)
        }
    }

    private fun setDiscoverChannels(ble: Boolean, lan: Boolean) {
        discoverBle = ble
        discoverLan = lan
        discoverTransport =
            when {
                ble && !lan -> TRANSPORT_BLE
                !ble && lan -> TRANSPORT_LAN
                else -> TRANSPORT_BLE
            }
        prefs.edit()
            .putBoolean(KEY_DISCOVER_BLE, discoverBle)
            .putBoolean(KEY_DISCOVER_LAN, discoverLan)
            .putString(KEY_DISCOVER_TRANSPORT, discoverTransport)
            .apply()
        if (running.get()) applyDiscoverTransport()
    }

    /** Apply independent BLE / LAN discovery while replica is running. */
    private fun applyDiscoverTransport() {
        if (!running.get()) return
        if (discoverBle) {
            startBleIfPossible()
        } else {
            try {
                bleLink.stop()
            } catch (e: Throwable) {
                Log.w(TAG, "ble stop", e)
            }
        }
        if (discoverLan && exposed.get()) {
            startBeaconSend(origin)
        } else {
            stopBeaconSend()
        }
    }

    private fun pushLanOriginsOverBle() {
        bleLink.updateIdentity(
            OapBleWire.Identity(
                anonymousId = localAnonymousId,
                shortCode = OpenAppOapBeacon.shortCode(localAnonymousId),
                lanOrigins = if (origin.isBlank()) emptyList() else listOf(origin),
            ),
        )
        bleLink.pushOrigins(
            OapBleWire.Identity(
                anonymousId = localAnonymousId,
                shortCode = OpenAppOapBeacon.shortCode(localAnonymousId),
                lanOrigins = if (origin.isBlank()) emptyList() else listOf(origin),
            ),
        )
    }

    private fun setExposed(on: Boolean) {
        if (on) {
            // Wi‑Fi IP may have changed since start — rebind before advertising.
            refreshLanBindIfStale()
        }
        val knownPeers: List<String>
        val preferLan: Boolean
        synchronized(lock) {
            if (!running.get()) return
            preferLan = discoverTransport == TRANSPORT_LAN
            if (on) {
                if (exposed.getAndSet(true)) return
                heardOwnBeacon = false
                exposedAtMs = System.currentTimeMillis()
                if (preferLan) startBeaconSend(origin)
                else stopBeaconSend()
                knownPeers = peers.keys.toList()
            } else {
                if (!exposed.getAndSet(false)) return
                exposedAtMs = 0L
                heardOwnBeacon = false
                stopBeaconSend()
                return
            }
        }
        if (!preferLan) startBleIfPossible()
        // Heard peers while listen-only — push identity now that we allow discovery.
        for (peer in knownPeers) {
            maybeUnicastIdentityReply(peer, force = true)
        }
    }

    /**
     * When the bound LAN IP left the device (Wi‑Fi roam / VPN), rebind HTTP + origin.
     * Keeps pair bonds on disk; restores prior [exposed]. Returns true if rebound.
     */
    @Suppress("ReturnCount")
    private fun refreshLanBindIfStale(): Boolean {
        if (emulatorMode) return false
        val bound: String
        val wasExposed: Boolean
        synchronized(lock) {
            if (!running.get()) return false
            bound = lanIp?.trim().orEmpty()
            if (bound.isEmpty() || bound == "127.0.0.1") return false
            wasExposed = exposed.get()
            if (LanCore.isCurrentLocalHost(bound)) return false
        }
        val next = LanCore.detectLanIpv4() ?: return false
        if (next == bound) return false
        Log.i(TAG, "lan bind stale bound=$bound next=$next — rebinding")
        stop()
        return try {
            start(expose = wasExposed)
            pushLanOriginsOverBle()
            true
        } catch (e: Throwable) {
            Log.w(TAG, "refreshLanBindIfStale failed", e)
            try {
                start(expose = false)
                pushLanOriginsOverBle()
            } catch (_: Throwable) {
            }
            running.get()
        }
    }

    private fun stop() {
        bleLink.stop()
        stopShareHotspot()
        synchronized(lock) {
            running.set(false)
            exposed.set(false)
            stopBeaconSend()
            try {
                multicast?.leaveGroup(InetAddress.getByName(OpenAppOapBeacon.OAP_DISCOVER_GROUP))
            } catch (_: Throwable) {
            }
            try {
                multicast?.close()
            } catch (_: Throwable) {
            }
            multicast = null
            try {
                multicastLock?.release()
            } catch (_: Throwable) {
            }
            multicastLock = null
            multicastLockHeld = false
            multicastBindIface = ""
            multicastJoinOk = false
            try {
                server?.close()
            } catch (_: Throwable) {
            }
            server = null
            http = null
            origin = ""
            bindOrigin = ""
            port = 0
            lanIp = null
            emulatorMode = false
        }
    }

    private fun stopBeaconSend() {
        beaconTask?.cancel(true)
        beaconTask = null
    }

    private fun status(): JSONObject {
        prunePeers()
        val peerArr = JSONArray()
        for (p in peers.values) {
            peerArr.put(
                JSONObject()
                    .put("origin", p.origin)
                    .put("seen_at", p.seenAt)
                    .put("last_align_at", p.lastAlignAt ?: JSONObject.NULL)
                    .put("paired", p.paired || pairsBroker.isPaired(p.origin))
                    .put(
                        "auto_connect",
                        pairsBroker.bondFor(p.origin)?.autoConnect
                            ?: p.autoConnect,
                    )
                    .put(
                        "affinity",
                        pairsBroker.affinity(p.origin).ifEmpty {
                            p.affinity
                        },
                    )
                    .put("anonymous_id", p.anonymousId)
                    .put("short_code", peerShortCode(p))
                    .put(
                        "display_name",
                        if (p.paired || pairsBroker.isPaired(p.origin)) p.displayName else "",
                    )
                    .put("label", peerLabel(p))
                    .put("seen_via_ble", p.seenViaBle)
                    .put("seen_via_multicast", p.seenViaMulticast)
                    .put("seen_via_scan", p.seenViaScan),
            )
        }
        val offerArr = JSONArray()
        for (o in pairsBroker.listIncoming()) {
            offerArr.put(
                JSONObject()
                    .put("offer_id", o.id)
                    .put("from_origin", o.fromOrigin)
                    .put("display_name", o.displayName)
                    .put("pair_code", o.pairCode)
                    .put("anonymous_id", o.anonymousId)
                    .put("short_code", o.shortCode)
                    .put("created_at", o.createdAt),
            )
        }
        val mineClaimArr = JSONArray()
        for (c in mineClaimBroker.listIncoming()) {
            mineClaimArr.put(
                JSONObject()
                    .put("claim_id", c.id)
                    .put("from_origin", c.fromOrigin)
                    .put("from_display_name", c.fromDisplayName)
                    .put("from_device_id", c.fromDeviceId)
                    .put("from_anonymous_id", c.fromAnonymousId)
                    .put("name_for_target", c.nameForTarget)
                    .put("created_at", c.createdAt),
            )
        }
        val mineResolvedArr = JSONArray()
        for (r in mineClaimBroker.listResolvedOutgoing()) {
            mineResolvedArr.put(
                JSONObject()
                    .put("claim_id", r.claimId)
                    .put("accepted", r.accepted)
                    .put("peer_origin", r.peerOrigin)
                    .put("target_device_id", r.targetDeviceId)
                    .put("target_name", r.targetName)
                    .put("peer_device_id", r.peerDeviceId)
                    .put("peer_name", r.peerName)
                    .put("peer_anonymous_id", r.peerAnonymousId),
            )
        }
        val recvOk = multicastReceiveOk()
        return JSONObject()
            .put("running", running.get())
            .put("exposed", exposed.get())
            .put("origin", origin)
            .put("bind_origin", bindOrigin.ifBlank { JSONObject.NULL })
            .put("lan_ip", lanIp ?: JSONObject.NULL)
            .put("port", port)
            .put("emulator", emulatorMode)
            .put("needs_adb_forward", emulatorMode && running.get())
            .put("owner_token", ownerToken)
            .put("anonymous_id", localAnonymousId)
            .put("short_code", OpenAppOapBeacon.shortCode(localAnonymousId))
            // Trusted name only for local UI after user context — never for unpaired peers.
            .put("display_name", localDisplayName)
            .put(
                "auto_align",
                peerOwnerToken.isNotEmpty() || pairsBroker.allBonds().isNotEmpty(),
            )
            .put(
                "multicast_receive_ok",
                if (recvOk == null) JSONObject.NULL else recvOk,
            )
            // Developer probe / logcat companion — Linked UI does not surface these.
            .put("multicast_lock_held", multicastLockHeld)
            .put(
                "multicast_bind_iface",
                multicastBindIface.ifBlank { JSONObject.NULL },
            )
            .put("multicast_join_ok", multicastJoinOk)
            .put("peers", peerArr)
            .put("incoming_offers", offerArr)
            .put("incoming_mine_claims", mineClaimArr)
            .put("resolved_mine_claims", mineResolvedArr)
            .put("ble_available", bleLink.available)
            .put("ble_adapter_enabled", bleLink.adapterEnabled)
            .put("ble_advertising", bleLink.advertising)
            .put("discover_transport", discoverTransport)
            .put("discover_ble", discoverBle)
            .put("discover_lan", discoverLan)
            .put(
                "discover_mode",
                discoverMode(
                    bleAvailable = bleLink.available,
                    bleAdvertising = bleLink.advertising,
                    running = running.get(),
                    transport = discoverTransport,
                    discoverBle = discoverBle,
                    discoverLan = discoverLan,
                ),
            )
            .put(
                "share_lan_active",
                shareHotspot != null || shareSsid.isNotBlank(),
            )
            .put("share_lan_ssid", shareSsid.ifBlank { JSONObject.NULL })
            .put(
                "share_lan_password",
                if (sharePassword.isBlank()) JSONObject.NULL else sharePassword,
            )
    }

    private fun scheduleProbeRefresh(peerOrigin: String) {
        val peer = peerOrigin.trim().trimEnd('/')
        if (peer.isEmpty()) return
        if (!probeRefreshInFlight.add(peer)) return
        executor.execute {
            try {
                val live = ensureReachableBondOrigin(peer)
                val reachable = probePeerReachable(live, forceFresh = true)
                // Polls key on the requested origin; keep that slot in sync after relocate.
                if (live != peer) probeCache.put(peer, reachable)
            } catch (e: Throwable) {
                Log.w(TAG, "background peer probe failed $peer", e)
                probeCache.put(peer, false)
            } finally {
                probeRefreshInFlight.remove(peer)
            }
        }
    }

    private fun probePeerReachable(
        peerOrigin: String,
        forceFresh: Boolean = false,
    ): Boolean {
        val base = peerOrigin.trim().trimEnd('/')
        if (base.isEmpty()) return false
        if (!forceFresh) {
            probeCache.getFresh(base)?.let { return it }
        }
        val reachable =
            try {
                val conn = LanHttp.open("$base/v1")
                conn.connectTimeout = PEER_PROBE_CONNECT_MS
                conn.readTimeout = PEER_PROBE_READ_MS
                conn.requestMethod = "GET"
                conn.setRequestProperty("Accept", "application/vnd.open-app+json")
                val code = conn.responseCode
                conn.disconnect()
                code in 200..299
            } catch (_: Throwable) {
                false
            }
        probeCache.put(base, reachable)
        return reachable
    }

    /**
     * Allowlist for native peer JSON GET: discovery, menus, and space-open leaf resolve.
     * `/v1/space-open/{actionId}` — single path segment, no nested slashes.
     */
    private fun isAllowedPeerGetJsonPath(path: String): Boolean {
        if (path == "/v1" || path == "/v1/space-menus") return true
        val prefix = "/v1/space-open/"
        if (!path.startsWith(prefix)) return false
        val rest = path.substring(prefix.length)
        return rest.isNotEmpty() && !rest.contains('/') && !rest.contains('?')
    }

    /**
     * Cleartext open-app GET. `/v1` stays anonymous. Menus and space-open send the
     * bond token when this device has paired with that peer.
     */
    private fun peerGetJson(peerOrigin: String, path: String): JSONObject {
        val base = peerOrigin.trim().trimEnd('/')
        val url = URL("$base$path")
        val scheme = url.protocol?.lowercase() ?: ""
        if (scheme != "http" && scheme != "https") {
            throw IllegalArgumentException("peer_origin must be http(s)")
        }
        val conn = LanHttp.open(url)
        try {
            conn.connectTimeout = 5000
            conn.readTimeout = 8000
            conn.requestMethod = "GET"
            conn.setRequestProperty("Accept", "application/json, application/vnd.open-app+json")
            if (path != "/v1") {
                val token = resolvePeerToken(peerOrigin).trim()
                if (token.isNotEmpty()) {
                    conn.setRequestProperty("Authorization", "Bearer $token")
                }
            }
            val code = conn.responseCode
            val stream =
                if (code in 200..299) conn.inputStream else (conn.errorStream ?: conn.inputStream)
            val text = stream?.bufferedReader()?.use { it.readText() } ?: ""
            if (code !in 200..299) {
                throw IllegalStateException("peer GET $path HTTP $code")
            }
            val json =
                if (text.isBlank()) JSONObject()
                else JSONObject(text)
            return JSONObject()
                .put("ok", true)
                .put("http_status", code)
                .put("json", json)
        } finally {
            conn.disconnect()
        }
    }

    private fun startShareHotspot(): JSONObject {
        if (Build.VERSION.SDK_INT < 26) {
            throw IllegalStateException("请在系统设置中打开个人热点")
        }
        val wifi =
            context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
                ?: throw IllegalStateException("无法打开共享网络")
        val latch = java.util.concurrent.CountDownLatch(1)
        var err: String? = null
        stopShareHotspot()
        wifi.startLocalOnlyHotspot(
            object : WifiManager.LocalOnlyHotspotCallback() {
                override fun onStarted(reservation: WifiManager.LocalOnlyHotspotReservation) {
                    shareHotspot = reservation
                    if (Build.VERSION.SDK_INT >= 30) {
                        val soft = reservation.softApConfiguration
                        shareSsid = soft?.ssid?.trim('"')?.orEmpty() ?: ""
                        sharePassword = soft?.passphrase?.orEmpty() ?: ""
                    } else {
                        @Suppress("DEPRECATION")
                        val conf = reservation.wifiConfiguration
                        shareSsid = conf?.SSID?.trim('"')?.orEmpty() ?: ""
                        @Suppress("DEPRECATION")
                        sharePassword = conf?.preSharedKey?.trim('"')?.orEmpty() ?: ""
                    }
                    latch.countDown()
                }

                override fun onFailed(reason: Int) {
                    err = "共享网络开启失败 ($reason)"
                    latch.countDown()
                }
            },
            Handler(Looper.getMainLooper()),
        )
        if (!latch.await(12, TimeUnit.SECONDS)) {
            throw IllegalStateException("共享网络开启超时，请在系统设置中打开个人热点")
        }
        if (err != null) throw IllegalStateException(err)
        if (shareSsid.isBlank()) {
            throw IllegalStateException("请在系统设置中打开个人热点")
        }
        refreshLanBindIfStale()
        pushLanOriginsOverBle()
        bleLink.pushShareLan(
            OapBleWire.ShareLan(
                ssid = shareSsid,
                password = sharePassword,
                active = true,
            ),
        )
        return JSONObject()
            .put("ok", true)
            .put("ssid", shareSsid)
            .put("password", sharePassword)
    }

    private fun stopShareHotspot() {
        try {
            shareHotspot?.close()
        } catch (_: Throwable) {
        }
        shareHotspot = null
        shareSsid = ""
        sharePassword = ""
        try {
            bleLink.pushShareLan(OapBleWire.ShareLan(ssid = "", password = "", active = false))
        } catch (_: Throwable) {
        }
    }

    /** null = still probing / not exposed; true/false after probe window. */
    private fun multicastReceiveOk(): Boolean? {
        if (!exposed.get()) return null
        if (heardOwnBeacon || peers.isNotEmpty()) return true
        val started = exposedAtMs
        if (started <= 0L) return null
        if (System.currentTimeMillis() - started < MULTICAST_RECV_PROBE_MS) return null
        return false
    }

    /** Drop stale unpaired rows and collapse same-device origins (port churn). */
    private fun prunePeers() {
        val now = System.currentTimeMillis()
        val staleBefore = now - PEER_STALE_MS
        val snapshot = ArrayList(peers.values)
        for (p in snapshot) {
            val paired = p.paired || pairsBroker.isPaired(p.origin)
            if (!paired && p.seenAt < staleBefore) {
                peers.remove(p.origin, p)
            }
        }
        val groups = LinkedHashMap<String, ArrayList<PeerRow>>()
        for (p in peers.values) {
            val key = peerIdentityKey(p.anonymousId, peerShortCode(p))
            if (key.isEmpty()) continue
            groups.getOrPut(key) { ArrayList() }.add(p)
        }
        var bondsChanged = false
        for (group in groups.values) {
            if (group.size <= 1) continue
            val keeperOrigin =
                pickPeerKeeper(
                    group.map {
                        Triple(
                            it.origin,
                            it.seenAt,
                            it.paired || pairsBroker.isPaired(it.origin),
                        )
                    },
                ) ?: continue
            for (p in group) {
                if (p.origin == keeperOrigin) continue
                if (pairsBroker.bondFor(p.origin) != null) {
                    val hadKeeper = pairsBroker.bondFor(keeperOrigin) != null
                    if (pairsBroker.moveBond(p.origin, if (hadKeeper) null else keeperOrigin)) {
                        bondsChanged = true
                    }
                    if (!hadKeeper) {
                        val bond = pairsBroker.bondFor(keeperOrigin)
                        val kept = peers[keeperOrigin]
                        if (bond != null && kept != null) {
                            peers[keeperOrigin] =
                                kept.copy(
                                    anonymousId =
                                        kept.anonymousId.ifEmpty { p.anonymousId },
                                    shortCode =
                                        if (OpenAppOapBeacon.isWireShortCode(kept.shortCode)) {
                                            kept.shortCode
                                        } else {
                                            p.shortCode
                                        },
                                    displayName = kept.displayName.ifEmpty { p.displayName },
                                    seenAt = maxOf(kept.seenAt, p.seenAt),
                                    lastAlignAt = kept.lastAlignAt ?: p.lastAlignAt,
                                    paired = true,
                                    autoConnect = bond.autoConnect,
                                    seenViaMulticast =
                                        kept.seenViaMulticast || p.seenViaMulticast,
                                    seenViaBle = kept.seenViaBle || p.seenViaBle,
                                    seenViaScan = kept.seenViaScan || p.seenViaScan,
                                )
                        }
                    }
                }
                peers.remove(p.origin)
            }
        }
        if (bondsChanged) persistBonds()
    }

    private fun peerShortCode(p: PeerRow): String {
        if (OpenAppOapBeacon.isWireShortCode(p.shortCode)) return p.shortCode.trim()
        return OpenAppOapBeacon.shortCode(p.anonymousId)
    }

    private fun peerLabel(p: PeerRow): String {
        val code = peerShortCode(p)
        val paired = p.paired || pairsBroker.isPaired(p.origin)
        // Always lead with the 4-char code — device model / hostname is not unique.
        if (paired) return code
        return "附近 $code"
    }

    private fun isLocalOrigin(peerOrigin: String): Boolean {
        val o = peerOrigin.trim().trimEnd('/')
        if (o.isEmpty()) return true
        if (o == origin || o == bindOrigin) return true
        return false
    }

    private fun acceptLoop(sock: ServerSocket) {
        executor.execute {
            while (running.get()) {
                try {
                    val client = sock.accept()
                    executor.execute { serveClient(client) }
                } catch (_: Throwable) {
                    if (!running.get()) break
                }
            }
        }
    }

    private fun serveClient(socket: Socket) {
        try {
            socket.soTimeout = 15000
            val input = BufferedInputStream(socket.getInputStream())
            val req = readHttpRequest(input) ?: return
            val handler = http ?: return
            val res =
                handler.handle(req.method, req.path, req.authorization, req.body)
            val out = BufferedOutputStream(socket.getOutputStream())
            val bytes = res.body.toByteArray(StandardCharsets.UTF_8)
            val statusText =
                when (res.status) {
                    201 -> "Created"
                    204 -> "No Content"
                    400 -> "Bad Request"
                    401 -> "Unauthorized"
                    404 -> "Not Found"
                    502 -> "Bad Gateway"
                    else -> if (res.status in 200..299) "OK" else "Error"
                }
            val head =
                "HTTP/1.1 ${res.status} $statusText\r\n" +
                    "Content-Type: ${res.contentType}\r\n" +
                    "Content-Length: ${bytes.size}\r\n" +
                    "Access-Control-Allow-Origin: *\r\n" +
                    "Access-Control-Allow-Headers: Authorization, Content-Type, Accept\r\n" +
                    "Connection: close\r\n\r\n"
            out.write(head.toByteArray(StandardCharsets.US_ASCII))
            if (res.status != 204 && bytes.isNotEmpty()) out.write(bytes)
            out.flush()
        } catch (e: Throwable) {
            Log.w(TAG, "serveClient failed", e)
        } finally {
            try {
                socket.close()
            } catch (_: Throwable) {
            }
        }
    }

    private data class HttpReq(
        val method: String,
        val path: String,
        val authorization: String?,
        val body: String?,
    )

    private fun readHttpRequest(input: BufferedInputStream): HttpReq? {
        val headerBytes = ByteArray(8192)
        var n = 0
        var headerEnd = -1
        while (n < headerBytes.size) {
            val b = input.read()
            if (b < 0) break
            headerBytes[n++] = b.toByte()
            if (n >= 4 &&
                headerBytes[n - 4] == '\r'.code.toByte() &&
                headerBytes[n - 3] == '\n'.code.toByte() &&
                headerBytes[n - 2] == '\r'.code.toByte() &&
                headerBytes[n - 1] == '\n'.code.toByte()
            ) {
                headerEnd = n
                break
            }
        }
        if (headerEnd < 0) return null
        val headerText = String(headerBytes, 0, headerEnd, StandardCharsets.US_ASCII)
        val lines = headerText.split("\r\n")
        if (lines.isEmpty()) return null
        val parts = lines[0].split(' ')
        if (parts.size < 2) return null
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
            when (name) {
                "content-length" -> contentLength = value.toIntOrNull() ?: 0
                "authorization" -> authorization = value
            }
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
        return HttpReq(method, path, authorization, body)
    }

    /** Join multicast and receive only — no outbound identity until [startBeaconSend]. */
    private fun startMulticastReceive() {
        val wifi = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
        val lock = wifi?.createMulticastLock("open-app-replica")
        var lockOk = false
        if (lock != null) {
            try {
                lock.setReferenceCounted(false)
                lock.acquire()
                lockOk = lock.isHeld
            } catch (e: Throwable) {
                OpenAppReplicaDiscoverDiag.logLine(
                    "lock_failed",
                    mapOf("error" to (e.message ?: e.javaClass.simpleName)),
                )
            }
        } else {
            OpenAppReplicaDiscoverDiag.logLine("lock_failed", mapOf("error" to "wifi_null"))
        }
        multicastLock = lock
        multicastLockHeld = lockOk
        OpenAppReplicaDiscoverDiag.logLine(
            "lock_acquired",
            mapOf("held" to lockOk, "emulator" to emulatorMode),
        )
        val group = InetAddress.getByName(OpenAppOapBeacon.OAP_DISCOVER_GROUP)
        val sock = MulticastSocket(null)
        sock.reuseAddress = true
        sock.bind(InetSocketAddress(OpenAppOapBeacon.OAP_DISCOVER_PORT))
        // false = do not disable loopback → hear own beacons for receive probe.
        sock.loopbackMode = false
        sock.timeToLive = 1
        val nif = resolveLanNetworkInterface(lanIp)
        multicastBindIface = nif?.name.orEmpty()
        OpenAppReplicaDiscoverDiag.logLine(
            "bind_iface",
            mapOf(
                "iface" to (nif?.name ?: "any"),
                "lan_ip" to (lanIp ?: ""),
            ),
        )
        var joinOk = false
        try {
            if (nif != null) {
                sock.networkInterface = nif
                sock.joinGroup(
                    InetSocketAddress(group, OpenAppOapBeacon.OAP_DISCOVER_PORT),
                    nif,
                )
            } else {
                @Suppress("DEPRECATION")
                sock.joinGroup(group)
            }
            joinOk = true
            OpenAppReplicaDiscoverDiag.logLine(
                "join_ok",
                mapOf("iface" to (nif?.name ?: "any")),
            )
        } catch (e: Throwable) {
            OpenAppReplicaDiscoverDiag.logLine(
                "join_failed",
                mapOf(
                    "iface" to (nif?.name ?: "any"),
                    "error" to (e.message ?: e.javaClass.simpleName),
                ),
            )
            Log.w(TAG, "multicast join failed nif=${nif?.name}", e)
            try {
                @Suppress("DEPRECATION")
                sock.joinGroup(group)
                joinOk = true
                OpenAppReplicaDiscoverDiag.logLine(
                    "join_fallback_ok",
                    mapOf("iface" to "any"),
                )
            } catch (e2: Throwable) {
                OpenAppReplicaDiscoverDiag.logLine(
                    "join_fallback_failed",
                    mapOf("error" to (e2.message ?: e2.javaClass.simpleName)),
                )
                Log.w(TAG, "multicast join fallback failed", e2)
            }
        }
        multicastJoinOk = joinOk
        multicast = sock
        executor.execute {
            val buf = ByteArray(2048)
            while (running.get()) {
                try {
                    val packet = DatagramPacket(buf, buf.size)
                    sock.receive(packet)
                    val text =
                        String(packet.data, packet.offset, packet.length, StandardCharsets.UTF_8)
                    val beacon = OpenAppOapBeacon.parse(text) ?: continue
                    if (isLocalOrigin(beacon.origin)) {
                        heardOwnBeacon = true
                        continue
                    }
                    onPeerBeacon(
                        beacon.origin,
                        beacon.anonymousId,
                        beacon.shortCode,
                        viaMulticast = true,
                    )
                } catch (_: Throwable) {
                    if (!running.get()) break
                }
            }
        }
    }

    private fun startBeaconSend(localOrigin: String) {
        stopBeaconSend()
        val sock = multicast ?: return
        val group = InetAddress.getByName(OpenAppOapBeacon.OAP_DISCOVER_GROUP)
        val packetBytes =
            OpenAppOapBeacon.encode(localOrigin, localAnonymousId)
                .toByteArray(StandardCharsets.UTF_8)
        val gateway =
            try {
                InetAddress.getByName(EMU_HOST_GATEWAY)
            } catch (_: Throwable) {
                null
            }
        beaconTask =
            scheduler.scheduleAtFixedRate(
                {
                    if (!running.get() || !exposed.get()) return@scheduleAtFixedRate
                    try {
                        val packet =
                            DatagramPacket(
                                packetBytes,
                                packetBytes.size,
                                group,
                                OpenAppOapBeacon.OAP_DISCOVER_PORT,
                            )
                        sock.send(packet)
                        if (emulatorMode && gateway != null) {
                            val uni =
                                DatagramPacket(
                                    packetBytes,
                                    packetBytes.size,
                                    gateway,
                                    OpenAppOapBeacon.OAP_DISCOVER_PORT,
                                )
                            sock.send(uni)
                        }
                    } catch (e: Throwable) {
                        Log.w(TAG, "beacon send failed", e)
                    }
                },
                0,
                2,
                TimeUnit.SECONDS,
            )
    }

    private fun onPeerBeacon(
        peerOrigin: String,
        anonymousId: String,
        wireShortCode: String = "",
        viaMulticast: Boolean = false,
        viaBle: Boolean = false,
        viaScan: Boolean = false,
    ) {
        if (isLocalOrigin(peerOrigin)) return
        // Respect discovery switches: ignore ambient hears from a disabled path.
        if (viaMulticast && !discoverLan) return
        if (viaBle && !discoverBle) return
        val now = System.currentTimeMillis()
        val prev = peers[peerOrigin]
        val anon =
            anonymousId.trim().ifEmpty {
                prev?.anonymousId?.takeIf { it.isNotEmpty() }
                    ?: OpenAppOapBeacon.legacyAnonymousId(peerOrigin)
            }
        // Relocate before reading bond flags so the PeerRow matches the moved key.
        if (anon.isNotEmpty()) {
            reconcileBondOriginsByAnonymousId(peerOrigin, anon)
            executor.execute { reconcileLegacyBondOrigins(peerOrigin, anon) }
        }
        val bond = pairsBroker.bondFor(peerOrigin)
        val paired = bond != null || peerOwnerToken.isNotEmpty()
        val auto = bond?.autoConnect == true || (bond == null && peerOwnerToken.isNotEmpty())
        val code =
            when {
                OpenAppOapBeacon.isWireShortCode(wireShortCode) -> wireShortCode.trim()
                OpenAppOapBeacon.isWireShortCode(prev?.shortCode ?: "") -> prev!!.shortCode
                else -> OpenAppOapBeacon.shortCode(anon)
            }
        // Trusted display name only after pair (HTTP exchange) — never from beacon.
        val keptName = if (paired) (prev?.displayName ?: "") else ""
        peers[peerOrigin] =
            PeerRow(
                origin = peerOrigin,
                anonymousId = anon,
                shortCode = code,
                displayName = keptName,
                seenAt = now,
                lastAlignAt = prev?.lastAlignAt,
                paired = paired || (prev?.paired == true),
                autoConnect = auto,
                affinity = pairsBroker.affinity(peerOrigin),
                seenViaMulticast = (prev?.seenViaMulticast == true) || viaMulticast,
                seenViaBle = (prev?.seenViaBle == true) || viaBle,
                seenViaScan = (prev?.seenViaScan == true) || viaScan,
            )
        if (paired && keptName.isEmpty()) {
            executor.execute { refreshPeerDisplayName(peerOrigin) }
        }
        // Notify UI of ambient peer (label is short code until paired). No auto-pair.
        if (!paired && prev == null && promptedPeers.add(peerOrigin)) {
            onPeerDiscovered?.invoke(peerOrigin, peerLabel(peers[peerOrigin]!!))
        }
        maybeUnicastIdentityReply(peerOrigin)
        if (!auto) return
        val token = resolvePeerToken(peerOrigin)
        if (token.isEmpty()) return
        if (prev?.lastAlignAt != null && now - prev.lastAlignAt < ALIGN_COOLDOWN_MS) return
        scheduleAlign(peerOrigin)
    }

    /**
     * Relocate bonds that already store [beaconAnonymousId]. No network — safe on
     * the beacon thread before align. Old origin need not be in [peers].
     */
    private fun reconcileBondOriginsByAnonymousId(
        freshOrigin: String,
        beaconAnonymousId: String,
    ) {
        val fresh = freshOrigin.trim().trimEnd('/')
        val anon = beaconAnonymousId.trim()
        if (fresh.isEmpty() || anon.isEmpty()) return
        var bondsChanged = false
        if (pairsBroker.setBondAnonymousId(fresh, anon)) {
            bondsChanged = true
        }
        for ((origin, bond) in pairsBroker.allBonds()) {
            if (origin == fresh) continue
            if (!shouldRelocateBond(
                    bondOrigin = origin,
                    freshOrigin = fresh,
                    bondAnonymousId = bond.anonymousId,
                    beaconAnonymousId = anon,
                    matchByTokenProbe = false,
                )
            ) {
                continue
            }
            if (pairsBroker.moveBond(origin, fresh)) {
                bondsChanged = true
                migrateMinePeerOrigin(origin, fresh)
                peers.remove(origin)
                pairsBroker.setBondAnonymousId(fresh, anon)
            }
        }
        if (bondsChanged) persistBonds()
    }

    /** Legacy empty-anonymous_id bonds: prove ownership with Bearer at fresh origin. */
    private fun reconcileLegacyBondOrigins(
        freshOrigin: String,
        beaconAnonymousId: String,
    ) {
        val fresh = freshOrigin.trim().trimEnd('/')
        val anon = beaconAnonymousId.trim()
        if (fresh.isEmpty() || anon.isEmpty()) return
        var bondsChanged = false
        for ((origin, bond) in pairsBroker.allBonds()) {
            if (origin == fresh) continue
            if (bond.anonymousId.isNotEmpty()) continue
            if (!sameLanHost(origin, fresh)) continue
            val matchLegacy =
                probeTokenAccepted(fresh, bond.token) &&
                    !probeTokenAccepted(origin, bond.token)
            if (!shouldRelocateBond(
                    bondOrigin = origin,
                    freshOrigin = fresh,
                    bondAnonymousId = "",
                    beaconAnonymousId = anon,
                    matchByTokenProbe = matchLegacy,
                )
            ) {
                continue
            }
            if (pairsBroker.moveBond(origin, fresh)) {
                bondsChanged = true
                migrateMinePeerOrigin(origin, fresh)
                peers.remove(origin)
                pairsBroker.setBondAnonymousId(fresh, anon)
            }
        }
        if (bondsChanged) {
            persistBonds()
            if (pairsBroker.autoConnect(fresh)) {
                scheduleAlign(fresh)
            }
        }
    }

    private fun migrateMinePeerOrigin(
        from: String,
        to: String,
    ) {
        if (!isMinePeerOrigin(from)) return
        setMinePeerOrigin(from, false)
        setMinePeerOrigin(to, true)
    }

    /**
     * User-driven connect/align/probe: if [requested] is dead but the bonded peer
     * is already heard (or token-proves) at another origin, relocate first.
     * Stops the false 「需要同一网络」 path after replica port churn.
     */
    private fun ensureReachableBondOrigin(requested: String): String {
        val req = requested.trim().trimEnd('/')
        if (req.isEmpty()) return req
        if (probePeerReachable(req)) return req
        val live = tryRelocateBondToLivePeer(req) ?: return req
        return if (probePeerReachable(live)) live else req
    }

    /** Relocate a dead bond origin using peers map / token ownership. */
    private fun tryRelocateBondToLivePeer(staleOrigin: String): String? {
        val stale = staleOrigin.trim().trimEnd('/')
        if (stale.isEmpty()) return null
        val bond = pairsBroker.bondFor(stale) ?: return null
        val anon = bond.anonymousId.trim()
        val ranked =
            rankRelocationCandidates(
                staleOrigin = stale,
                bondAnonymousId = anon,
                peers =
                    peers.values.map { Triple(it.origin, it.anonymousId, it.seenAt) },
            )
        for (candidate in ranked) {
            val matchByAnon = anon.isNotEmpty() && peers[candidate]?.anonymousId == anon
            val matchLegacy =
                !matchByAnon &&
                    probeTokenAccepted(candidate, bond.token) &&
                    !probeTokenAccepted(stale, bond.token)
            if (!matchByAnon && !matchLegacy) continue
            if (matchByAnon && !probePeerReachable(candidate)) continue
            if (pairsBroker.moveBond(stale, candidate)) {
                migrateMinePeerOrigin(stale, candidate)
                val liveAnon =
                    anon.ifEmpty { peers[candidate]?.anonymousId.orEmpty() }
                if (liveAnon.isNotEmpty()) {
                    pairsBroker.setBondAnonymousId(candidate, liveAnon)
                }
                peers.remove(stale)
                persistBonds()
                return candidate
            }
        }
        return null
    }

    /** True when Bearer token is accepted as peer owner on [peerOrigin]. */
    private fun probeTokenAccepted(
        peerOrigin: String,
        token: String,
    ): Boolean {
        val t = token.trim()
        if (t.isEmpty()) return false
        return try {
            val base = peerOrigin.trim().trimEnd('/')
            val conn = LanHttp.open("$base/v1/replica/changes")
            conn.connectTimeout = PEER_PROBE_CONNECT_MS
            conn.readTimeout = PEER_PROBE_READ_MS
            conn.requestMethod = "GET"
            conn.setRequestProperty("Accept", "application/vnd.open-app+json")
            conn.setRequestProperty("Authorization", "Bearer $t")
            val code = conn.responseCode
            conn.disconnect()
            code in 200..299
        } catch (_: Throwable) {
            false
        }
    }

    /**
     * Multicast is often one-way (Mac hears phone, phone never hears Mac).
     * UDP unicast + HTTP announce so the peer sees our short code over the TCP path.
     */
    private fun maybeUnicastIdentityReply(peerOrigin: String, force: Boolean = false) {
        if (!running.get() || !exposed.get()) return
        if (LanHttp.refusesOfficialPeer(peerOrigin)) return
        val now = System.currentTimeMillis()
        val prevAt = lastUnicastReplyAt[peerOrigin] ?: 0L
        if (!force && now - prevAt < UNICAST_REPLY_COOLDOWN_MS) return
        val localOrigin = origin
        val anon = localAnonymousId
        val localCode = OpenAppOapBeacon.shortCode(anon)
        val packetBytes =
            try {
                OpenAppOapBeacon.encode(localOrigin, anon).toByteArray(StandardCharsets.UTF_8)
            } catch (_: Throwable) {
                null
            }
        lastUnicastReplyAt[peerOrigin] = now
        val sock = multicast
        val host = hostFromOrigin(peerOrigin)
        executor.execute {
            if (sock != null && host != null && packetBytes != null) {
                try {
                    val addr = InetAddress.getByName(host)
                    val packet =
                        DatagramPacket(
                            packetBytes,
                            packetBytes.size,
                            addr,
                            OpenAppOapBeacon.OAP_DISCOVER_PORT,
                        )
                    sock.send(packet)
                } catch (e: Throwable) {
                    Log.w(TAG, "unicast identity reply failed $peerOrigin", e)
                }
            }
            try {
                OpenAppReplicaClient.postAnnounce(
                    peerOrigin = peerOrigin,
                    origin = localOrigin,
                    anonymousId = anon,
                    shortCode = localCode,
                )
            } catch (e: Throwable) {
                Log.w(TAG, "http identity announce failed $peerOrigin", e)
            }
        }
    }

    private fun hostFromOrigin(peerOrigin: String): String? {
        return try {
            val u = URL(peerOrigin.trim().trimEnd('/'))
            val host = u.host?.trim().orEmpty()
            if (host.isEmpty()) null else host
        } catch (_: Throwable) {
            null
        }
    }

    private fun refreshPeerDisplayName(peerOrigin: String) {
        try {
            val base = peerOrigin.trim().trimEnd('/')
            val conn = LanHttp.open("$base/v1")
            conn.connectTimeout = 4000
            conn.readTimeout = 4000
            conn.requestMethod = "GET"
            conn.setRequestProperty("Accept", "application/vnd.open-app+json")
            val code = conn.responseCode
            val text =
                (if (code in 200..299) conn.inputStream else null)
                    ?.bufferedReader(StandardCharsets.UTF_8)
                    ?.use { it.readText() }
                    .orEmpty()
            conn.disconnect()
            if (code !in 200..299 || text.isBlank()) return
            val host = JSONObject(text).optJSONObject("host") ?: return
            val name = host.optString("display_name", "").trim()
            if (name.isEmpty()) return
            val prev = peers[peerOrigin] ?: return
            if (prev.displayName.isNotEmpty()) return
            peers[peerOrigin] = prev.copy(displayName = name)
        } catch (_: Throwable) {
        }
    }

    private fun scheduleAlign(peerOrigin: String) {
        if (!alignInFlight.add(peerOrigin)) return
        executor.execute {
            try {
                val token = resolvePeerToken(peerOrigin)
                if (token.isEmpty()) return@execute
                val r = alignBlocking(peerOrigin, token)
                markPeerAligned(peerOrigin, paired = true)
                Log.i(
                    TAG,
                    "auto-align $peerOrigin applied=${r.applied} exported=${r.exported}",
                )
            } catch (e: Throwable) {
                markPeerAligned(peerOrigin, paired = pairsBroker.isPaired(peerOrigin))
                Log.w(TAG, "auto-align failed $peerOrigin", e)
            } finally {
                alignInFlight.remove(peerOrigin)
            }
        }
    }

    private fun requestPairBlocking(peerOrigin: String): String {
        if (!running.get() || origin.isBlank()) {
            throw IllegalStateException("副本服务未启动")
        }
        val peer = peerOrigin.trim().trimEnd('/')
        val session = pairsBroker.beginOutgoing(peer)
        val localCode = OpenAppOapBeacon.shortCode(localAnonymousId)
        val bleOffer =
            OapBleWire.PairOffer(
                offerId = session.offerId,
                pairCode = session.pairCode,
                fromOrigin = origin,
                anonymousId = localAnonymousId,
                shortCode = localCode,
            )
        try {
            OpenAppReplicaClient.postPairOffer(
                peerOrigin = peer,
                offerId = session.offerId,
                fromOrigin = origin,
                displayName = localDisplayName,
                pairCode = session.pairCode,
                anonymousId = localAnonymousId,
                shortCode = localCode,
            )
        } catch (e: Throwable) {
            if (!bleLink.available) throw e
            bleLink.sendPairOffer(bleOffer)
        }
        // Space nodes often cannot dial phone inbound (MIUI). Poll deferred Allow.
        executor.execute {
            awaitDeferredPairAccept(peer, session.offerId)
        }
        onOutgoingPairCode?.invoke(peer, session.pairCode)
        return session.pairCode
    }

    /**
     * After we post a pair-offer, the peer may Accept via callback (inbound to us)
     * or stash a deferred decision when dial fails. Poll until bonded / rejected.
     */
    private fun awaitDeferredPairAccept(
        peerOrigin: String,
        offerId: String,
    ) {
        val peer = peerOrigin.trim().trimEnd('/')
        val deadline = System.currentTimeMillis() + DEFERRED_ACCEPT_WAIT_MS
        while (System.currentTimeMillis() < deadline) {
            if (!pairsBroker.hasOutgoing(offerId)) return
            if (pairsBroker.isPaired(peer)) return
            try {
                val decision = OpenAppReplicaClient.getOwnerDecision(peer, offerId)
                when (decision.optString("status", "").trim()) {
                    "accepted" -> {
                        val peerTok = decision.optString("owner_token", "").trim()
                        val from =
                            decision
                                .optString("from_origin", "")
                                .trim()
                                .trimEnd('/')
                                .ifEmpty { peer }
                        val anon = decision.optString("anonymous_id", "").trim()
                        val code = decision.optString("short_code", "").trim()
                        if (peerTok.isEmpty()) return
                        // Claim first so a failed POST leaves outgoing open for retry.
                        try {
                            OpenAppReplicaClient.claimPairAccept(
                                peerOrigin = peer,
                                offerId = offerId,
                                fromOrigin = origin,
                                ownerToken = ownerToken,
                                anonymousId = localAnonymousId,
                                shortCode = OpenAppOapBeacon.shortCode(localAnonymousId),
                            )
                        } catch (e: Throwable) {
                            Log.w(TAG, "deferred pair claim failed $peer", e)
                            try {
                                Thread.sleep(1_500L)
                            } catch (_: InterruptedException) {
                                return
                            }
                            continue
                        }
                        val finished =
                            pairsBroker.finishOutgoingAccept(
                                offerId = offerId,
                                fromOrigin = from,
                                peerToken = peerTok,
                                autoConnect = true,
                                anonymousId = anon,
                            )
                        if (finished) {
                            persistBonds()
                            onPeerBeacon(
                                from,
                                anon,
                                code,
                                viaMulticast = false,
                                viaBle = false,
                            )
                        }
                        return
                    }
                    "rejected" -> {
                        pairsBroker.cancelOutgoing(offerId)
                        return
                    }
                    else -> {
                        // pending / unknown — keep waiting
                    }
                }
            } catch (e: Throwable) {
                Log.d(TAG, "deferred pair poll $peer: ${e.message}")
            }
            try {
                Thread.sleep(1_500L)
            } catch (_: InterruptedException) {
                return
            }
        }
        Log.w(TAG, "deferred pair accept timed out offer=$offerId peer=$peer")
    }

    private fun requestMineClaimBlocking(
        peerOrigin: String,
        targetDeviceId: String,
        targetName: String,
        fromDeviceId: String,
        claimPermit: String = "",
    ): String {
        if (!running.get() || origin.isBlank()) {
            throw IllegalStateException("副本服务未启动")
        }
        val peer = peerOrigin.trim().trimEnd('/')
        val session = mineClaimBroker.beginOutgoing(peer, targetDeviceId, targetName)
        val posted =
            try {
                OpenAppReplicaClient.postMineClaim(
                    peerOrigin = peer,
                    claimId = session.claimId,
                    fromOrigin = origin,
                    fromDisplayName = localDisplayName,
                    fromDeviceId = fromDeviceId,
                    fromAnonymousId = localAnonymousId,
                    nameForTarget = targetName,
                    claimPermit = claimPermit,
                )
            } catch (e: Throwable) {
                mineClaimBroker.finishOutgoingReject(session.claimId)
                mineClaimBroker.takeResolvedOutgoing(session.claimId)
                throw e
            }
        // The node could not dial this phone back (inbound blocked): claim over our own path.
        if (posted.optBoolean("deferred", false)) {
            executor.execute { awaitDeferredMineClaim(peer, session.claimId) }
        }
        return session.claimId
    }

    private fun awaitDeferredMineClaim(
        peerOrigin: String,
        claimId: String,
    ) {
        val peer = peerOrigin.trim().trimEnd('/')
        val deadline = System.currentTimeMillis() + DEFERRED_ACCEPT_WAIT_MS
        while (System.currentTimeMillis() < deadline) {
            if (!mineClaimBroker.hasOutgoing(claimId)) return
            try {
                val decision = OpenAppReplicaClient.getMineClaimDecision(peer, claimId)
                if (decision.optString("status", "").trim() == "accepted") {
                    mineClaimBroker.finishOutgoingAccept(
                        claimId = claimId,
                        fromOrigin = decision.optString("from_origin", "").ifEmpty { peer },
                        peerDeviceId = decision.optString("from_device_id", ""),
                        peerName = decision.optString("from_display_name", ""),
                        peerAnonymousId = decision.optString("from_anonymous_id", ""),
                    )
                    return
                }
            } catch (e: Throwable) {
                Log.d(TAG, "deferred mine claim poll $peer: ${e.message}")
            }
            try {
                Thread.sleep(1_500L)
            } catch (_: InterruptedException) {
                return
            }
        }
        Log.w(TAG, "deferred mine claim timed out claim=$claimId peer=$peer")
        mineClaimBroker.finishOutgoingReject(claimId)
    }

    private fun acceptMineClaimBlocking(claimId: String) {
        val claim =
            mineClaimBroker.takeIncoming(claimId)
                ?: throw IllegalStateException("加入请求已过期")
        if (!running.get() || origin.isBlank()) {
            throw IllegalStateException("副本服务未启动")
        }
        OpenAppReplicaClient.postMineClaimAccept(
            initiatorOrigin = claim.fromOrigin,
            claimId = claim.id,
            fromOrigin = origin,
            fromDeviceId = localAnonymousId,
            fromDisplayName = localDisplayName,
            fromAnonymousId = localAnonymousId,
        )
    }

    private fun rejectMineClaimBlocking(claimId: String) {
        val claim = mineClaimBroker.takeIncoming(claimId) ?: return
        try {
            OpenAppReplicaClient.postMineClaimReject(
                initiatorOrigin = claim.fromOrigin,
                claimId = claim.id,
            )
        } catch (_: Exception) {
            // Initiator may be offline — local reject still stands.
        }
    }

    private fun acceptPairBlocking(
        offerId: String,
        autoConnect: Boolean,
        affinity: String = OpenAppPairBroker.AFFINITY_NONE,
    ) {
        val offer =
            pairsBroker.takeIncoming(offerId)
                ?: throw IllegalStateException("连接请求已过期")
        if (!running.get() || origin.isBlank()) {
            throw IllegalStateException("副本服务未启动")
        }
        // Snapshot before accept — offer/HTTP identity must not count as active discover.
        // Same LAN host may use a different port than an earlier beacon row.
        val seenViaMulticastBefore = peerSeenViaMulticast(offer.fromOrigin)
        val localCode = OpenAppOapBeacon.shortCode(localAnonymousId)
        val aff = OpenAppPairBroker.normalizeAffinity(affinity)
        var peerToken = ownerToken
        var bondOrigin = offer.fromOrigin
        try {
            val result =
                OpenAppReplicaClient.postPairAccept(
                    initiatorOrigin = offer.fromOrigin,
                    offerId = offer.id,
                    fromOrigin = origin,
                    ownerToken = ownerToken,
                    anonymousId = localAnonymousId,
                    shortCode = localCode,
                )
            peerToken = result.ownerToken
            bondOrigin = result.origin
        } catch (e: Throwable) {
            if (!bleLink.available) throw e
            bleLink.sendPairAccept(
                OapBleWire.PairAccept(
                    offerId = offer.id,
                    peerToken = ownerToken,
                    fromOrigin = origin,
                    anonymousId = localAnonymousId,
                    shortCode = localCode,
                    autoConnect = autoConnect,
                ),
            )
        }
        val peerAnon =
            offer.anonymousId.ifEmpty {
                peers[offer.fromOrigin]?.anonymousId ?: ""
            }
        pairsBroker.setBond(bondOrigin, peerToken, autoConnect, aff, peerAnon)
        if (bondOrigin != offer.fromOrigin) {
            pairsBroker.setBond(offer.fromOrigin, peerToken, autoConnect, aff, peerAnon)
        }
        persistBonds()
        val anon = peerAnon
        val code =
            offer.shortCode.ifEmpty {
                peers[offer.fromOrigin]?.shortCode ?: ""
            }
        onPeerBeacon(offer.fromOrigin, anon, code, viaMulticast = false)
        try {
            alignBlocking(offer.fromOrigin, peerToken)
            markPeerAligned(offer.fromOrigin, paired = true)
        } catch (e: Throwable) {
            markPeerAligned(offer.fromOrigin, paired = true)
            Log.w(TAG, "align after pair deferred (share-LAN)", e)
        }
        logPassivePairDiscoverDiag(
            peerOrigin = offer.fromOrigin,
            seenViaMulticastBefore = seenViaMulticastBefore,
        )
    }

    /** True if this origin or another peer row on the same host was heard over UDP. */
    private fun peerSeenViaMulticast(peerOrigin: String): Boolean {
        if (peers[peerOrigin]?.seenViaMulticast == true) return true
        val host = hostFromOrigin(peerOrigin) ?: return false
        for (p in peers.values) {
            if (!p.seenViaMulticast) continue
            if (hostFromOrigin(p.origin) == host) return true
        }
        return false
    }

    private fun logPassivePairDiscoverDiag(
        peerOrigin: String,
        seenViaMulticastBefore: Boolean,
    ) {
        val reason =
            OpenAppReplicaDiscoverDiag.passivePairMissReason(
                seenViaMulticast = seenViaMulticastBefore,
                emulator = emulatorMode,
                lockHeld = multicastLockHeld,
                joinOk = multicastJoinOk,
                heardOwnBeacon = heardOwnBeacon,
                multicastReceiveOk = multicastReceiveOk(),
            )
        OpenAppReplicaDiscoverDiag.logLine(
            "passive_pair_discover",
            mapOf(
                "peer" to peerOrigin,
                "reason" to reason,
                "seen_via_multicast" to seenViaMulticastBefore,
                "lock_held" to multicastLockHeld,
                "bind_iface" to multicastBindIface.ifBlank { "any" },
                "join_ok" to multicastJoinOk,
                "heard_own" to heardOwnBeacon,
                "recv_ok" to (multicastReceiveOk()?.toString() ?: "probe"),
                "emulator" to emulatorMode,
            ),
        )
    }

    private fun resolvePeerToken(peerOrigin: String): String {
        return pairsBroker.tokenFor(peerOrigin)
            ?: peerOwnerToken.takeIf { it.isNotEmpty() }
            ?: ""
    }

    private fun markPeerPaired(
        peerOrigin: String,
        autoConnect: Boolean,
    ) {
        val prev = peers[peerOrigin]
        val now = System.currentTimeMillis()
        peers[peerOrigin] =
            PeerRow(
                origin = peerOrigin,
                anonymousId = prev?.anonymousId ?: "",
                shortCode = prev?.shortCode ?: "",
                displayName = prev?.displayName ?: "",
                seenAt = prev?.seenAt ?: now,
                lastAlignAt = prev?.lastAlignAt,
                paired = true,
                autoConnect =
                    pairsBroker.bondFor(peerOrigin)?.autoConnect
                        ?: (autoConnect || pairsBroker.autoConnect(peerOrigin)),
                affinity = pairsBroker.affinity(peerOrigin),
                seenViaMulticast = prev?.seenViaMulticast == true,
            )
    }

    private fun markPeerAligned(
        peerOrigin: String,
        paired: Boolean,
    ) {
        val now = System.currentTimeMillis()
        val prev = peers[peerOrigin]
        peers[peerOrigin] =
            PeerRow(
                origin = peerOrigin,
                anonymousId = prev?.anonymousId ?: "",
                shortCode = prev?.shortCode ?: "",
                displayName = prev?.displayName ?: "",
                seenAt = prev?.seenAt ?: now,
                lastAlignAt = now,
                paired = paired || (prev?.paired == true),
                // Prefer bond flag so align cannot re-stick auto after the user turned it off.
                autoConnect =
                    pairsBroker.bondFor(peerOrigin)?.autoConnect
                        ?: (prev?.autoConnect == true || pairsBroker.autoConnect(peerOrigin)),
                affinity = pairsBroker.affinity(peerOrigin),
                seenViaMulticast = prev?.seenViaMulticast == true,
            )
    }

    private fun persistBonds() {
        val bonds = pairsBroker.allBonds()
        val obj = JSONObject()
        for ((k, b) in bonds) {
            val row =
                JSONObject()
                    .put("token", b.token)
                    .put("auto_connect", b.autoConnect)
                    .put("affinity", OpenAppPairBroker.normalizeAffinity(b.affinity))
            if (b.anonymousId.isNotEmpty()) {
                row.put("anonymous_id", b.anonymousId)
            }
            obj.put(k, row)
        }
        prefs.edit().putString(KEY_PEER_BONDS, obj.toString()).apply()
        // Legacy flat map for older readers.
        val flat = JSONObject()
        for ((k, b) in bonds) flat.put(k, b.token)
        prefs.edit().putString(KEY_PEER_TOKENS, flat.toString()).apply()
    }

    private fun loadBondsFromPrefs() {
        val rawBonds = prefs.getString(KEY_PEER_BONDS, null)?.trim().orEmpty()
        if (rawBonds.isNotEmpty()) {
            try {
                val obj = JSONObject(rawBonds)
                val map = HashMap<String, OpenAppPairBroker.Bond>()
                val keys = obj.keys()
                while (keys.hasNext()) {
                    val k = keys.next()
                    val row = obj.optJSONObject(k) ?: continue
                    val token = row.optString("token", "")
                    if (token.isBlank()) continue
                    map[k] =
                        OpenAppPairBroker.Bond(
                            token = token,
                            autoConnect = row.optBoolean("auto_connect", true),
                            affinity =
                                OpenAppPairBroker.normalizeAffinity(
                                    row.optString("affinity", OpenAppPairBroker.AFFINITY_NONE),
                                ),
                            anonymousId = row.optString("anonymous_id", "").trim(),
                        )
                }
                pairsBroker.loadBonds(map)
                return
            } catch (_: Throwable) {
            }
        }
        val raw = prefs.getString(KEY_PEER_TOKENS, null)?.trim().orEmpty()
        if (raw.isEmpty()) return
        try {
            val obj = JSONObject(raw)
            val map = HashMap<String, String>()
            val keys = obj.keys()
            while (keys.hasNext()) {
                val k = keys.next()
                map[k] = obj.optString(k, "")
            }
            pairsBroker.loadPeerTokens(map)
        } catch (_: Throwable) {
        }
    }

    private fun minePrefs() =
        context.applicationContext.getSharedPreferences(MINE_PREFS, Context.MODE_PRIVATE)

    private fun setMinePeerOrigin(peerOrigin: String, mine: Boolean) {
        val o = peerOrigin.trim().trimEnd('/')
        if (o.isEmpty()) return
        val prefs = minePrefs()
        val next = HashSet(prefs.getStringSet(KEY_MINE_ORIGINS, emptySet()) ?: emptySet())
        if (mine) next.add(o) else next.remove(o)
        prefs.edit().putStringSet(KEY_MINE_ORIGINS, next).apply()
    }

    private fun isMinePeerOrigin(peerOrigin: String): Boolean {
        val o = peerOrigin.trim().trimEnd('/')
        if (o.isEmpty()) return false
        return minePrefs().getStringSet(KEY_MINE_ORIGINS, emptySet())?.contains(o) == true
    }

    private fun setMineSpacePackage(packageKey: String, inMine: Boolean) {
        val pk = packageKey.trim()
        if (pk.isEmpty()) return
        val prefs = minePrefs()
        val next = HashSet(prefs.getStringSet(KEY_MINE_PACKAGES, emptySet()) ?: emptySet())
        if (inMine) next.add(pk) else next.remove(pk)
        prefs.edit().putStringSet(KEY_MINE_PACKAGES, next).apply()
    }

    /** Replace the whole mine_packages set (per-peer align filter from JS). */
    private fun replaceMineSpacePackages(packageKeys: Set<String>) {
        minePrefs().edit().putStringSet(KEY_MINE_PACKAGES, HashSet(packageKeys)).apply()
    }

    private fun mayExportMinePackage(packageKey: String): Boolean {
        val pk = packageKey.trim()
        if (pk.isEmpty()) return false
        return minePrefs().getStringSet(KEY_MINE_PACKAGES, emptySet())?.contains(pk) == true
    }

    private fun alignBlocking(
        peerOrigin: String,
        peerToken: String,
        mineSpaceOnlyOverride: Boolean? = null,
        /** When set, further limits mine_space_only push/pull to these package keys. */
        packageAllowlist: Set<String>? = null,
    ): OpenAppReplicaClient.AlignResult {
        val localOrigin =
            origin.ifBlank {
                val ip = LanCore.detectLanIpv4() ?: "127.0.0.1"
                "http://$ip:$port"
            }
        val filesDir = context.applicationContext.filesDir
        val mineOnly = mineSpaceOnlyOverride ?: isMinePeerOrigin(peerOrigin)
        val isAllowed: (String) -> Boolean = { pk ->
            if (!mayExportMinePackage(pk)) {
                false
            } else if (packageAllowlist == null) {
                true
            } else {
                packageAllowlist.contains(pk)
            }
        }
        val result =
            OpenAppReplicaClient.alignWithPeer(
                peerOrigin = peerOrigin,
                peerOwnerToken = peerToken,
                localOrigin = localOrigin,
                localRecords = OpenAppStoreBridge.listAllOpenAppStorageRecords(filesDir),
                applyRemote = { rows ->
                    OpenAppStoreBridge.applyOpenAppStorageRecords(filesDir, rows)
                },
                mineSpaceOnly = mineOnly,
                isMineSpacePackage = isAllowed,
            )
        if (!mineOnly) return result
        val bags =
            OpenAppStorageRecords.mineAlignedBags(
                OpenAppStoreBridge.listAllOpenAppStorageRecords(filesDir),
                isAllowed,
            )
        return result.copy(byPackage = bags)
    }

    private data class PeerRow(
        val origin: String,
        val anonymousId: String = "",
        /** Prefer wire short_code when present. */
        val shortCode: String = "",
        val displayName: String = "",
        val seenAt: Long,
        val lastAlignAt: Long?,
        val paired: Boolean = false,
        val autoConnect: Boolean = false,
        val affinity: String = OpenAppPairBroker.AFFINITY_NONE,
        /** True only after a UDP multicast/unicast beacon receive — not offer/HTTP. */
        val seenViaMulticast: Boolean = false,
        /** True after Bluetooth identity / offer / accept. */
        val seenViaBle: Boolean = false,
        /** True after QR / paste notePeer. */
        val seenViaScan: Boolean = false,
    )

    private fun enqueuePeerAction(packageKey: String, action: String, payload: Any?) {
        try {
            onPeerAction?.invoke(packageKey, action, payload)
        } catch (e: Exception) {
            Log.w(TAG, "onPeerAction failed", e)
        }
    }

    private fun dispatchHostRpc(
        slot: String,
        method: String,
        body: JSONObject,
        peerOrigin: String,
    ): JSONObject {
        val share = MineHostCapabilityMesh.loadShare(context)
        val sid = body.optString("sessionId", "").trim()
        val session = if (sid.isEmpty()) null else MineHostCapabilityMesh.getSession(sid)
        val code =
            MineHostCapabilityMesh.slotVerdict(
                slot = slot,
                method = method,
                share = share,
                session = session,
                callerPeerOrigin = peerOrigin,
            )
        if (code != "allow") {
            val status = if (code == "unknown_slot") 404 else 403
            return JSONObject()
                .put("ok", false)
                .put("status", status)
                .put("body", JSONObject().put("error", code).put("code", code))
        }
        val row = CapabilityRegistry.row(slot)
        if (row?.shareClass == "session" && method == "listSpaces") {
            return JSONObject()
                .put("ok", false)
                .put("status", 403)
                .put(
                    "body",
                    JSONObject()
                        .put("error", "不允许的操作")
                        .put("code", "verb_rejected"),
                )
        }
        if (row?.shareClass == "session" && session != null) {
            session.spaceId?.let { body.put("spaceId", it) }
            session.callerId?.let { body.put("callerId", it) }
            session.callerName?.let { body.put("callerName", it) }
            body.put("allowWrite", session.allowWrite)
        }
        val handler = onHostRpc
        if (handler == null) {
            return JSONObject()
                .put("ok", false)
                .put("status", 501)
                .put("body", JSONObject().put("error", "host_rpc_unwired"))
        }
        return try {
            handler(slot, method, body)
        } catch (e: Exception) {
            Log.w(TAG, "hostRpc failed", e)
            JSONObject()
                .put("ok", false)
                .put("status", 500)
                .put(
                    "body",
                    JSONObject()
                        .put("error", e.message ?: "host_rpc_failed")
                        .put("code", "host_rpc_failed"),
                )
        }
    }
    /**
     * Owner-side session.data open: list spaces here, pick display name, consent, ensure identity.
     * Peer response includes only the chosen space id/name — never the full id list.
     */
    private fun openSessionDataHostSession(
        session: MineHostCapabilityMesh.Session,
        body: JSONObject,
    ): JSONObject {
        val callerId = body.optString("callerId", "").trim()
        val callerName =
            body.optString("callerName", callerId).trim().ifEmpty { callerId }
        val allowWrite = body.optBoolean("allowWrite", false)
        if (callerId.isEmpty() || callerId == "admin") {
            MineHostCapabilityMesh.closeSession(session.id)
            return JSONObject()
                .put("ok", false)
                .put("status", 403)
                .put(
                    "body",
                    JSONObject().put("error", "调用方身份无效").put("code", "bad_caller"),
                )
        }
        val spaces =
            try {
                SessionDataHttp.listSpaceRows()
            } catch (e: Exception) {
                Log.w(TAG, "session.data list spaces failed", e)
                emptyList()
            }
        if (spaces.isEmpty()) {
            MineHostCapabilityMesh.closeSession(session.id)
            return JSONObject()
                .put("ok", false)
                .put("status", 404)
                .put(
                    "body",
                    JSONObject().put("error", "还没有空间").put("code", "no_spaces"),
                )
        }
        val chosen =
            if (spaces.size == 1) {
                spaces[0]
            } else {
                val pick =
                    try {
                        onSessionDataSpacePick?.invoke(spaces.map { it.id to it.name })
                    } catch (e: Exception) {
                        Log.w(TAG, "session.data space pick failed", e)
                        null
                    }
                spaces.firstOrNull { it.id == pick }
            }
        if (chosen == null) {
            MineHostCapabilityMesh.closeSession(session.id)
            return JSONObject()
                .put("ok", false)
                .put("status", 403)
                .put(
                    "body",
                    JSONObject()
                        .put("error", "还没有选空间")
                        .put("code", "space_pick_required"),
                )
        }
        MineHostCapabilityMesh.bindSessionData(
            session.id,
            chosen.id,
            chosen.name,
            allowWrite,
            callerId,
            callerName,
        )
        val allowed =
            try {
                onHostSessionConsent?.invoke("session.data", session.id) == true
            } catch (e: Exception) {
                Log.w(TAG, "host session consent failed", e)
                false
            }
        if (!allowed) {
            MineHostCapabilityMesh.closeSession(session.id)
            return JSONObject()
                .put("ok", false)
                .put("status", 403)
                .put(
                    "body",
                    JSONObject()
                        .put("error", "permission_denied")
                        .put("code", "consent_denied"),
                )
        }
        session.consented = true
        val ensure =
            SessionDataHttp.dispatch(
                "ensureIdentity",
                JSONObject()
                    .put("callerId", callerId)
                    .put("callerName", callerName)
                    .put("spaceId", chosen.id)
                    .put("allowWrite", allowWrite),
            )
        if (!ensure.optBoolean("ok", false)) {
            MineHostCapabilityMesh.closeSession(session.id)
            val errBody = ensure.optJSONObject("body") ?: JSONObject()
            return JSONObject()
                .put("ok", false)
                .put("status", ensure.optInt("status", 500))
                .put(
                    "body",
                    JSONObject()
                        .put(
                            "error",
                            errBody.optString("error", "身份写入失败"),
                        )
                        .put("code", errBody.optString("code", "ensure_failed")),
                )
        }
        return JSONObject()
            .put("ok", true)
            .put("status", 200)
            .put(
                "body",
                JSONObject()
                    .put("sessionId", session.id)
                    .put("slot", "session.data")
                    .put("spaceId", chosen.id)
                    .put("spaceName", chosen.name)
                    .put("recordContractVersion", if (SessionDataHttp.probeHealth(requireRecordV1 = true)) 1 else 0)
                    .put("ttlMs", MineHostCapabilityMesh.SESSION_TTL_MS),
            )
    }

    private fun dispatchHostSession(
        op: String,
        peerOrigin: String,
        body: JSONObject,
    ): JSONObject {
        when (op) {
            "open" -> {
                val slot = body.optString("slot", "").trim()
                val share = MineHostCapabilityMesh.loadShare(context)
                val code =
                    MineHostCapabilityMesh.slotVerdict(
                        slot = slot,
                        method = "open",
                        share = share,
                        session = null,
                        callerPeerOrigin = peerOrigin,
                    )
                if (code != "allow") {
                    val status = if (code == "unknown_slot") 404 else 403
                    return JSONObject()
                        .put("ok", false)
                        .put("status", status)
                        .put("body", JSONObject().put("error", code).put("code", code))
                }
                val session = MineHostCapabilityMesh.openSession(slot, peerOrigin)
                if (slot == "session.data") {
                    return openSessionDataHostSession(session, body)
                }
                val requester =
                    body.optString("requesterName", body.optString("callerName", "")).trim()
                if (requester.isNotEmpty()) session.callerName = requester
                val allowed =
                    try {
                        onHostSessionConsent?.invoke(slot, session.id) == true
                    } catch (e: Exception) {
                        Log.w(TAG, "host session consent failed", e)
                        false
                    }
                if (!allowed) {
                    MineHostCapabilityMesh.closeSession(session.id)
                    return JSONObject()
                        .put("ok", false)
                        .put("status", 403)
                        .put(
                            "body",
                            JSONObject()
                                .put("error", "permission_denied")
                                .put("code", "sensor_denied"),
                        )
                }
                session.consented = true
                return JSONObject()
                    .put("ok", true)
                    .put("status", 200)
                    .put(
                        "body",
                        JSONObject()
                            .put("sessionId", session.id)
                            .put("slot", slot)
                            .put("maxShortSide", MineHostCapabilityMesh.CAMERA_MAX_SHORT_SIDE)
                            .put("maxSampleRate", MineHostCapabilityMesh.MIC_MAX_SAMPLE_RATE)
                            .put("ttlMs", MineHostCapabilityMesh.SESSION_TTL_MS),
                    )
            }
            "close" -> {
                val id = body.optString("sessionId", "").trim()
                if (id.isNotEmpty()) MineHostCapabilityMesh.closeSession(id)
                return JSONObject().put("ok", true).put("status", 200).put("body", JSONObject())
            }
            "status" -> {
                val id = body.optString("sessionId", "").trim()
                val s = MineHostCapabilityMesh.getSession(id)
                return if (s == null || s.closed) {
                    JSONObject()
                        .put("ok", false)
                        .put("status", 404)
                        .put("body", JSONObject().put("error", "session_gone"))
                } else {
                    JSONObject()
                        .put("ok", true)
                        .put("status", 200)
                        .put(
                            "body",
                            JSONObject()
                                .put("sessionId", s.id)
                                .put("slot", s.slot)
                                .put("consented", s.consented),
                        )
                }
            }
            else ->
                return JSONObject()
                    .put("ok", false)
                    .put("status", 400)
                    .put("body", JSONObject().put("error", "unknown_op"))
        }
    }

    private fun ok(body: JSONObject): String =
        JSONObject().put("ok", true).put("status", 200).put("body", body).toString()

    private fun err(status: Int, message: String): String =
        JSONObject()
            .put("ok", false)
            .put("status", status)
            .put("body", JSONObject().put("error", message))
            .toString()

    companion object {
        private const val TAG = "OpenAppReplica"
        private const val PREFS = "open_app_replica"
        private const val MINE_PREFS = "sepzok_mine"
        private const val KEY_MINE_ORIGINS = "mine_origins"
        private const val KEY_MINE_PACKAGES = "mine_packages"
        private const val KEY_OWNER = "owner_token"
        private const val KEY_PEER = "peer_owner_token"
        private const val KEY_PEER_TOKENS = "peer_tokens_map"
        private const val KEY_PEER_BONDS = "peer_bonds_map"
        private const val ALIGN_COOLDOWN_MS = 15_000L
        /** Match worker PAIR_TTL for deferred Allow claim after inbound dial fails. */
        private const val DEFERRED_ACCEPT_WAIT_MS = 120_000L
        private const val MULTICAST_RECV_PROBE_MS = 6_000L
        /** Unpaired peer rows older than this are dropped on status/refresh. */
        private const val PEER_STALE_MS = 45_000L
        /** Min gap between unicast identity replies to the same peer. */
        private const val UNICAST_REPLY_COOLDOWN_MS = 8_000L
        /** Status-poll probe cache — keeps JavascriptInterface from re-hitting LAN. */
        private const val PEER_PROBE_CACHE_MS = PeerProbeCache.DEFAULT_TTL_MS
        private const val PEER_PROBE_CONNECT_MS = 1_200
        private const val PEER_PROBE_READ_MS = 1_200
        const val LAN_UNREACHABLE_CONNECT = "对端局域网未通：请先进入同一网络后再连接"
        private const val LAN_UNREACHABLE_ALIGN = "对端局域网未通：请先进入同一网络后再对齐"
        /** QEMU user-networking gateway to the host loopback. */
        const val EMU_HOST_GATEWAY = "10.0.2.2"

        const val TRANSPORT_BLE = "ble"
        const val TRANSPORT_LAN = "lan_multicast"
        private const val KEY_DISCOVER_TRANSPORT = "discover_transport"
        private const val KEY_DISCOVER_BLE = "discover_ble"
        private const val KEY_DISCOVER_LAN = "discover_lan"

        /**
         * Wire `discover_mode` with optional transport prefer / independent channels.
         * Prefer LAN → lan_multicast when running; prefer BLE → ble when advertising.
         */
        fun discoverMode(
            bleAvailable: Boolean,
            bleAdvertising: Boolean,
            running: Boolean,
            transport: String = TRANSPORT_BLE,
            discoverBle: Boolean? = null,
            discoverLan: Boolean? = null,
        ): String {
            if (discoverBle != null || discoverLan != null) {
                val ble = discoverBle != false
                val lan = discoverLan != false
                if (ble && bleAvailable && bleAdvertising) return TRANSPORT_BLE
                if (lan && running) return TRANSPORT_LAN
                if (ble || lan) {
                    return if (running) TRANSPORT_LAN else "scan_only"
                }
                return "scan_only"
            }
            if (transport == TRANSPORT_LAN) {
                return if (running) TRANSPORT_LAN else "scan_only"
            }
            if (bleAvailable && bleAdvertising) return TRANSPORT_BLE
            if (running) return TRANSPORT_LAN
            return "scan_only"
        }

        /** Identity for dedupe: anonymous_id, else wire short code. Empty → no merge. */
        fun peerIdentityKey(anonymousId: String, shortCode: String): String {
            val anon = anonymousId.trim()
            if (anon.isNotEmpty()) return "anon:$anon"
            val code = shortCode.trim()
            if (OpenAppOapBeacon.isWireShortCode(code)) return "code:$code"
            return ""
        }

        /** Same host (ignore port) — auxiliary only; never sole relocate key. */
        fun sameLanHost(
            originA: String,
            originB: String,
        ): Boolean {
            val hostA = hostOfOrigin(originA) ?: return false
            val hostB = hostOfOrigin(originB) ?: return false
            return hostA.equals(hostB, ignoreCase = true)
        }

        fun hostOfOrigin(origin: String): String? {
            return try {
                val u = URL(origin.trim().trimEnd('/'))
                u.host?.trim()?.takeIf { it.isNotEmpty() }
            } catch (_: Throwable) {
                null
            }
        }

        /**
         * Relocate a stored bond to a fresh beacon origin.
         * Prefer wire [beaconAnonymousId]; legacy empty-id bonds may relocate only when
         * [matchByTokenProbe] already proved the bond token owns the fresh peer
         * (and not the stale origin).
         */
        fun shouldRelocateBond(
            bondOrigin: String,
            freshOrigin: String,
            bondAnonymousId: String,
            beaconAnonymousId: String,
            matchByTokenProbe: Boolean = false,
        ): Boolean {
            val from = bondOrigin.trim().trimEnd('/')
            val to = freshOrigin.trim().trimEnd('/')
            if (from.isEmpty() || to.isEmpty() || from == to) return false
            val beaconAnon = beaconAnonymousId.trim()
            if (beaconAnon.isEmpty()) return false
            val bondAnon = bondAnonymousId.trim()
            if (bondAnon.isNotEmpty()) return bondAnon == beaconAnon
            return matchByTokenProbe
        }

        /**
         * Prefer same [bondAnonymousId] peers (newest first), else same-host peers.
         * Caller still proves reachability / token before moveBond.
         */
        fun rankRelocationCandidates(
            staleOrigin: String,
            bondAnonymousId: String,
            peers: List<Triple<String, String, Long>>,
        ): List<String> {
            val stale = staleOrigin.trim().trimEnd('/')
            if (stale.isEmpty()) return emptyList()
            val anon = bondAnonymousId.trim()
            if (anon.isNotEmpty()) {
                val byAnon =
                    peers
                        .filter { it.first != stale && it.second.trim() == anon }
                        .sortedWith(
                            compareByDescending<Triple<String, String, Long>> { it.third }
                                .thenBy { it.first },
                        )
                        .map { it.first }
                if (byAnon.isNotEmpty()) return byAnon
            }
            return peers
                .filter { it.first != stale && sameLanHost(it.first, stale) }
                .sortedWith(
                    compareByDescending<Triple<String, String, Long>> { it.third }
                        .thenBy { it.first },
                )
                .map { it.first }
        }

        /** Prefer paired, then newest seenAt. */
        fun pickPeerKeeper(rows: List<Triple<String, Long, Boolean>>): String? {
            if (rows.isEmpty()) return null
            return rows.maxWithOrNull(
                compareBy<Triple<String, Long, Boolean>> { it.third }
                    .thenBy { it.second }
                    .thenBy { it.first },
            )?.first
        }

        fun resolveLanNetworkInterface(lanIp: String?): NetworkInterface? {
            val ip = lanIp?.trim().orEmpty()
            if (ip.isEmpty()) return null
            return try {
                val addr = InetAddress.getByName(ip)
                NetworkInterface.getByInetAddress(addr)
                    ?: Collections.list(NetworkInterface.getNetworkInterfaces()).firstOrNull { nif ->
                        nif.isUp &&
                            !nif.isLoopback &&
                            Collections.list(nif.inetAddresses).any { it.hostAddress == ip }
                    }
            } catch (_: Throwable) {
                null
            }
        }

        /**
         * Origin advertised in beacons / pair callbacks.
         * Emulator uses loopback so the host can dial after `adb forward tcp:port tcp:port`.
         */
        fun advertiseOrigin(bindIp: String, port: Int, emulator: Boolean): String {
            val host = if (emulator) "127.0.0.1" else bindIp.trim()
            return "http://$host:$port"
        }

        fun resolveLocalDisplayName(context: Context): String {
            val prefs =
                context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            val custom = prefs.getString(KEY_DISPLAY_NAME, null)?.trim().orEmpty()
            if (custom.isNotEmpty()) return custom
            val fromSettings =
                try {
                    Settings.Global.getString(
                            context.contentResolver,
                            Settings.Global.DEVICE_NAME,
                        )
                        ?.trim()
                        .orEmpty()
                } catch (_: Throwable) {
                    ""
                }
            if (fromSettings.isNotEmpty()) return fromSettings
            val model = Build.MODEL?.trim().orEmpty()
            if (model.isNotEmpty()) return model
            return "手机"
        }

        fun resolveLocalAnonymousId(context: Context): String {
            val prefs =
                context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            val existing = prefs.getString(KEY_ANONYMOUS_ID, null)?.trim().orEmpty()
            if (existing.isNotEmpty()) return existing
            val created = "anon_" + UUID.randomUUID().toString().replace("-", "")
            prefs.edit().putString(KEY_ANONYMOUS_ID, created).apply()
            return created
        }

        private const val KEY_DISPLAY_NAME = "display_name"
        private const val KEY_ANONYMOUS_ID = "anonymous_id"
    }
}
