package app.sepzok.plugin

/** Generated from plugin api.json. Do not edit. */
object GeneratedContracts {
    val methods: Map<String, Set<String>> = mapOf(
        "ai-access-byok" to setOf("listProviders", "saveKey", "test"),
        "alarm-exact" to setOf("present", "schedule", "cancel", "cancelAll", "list", "available", "requestPermission"),
        "capture-consent" to setOf("complete"),
        "cast-display" to setOf("available", "start", "status", "http", "takeIncoming", "stop"),
        "device-bridge" to setOf("keepAwake", "releaseAwake", "releaseAll", "vibrate", "available"),
        "help-docs" to setOf("ping"),
        "help-media" to setOf("ping"),
        "host-permissions" to setOf("list", "status", "request", "openSettings"),
        "lan-core" to setOf("available", "createRoom", "joinRoom", "getRoom", "send", "leave", "closeRoom"),
        "motion-bridge" to setOf("available", "requestPermission", "start", "stop", "reading", "releaseAll"),
        "nearby-transfer" to setOf("available", "startSend", "startSendFiles", "startPick", "pickApp", "fulfillPick", "joinReceive", "startPresence", "stopPresence", "listPeers", "pickFiles", "offerToPeer", "respondOffer", "getStatus", "cancel"),
        "node-nearby" to setOf("available", "start", "startListen", "setExposed", "setDiscoverTransport", "setDiscoverChannels", "stop", "status", "probePeer", "peerGetJson", "shareLanStart", "shareLanStop", "shareLanStatus", "pushLanOrigins", "setPeerToken", "notePeer", "requestPair", "connect", "acceptPair", "setAutoConnect", "setPeerAffinity", "forgetPeer", "rejectPair", "requestMineClaim", "acceptMineClaim", "rejectMineClaim", "takeMineClaimResolved", "listOffers", "alignNow", "setMinePeer", "setMineSpaceApp", "setMineSpacePackages", "peerCatalog", "pullPackage", "pushPackage", "invokeAction", "hostCapabilities", "hostRpc", "hostSession", "setHostShare", "getHostShare", "grantLinkedStorage", "setStorage"),
        "orientation-bridge" to setOf("set", "clear"),
        "points-quota" to setOf("ping"),
        "points-subscription" to setOf("ping"),
        "shell-version" to setOf("getLocalVersion"),
        "speech-capture" to setOf("available", "start", "stop", "cancel", "snapshot", "oneshot", "level", "probe", "subscribe", "unsubscribe"),
    )
}
