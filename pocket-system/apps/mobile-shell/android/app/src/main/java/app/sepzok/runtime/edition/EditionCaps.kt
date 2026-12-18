package app.sepzok.runtime.edition

import app.sepzok.runtime.BuildConfig
import org.json.JSONObject

/**
 * Compile-time edition capabilities baked by Gradle.
 * Prefer these over [BuildConfig.PLAY_STORE].
 */
object EditionCaps {
    val profileId: String
        get() = BuildConfig.EDITION_ID

    val region: String
        get() = BuildConfig.EDITION_REGION

    private val caps: JSONObject by lazy {
        val raw = BuildConfig.EDITION_CAPS_JSON.trim()
        if (raw.isEmpty()) JSONObject() else JSONObject(raw)
    }

    private val commercialCapKeys: JSONObject by lazy {
        val raw = BuildConfig.EDITION_COMMERCIAL_CAP_KEYS_JSON.trim()
        if (raw.isEmpty()) JSONObject() else JSONObject(raw)
    }

    private fun commercialOn(slot: String): Boolean {
        val id = commercialCapKeys.optString(slot, "").trim()
        return id.isNotEmpty() && on(id)
    }

    fun state(capabilityId: String): String {
        return caps.optString(capabilityId, "off").ifEmpty { "off" }
    }

    fun on(capabilityId: String): Boolean = state(capabilityId) == "on"

    fun off(capabilityId: String): Boolean = state(capabilityId) == "off"

    fun stub(capabilityId: String): Boolean = state(capabilityId) == "stub"

    fun onDeviceEngines(): Boolean {
        return on("ondevice.llm") ||
            on("ondevice.needle") ||
            on("ondevice.image") ||
            on("ondevice.speech") ||
            on("ondevice.ocr") ||
            on("ondevice.detect") ||
            on("ondevice.decision")
    }

    fun modelDownload(): Boolean = on("ondevice.modelDownload")

    fun packApk(): Boolean = on("packApk")

    fun appUpdate(): Boolean = commercialOn("appUpdateCapability")

    fun installUnknown(): Boolean = on("installUnknown")

    fun cleartextHttp(): Boolean = on("cleartextHttp")

    fun ime(): Boolean = on("ime")

    fun galleryWideRead(): Boolean = on("gallery.wideRead")

    fun activitySteps(): Boolean = on("activity.steps")

    fun location(): Boolean = on("location")

    fun alertFullscreen(): Boolean = on("alert.fullscreen")

    fun alarmExact(): Boolean = on("alarm.exact")

    fun assetKits(): Boolean = on("assetKits")

    fun byok(): Boolean = on("ai.byok")

    fun moduleDraw(): Boolean = on("module.draw")

    fun moduleVoxel(): Boolean = on("module.voxel")

    fun moduleQuoin(): Boolean = on("module.quoin")

    fun hostModules(): Boolean = moduleDraw() || moduleVoxel() || moduleQuoin()

    fun youthMode(): Boolean = commercialOn("youthModeCapability")

    fun billingIap(): Boolean = commercialOn("billingIapCapability")

    fun billingDomestic(): Boolean = commercialOn("billingDomesticCapability")

    fun pushFcm(): Boolean = commercialOn("pushFcmCapability")

    fun pushDomesticOem(): Boolean = commercialOn("pushDomesticOemCapability")

    fun legalPack(): String {
        val baked = BuildConfig.EDITION_LEGAL_PACK.trim()
        if (baked.isNotEmpty()) return baked
        return when (region) {
            "intl" -> "en"
            else -> "zh-CN"
        }
    }

    fun toPublicJson(): JSONObject {
        return JSONObject()
            .put("profileId", profileId)
            .put("region", region)
            .put("capabilities", caps)
    }
}

/** HostContext reads the shipping profile through this function. */
fun shippingEditionOn(capabilityId: String): Boolean = EditionCaps.on(capabilityId)
