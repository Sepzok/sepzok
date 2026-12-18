package app.sepzok.runtime

import org.json.JSONObject

internal fun MainActivity.pushStudioAgentEventToDocument(event: JSONObject) {
    dispatchPageEvent("sepzap-studio-agent-native", event.toString())
}

internal fun MainActivity.pushLlmOnDeviceEventToDocument(event: JSONObject) {
    dispatchPageEvent("sepzok-llm-ondevice-native", event.toString())
}

internal fun MainActivity.pushImageOnDeviceEventToDocument(event: JSONObject) {
    dispatchPageEvent("sepzok-image-ondevice-native", event.toString())
}

internal fun MainActivity.pushOcrOnDeviceEventToDocument(event: JSONObject) {
    dispatchPageEvent("sepzok-ocr-ondevice-native", event.toString())
}

internal fun MainActivity.pushVideoEditEventToDocument(event: JSONObject) {
    dispatchPageEvent("sepzok-video-native", event.toString())
}

internal fun MainActivity.pushDetectOnDeviceEventToDocument(event: JSONObject) {
    dispatchPageEvent("sepzok-detect-ondevice-native", event.toString())
}

internal fun MainActivity.pushDecisionOnDeviceEventToDocument(event: JSONObject) {
    dispatchPageEvent("sepzok-decision-ondevice-native", event.toString())
}

internal fun MainActivity.pushAssetKitEventToDocument(event: JSONObject) {
    dispatchPageEvent("sepzap-asset-kit-native", event.toString())
}

/** Push on-device speech download progress into the top-level SPA. */
internal fun MainActivity.pushSpeechOnDeviceEventToDocument(event: JSONObject) {
    dispatchPageEvent("sepzok-speech-ondevice-native", event.toString())
}

/** Push live mic stream chunks (L4) into the top-level SPA. */
internal fun MainActivity.pushSpeechRecordChunkToDocument(event: JSONObject) {
    dispatchPageEvent("sepzok-speech-record-chunk", event.toString())
}

/** Push shell APK update progress into the top-level SPA. */
internal fun MainActivity.pushAppUpdateEventToDocument(event: JSONObject) {
    dispatchPageEvent("sepzok-app-update-native", event.toString())
}

fun MainActivity.pushHostHttpToDocument(detail: JSONObject) {
    dispatchPageEvent("sepzok-host-http", detail.toString())
}

/** Push fullscreen alert payload into the top-level SPA (CallAlertHost). */
internal fun MainActivity.pushAlertEventToDocument(event: JSONObject) {
    dispatchPageEvent("sepzok-alert-native", event.toString())
}

/** Push capability stream chunks into the top-level SPA. */
internal fun MainActivity.pushCapabilityStreamToDocument(event: JSONObject) {
    dispatchPageEvent("sepzap-capability-stream", event.toString())
}

internal fun MainActivity.pushScreenshotEventToDocument(dataUrl: String?) {
    val detail = JSONObject().put("dataUrl", dataUrl ?: JSONObject.NULL)
    dispatchPageEvent("sepzap-screenshot", detail.toString())
}
