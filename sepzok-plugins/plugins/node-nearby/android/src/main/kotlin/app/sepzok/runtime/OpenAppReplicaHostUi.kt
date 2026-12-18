package app.sepzok.runtime

import androidx.appcompat.app.AlertDialog
import app.sepzok.plugin.HostActivitySession
import app.sepzok.plugin.HostCameraBridge
import app.sepzok.plugin.ImageRuntimeBridge
import app.sepzok.plugin.LlmRuntimeBridge
import app.sepzok.plugin.OcrBridge
import app.sepzok.plugin.SensorCaptureBridge
import app.sepzok.plugin.SpeechCaptureBridge
import app.sepzok.plugin.SpeechRuntimeBridge
import app.sepzok.runtime.lan.HostSlotTitles
import app.sepzok.runtime.lan.OpenAppReplicaCore
import app.sepzok.runtime.lan.MineHostCapabilityMesh
import app.sepzok.runtime.lan.SessionDataHttp
import org.json.JSONArray
import org.json.JSONObject

/** Pairing and host-slot UI for the open-app replica. Kept off MainActivity. */
internal object OpenAppReplicaHostUi {
    fun wire(session: HostActivitySession, replica: OpenAppReplicaCore) {
        val activity = session.pageActivity() ?: return
        replica.onHostSlotReady = { slot ->
            when (slot) {
                "chat.reply" ->
                    runCatching {
                        val runtime = LlmRuntimeBridge.runtime ?: return@runCatching false
                        val raw = runtime.rpc("status", "{}")
                        val env = JSONObject(raw)
                        env.optBoolean("ok") &&
                            env.optJSONObject("body")?.optBoolean("engineLinked", true) != false
                    }.getOrDefault(false)
                "vision.ocr" ->
                    runCatching {
                        val raw = OcrBridge.call?.invoke("status", "{}") ?: return@runCatching false
                        JSONObject(raw).optBoolean("ok")
                    }.getOrDefault(false)
                "image.generate" ->
                    runCatching {
                        val runtime = ImageRuntimeBridge.runtime ?: return@runCatching false
                        JSONObject(runtime.rpc("status", "{}")).optBoolean("ok")
                    }.getOrDefault(false)
                "speech.asr", "speech.tts" ->
                    runCatching {
                        val runtime = SpeechRuntimeBridge.runtime ?: return@runCatching false
                        JSONObject(runtime.rpc("status", "{}")).optBoolean("ok")
                    }.getOrDefault(false)
                "speech.mic" ->
                    session.pageResumed() && SpeechCaptureBridge.shared != null
                "device.camera" ->
                    session.pageResumed() && HostCameraBridge.available?.invoke() == true
                "session.data" -> SessionDataHttp.probeHealth()
                else -> false
            }
        }
        replica.onHostRpc = { slot, method, body ->
            val bodyJson = body.toString()
            val raw =
                when (slot) {
                    "chat.reply" -> LlmRuntimeBridge.runtime?.rpc(method, bodyJson)
                    "vision.ocr" -> OcrBridge.call?.invoke(method, bodyJson)
                    "image.generate" -> ImageRuntimeBridge.runtime?.rpc(method, bodyJson)
                    "speech.asr", "speech.tts" ->
                        SpeechRuntimeBridge.runtime?.rpc(method, bodyJson)
                    "speech.mic" ->
                        when (method) {
                            "snapshot", "oneshot" ->
                                SpeechCaptureBridge.shared?.rpc("oneshot", bodyJson)
                            "available", "status" ->
                                SpeechCaptureBridge.shared?.rpc("available", "{}")
                            else -> null
                        }
                    "device.camera" ->
                        when (method) {
                            "frame", "oneshot", "snapshot" ->
                                HostCameraBridge.rpc?.invoke("frame", bodyJson)
                            "available", "status" ->
                                HostCameraBridge.rpc?.invoke("available", "{}")
                            else -> null
                        }
                    "session.data" -> SessionDataHttp.dispatch(method, body).toString()
                    else -> null
                }
            if (raw.isNullOrBlank()) {
                JSONObject()
                    .put("ok", false)
                    .put("status", 501)
                    .put("body", JSONObject().put("error", "slot_unavailable").put("slot", slot))
            } else {
                try {
                    JSONObject(raw)
                } catch (_: Exception) {
                    JSONObject()
                        .put("ok", false)
                        .put("status", 500)
                        .put("body", JSONObject().put("error", "bad_envelope"))
                }
            }
        }
        replica.onSessionDataSpacePick = pick@{ spaces ->
            if (spaces.isEmpty()) return@pick null
            if (spaces.size == 1) return@pick spaces[0].first
            val latch = java.util.concurrent.CountDownLatch(1)
            val picked = arrayOfNulls<String>(1)
            activity.runOnUiThread {
                if (activity.isFinishing) {
                    latch.countDown()
                    return@runOnUiThread
                }
                val names = spaces.map { it.second }.toTypedArray()
                android.app.AlertDialog.Builder(activity)
                    .setTitle("选择会话空间")
                    .setItems(names) { _, which ->
                        picked[0] = spaces.getOrNull(which)?.first
                        latch.countDown()
                    }
                    .setNegativeButton("取消") { _, _ ->
                        latch.countDown()
                    }
                    .setOnCancelListener { latch.countDown() }
                    .show()
            }
            latch.await(60, java.util.concurrent.TimeUnit.SECONDS)
            picked[0]
        }
        replica.onHostSessionConsent = { slot, sessionId ->
            if (slot == "speech.mic" || slot == "device.camera") {
                if (!session.pageResumed() || activity.isFinishing || !session.pageReady()) {
                    false
                } else {
                    val meshSession = MineHostCapabilityMesh.getSession(sessionId)
                    val requester = meshSession?.callerName?.takeIf { it.isNotBlank() } ?: "其他设备"
                    val purpose = HostSlotTitles.purpose(slot)
                    val detail =
                        JSONObject()
                            .put("slot", slot)
                            .put("sessionId", sessionId)
                            .put("requesterName", requester)
                            .put("purpose", purpose)
                    SensorCaptureBridge.await(detail.toString()) { json ->
                        if (activity.isFinishing || !session.pageReady()) {
                            false
                        } else {
                            activity.runOnUiThread {
                                if (activity.isFinishing || !session.pageReady()) {
                                    SensorCaptureBridge.refuse()
                                } else {
                                    session.postPageEvent("sepzok-sensor-capture", json)
                                }
                            }
                            true
                        }
                    }
                }
            } else {
            // Session data keeps a confirm dialog. Sensors use the host capture page.
            val latch = java.util.concurrent.CountDownLatch(1)
            val result = booleanArrayOf(false)
            activity.runOnUiThread {
                if (activity.isFinishing) {
                    latch.countDown()
                    return@runOnUiThread
                }
                val meshSession = MineHostCapabilityMesh.getSession(sessionId)
                val title: String
                val message: String
                when (slot) {
                    "session.data" -> {
                        val app = meshSession?.callerName?.ifBlank { null } ?: "其它设备上的应用"
                        val space = meshSession?.spaceName?.ifBlank { null } ?: "会话空间"
                        val mode = if (meshSession?.allowWrite == true) "修改" else "查看"
                        title = "允许访问本机会话数据？"
                        message = "「$app」想要$mode「$space」。仅限已加入「我的设备」的手机或电脑。"
                    }
                    else -> {
                        title = "允许访问？"
                        message = "仅限已加入「我的设备」的手机或电脑。"
                    }
                }
                android.app.AlertDialog.Builder(activity)
                    .setTitle(title)
                    .setMessage(message)
                    .setPositiveButton("允许") { _, _ ->
                        result[0] = true
                        latch.countDown()
                    }
                    .setNegativeButton("拒绝") { _, _ ->
                        result[0] = false
                        latch.countDown()
                    }
                    .setOnCancelListener {
                        result[0] = false
                        latch.countDown()
                    }
                    .show()
            }
            latch.await(60, java.util.concurrent.TimeUnit.SECONDS)
            result[0]
            }
        }
        replica.onPeerAction = { packageKey, action, payload ->
            activity.runOnUiThread {
                if (activity.isFinishing || !session.pageReady()) return@runOnUiThread
                val payloadJson =
                    when (payload) {
                        null -> "null"
                        is JSONObject -> payload.toString()
                        is JSONArray -> payload.toString()
                        is String -> JSONObject.quote(payload)
                        is Number, is Boolean -> payload.toString()
                        else -> JSONObject.quote(payload.toString())
                    }
                val script =
                    """
                    (function(){
                      try {
                        var h = window.__sepzokPeerAction;
                        if (typeof h === 'function') {
                          h(${JSONObject.quote(packageKey)}, ${JSONObject.quote(action)}, $payloadJson);
                        }
                      } catch (e) {}
                    })();
                    """.trimIndent()
                session.runPageScript(script)
            }
        }
        // Incoming / outgoing pair confirm UI is PairOfferHostBridge + LinkedHomePanel
        // in the WebView (same as MineClaimHostBridge). Do not double-prompt with
        // native AlertDialogs — they raced the host bridge and hid the allow path.
        replica.onIncomingOffer = null
        replica.onOutgoingPairCode = null
        replica.onPeerDiscovered = { peerOrigin, label ->
            activity.runOnUiThread {
                if (activity.isFinishing) return@runOnUiThread
                AlertDialog.Builder(activity)
                    .setTitle("发现附近设备")
                    .setMessage("发现 $label，是否连接？")
                    .setPositiveButton("连接") { _, _ ->
                        Thread {
                            replica.rpc(
                                "requestPair",
                                JSONObject().put("peer_origin", peerOrigin).toString(),
                            )
                        }.start()
                    }
                    .setNegativeButton("忽略", null)
                    .show()
            }
        }
    }
}
