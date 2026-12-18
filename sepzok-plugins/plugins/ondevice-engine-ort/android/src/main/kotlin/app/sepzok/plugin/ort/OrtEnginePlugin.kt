package app.sepzok.plugin.ort

import app.sepzok.plugin.DetectBridge
import app.sepzok.plugin.FnPlugin
import app.sepzok.plugin.HostContext
import app.sepzok.plugin.OcrBridge
import app.sepzok.plugin.OrtEngine
import app.sepzok.plugin.PluginRegistry
import org.json.JSONObject
import app.sepzok.runtime.detect.DetectOnDeviceCore
import app.sepzok.runtime.ocr.OcrEngineLoader
import app.sepzok.runtime.ocr.OcrEngineManifest
import app.sepzok.runtime.ocr.OcrOnDeviceCore

object OrtEnginePlugin {
    fun register(@Suppress("UNUSED_PARAMETER") host: HostContext) {
        OrtEngine.minAvailMb = OcrEngineManifest.MIN_AVAIL_MB
        OrtEngine.installRelDir = "ocr-engine/${OcrEngineManifest.VERSION}"
        OrtEngine.pack = { OcrEngineManifest.toPack() }
        OrtEngine.installed = { context -> OcrEngineLoader.isInstalled(context) }
        OrtEngine.linked = { context -> OcrEngineLoader.engineLinked(context) }
        OrtEngine.ensureLoaded = { context -> OcrEngineLoader.ensureLoaded(context) }
        OrtEngine.status = { context -> OcrEngineLoader.status(context) }
        OrtEngine.download = { context, canceled, progress ->
            OcrEngineLoader.downloadAndInstall(context, canceled, progress)
        }
        OrtEngine.cancelDownload = { OcrEngineLoader.cancelActiveDownload() }
        OrtEngine.remove = { context -> OcrEngineLoader.remove(context) }
        val ocr = OcrOnDeviceCore(host.appContext) { event -> OcrBridge.emit?.invoke(event) }
        ocr.onNeedPick = { source, _ -> OcrBridge.requestPick?.invoke(source) }
        OcrBridge.call = { method, body -> ocr.rpc(method, body) }
        OcrBridge.onPicked = { uri -> ocr.onPickedImage(uri) }
        val detect = DetectOnDeviceCore(host.appContext) { event -> DetectBridge.emit?.invoke(event) }
        detect.onNeedPick = { source, _ -> DetectBridge.requestPick?.invoke(source) }
        DetectBridge.call = { method, body -> detect.rpc(method, body) }
        DetectBridge.onPicked = { uri -> detect.onPickedImage(uri) }
        PluginRegistry.register(FnPlugin("ondevice-engine-ort") { method, body ->
            when {
                method.startsWith("ocr/") -> ocr.rpc(method.removePrefix("ocr/"), body)
                method.startsWith("detect/") -> detect.rpc(method.removePrefix("detect/"), body)
                else ->
                    JSONObject()
                        .put("ok", false)
                        .put("status", 400)
                        .put("body", JSONObject().put("error", "未知方法：$method"))
                        .toString()
            }
        })
    }
}
