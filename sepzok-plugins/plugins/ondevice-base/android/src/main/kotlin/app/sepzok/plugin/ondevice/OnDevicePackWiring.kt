package app.sepzok.plugin.ondevice

import app.sepzok.plugin.AssetKitBridge
import app.sepzok.plugin.AssetKitDownload
import app.sepzok.plugin.AssetKitPackException
import app.sepzok.plugin.AssetKitPackSpec
import app.sepzok.plugin.ChatEngine
import app.sepzok.plugin.ImageEngine
import app.sepzok.plugin.ImagePackInstall
import app.sepzok.plugin.LlmHost
import app.sepzok.plugin.LlmPackInstall
import app.sepzok.plugin.ModelPackBridge
import app.sepzok.plugin.OnDevicePackHostGate
import app.sepzok.plugin.SpeechEngine
import app.sepzok.plugin.SpeechPackInstall
import app.sepzok.plugin.ToolEngineDownload
import app.sepzok.plugin.ToolModelBridge
import app.sepzok.runtime.image.ImageOnDeviceException
import app.sepzok.runtime.llm.LlmOnDeviceException
import app.sepzok.runtime.ondevice.OnDevicePackException
import app.sepzok.runtime.ondevice.OnDevicePackFile
import app.sepzok.runtime.ondevice.OnDevicePackHosts
import app.sepzok.runtime.ondevice.OnDevicePackInstaller
import app.sepzok.runtime.ondevice.OnDevicePackLayout
import app.sepzok.runtime.ondevice.OnDevicePackSpec
import app.sepzok.runtime.ondevice.OnDeviceShareContract
import app.sepzok.runtime.ondevice.OnDeviceShareImport
import app.sepzok.runtime.ondevice.toOnDevicePackSpec

/** Installs pack lambdas that the application must not name. */
object OnDevicePackWiring {
    fun install() {
        OnDeviceShareContract.isPackInstalled = { filesDir, spec ->
            OnDevicePackInstaller.isInstalled(filesDir, spec)
        }
        installSpeech()
        installLlm()
        installImage()
        installAssetKits()
        installModels()
        installToolEngines()
    }

    private fun installSpeech() {
        SpeechPackInstall.tryImport = { ctx, spec, onProgress ->
            OnDevicePackInstaller.tryImport(ctx, spec, onProgress)
        }
        SpeechPackInstall.download = { filesDir, spec, canceled, onProgress ->
            OnDevicePackInstaller.downloadAndInstall(filesDir, spec, canceled, onProgress)
        }
        SpeechPackInstall.cancel = { packId -> OnDevicePackInstaller.cancel(packId) }
        SpeechPackInstall.cancelAll = { OnDevicePackInstaller.cancelAll() }
        SpeechPackInstall.tryImportFirst = { ctx, prefix ->
            OnDeviceShareImport.tryImportFirstSpeechPack(ctx, prefix)
        }
    }

    private fun installLlm() {
        OnDevicePackHostGate.allowed = { OnDevicePackHosts.ALLOWED }
        OnDevicePackHostGate.allowedUrl = { url -> OnDevicePackHosts.isAllowedUrl(url) }
        LlmHost.sha256Hex = { file -> OnDevicePackInstaller.sha256Hex(file) }
        LlmHost.verifySha256 = { file, expected -> OnDevicePackInstaller.verifySha256(file, expected) }
        LlmPackInstall.tryImport = { ctx, spec, onProgress ->
            OnDevicePackInstaller.tryImport(ctx, spec, onProgress)
        }
        LlmPackInstall.download = { filesDir, spec, canceled, onProgress ->
            OnDevicePackInstaller.downloadAndInstall(filesDir, spec, canceled, onProgress)
        }
        LlmPackInstall.cancel = { packId -> OnDevicePackInstaller.cancel(packId) }
        LlmPackInstall.cancelAll = { OnDevicePackInstaller.cancelAll() }
        LlmPackInstall.openWeight = { ctx, id, fileName, sha ->
            OnDeviceShareImport.tryOpenLlmWeight(ctx, id, fileName, sha)
        }
    }

    private fun installImage() {
        ImagePackInstall.download = { filesDir, spec, canceled, onProgress ->
            try {
                OnDevicePackInstaller.downloadAndInstall(filesDir, spec, canceled, onProgress)
            } catch (e: OnDevicePackException) {
                throw ImageOnDeviceException(e.status, e.message ?: "准备失败，请重试。", e.code)
            }
        }
        ImagePackInstall.cancel = { packId -> OnDevicePackInstaller.cancel(packId) }
        ImagePackInstall.cancelAll = { OnDevicePackInstaller.cancelAll() }
    }

    private fun installAssetKits() {
        AssetKitBridge.isInstalled = { filesDir, spec ->
            OnDevicePackInstaller.isInstalled(filesDir, spec.toInstallerSpec())
        }
        AssetKitBridge.download =
            AssetKitDownload { filesDir, spec, isCanceled, onProgress ->
                try {
                    OnDevicePackInstaller.downloadAndInstall(
                        filesDir,
                        spec.toInstallerSpec(),
                        isCanceled,
                        onProgress,
                    )
                } catch (e: OnDevicePackException) {
                    throw AssetKitPackException(e.status, e.message ?: "立体游戏素材失败", e.code)
                }
            }
        AssetKitBridge.cancel = { packId -> OnDevicePackInstaller.cancel(packId) }
        AssetKitBridge.remove = { filesDir, spec ->
            try {
                OnDevicePackInstaller.remove(filesDir, spec.toInstallerSpec())
            } catch (e: OnDevicePackException) {
                throw AssetKitPackException(e.status, e.message ?: "立体游戏素材失败", e.code)
            }
        }
    }

    private fun installModels() {
        ModelPackBridge.installed = { filesDir, spec ->
            OnDevicePackInstaller.isInstalled(filesDir, spec)
        }
        ModelPackBridge.download = { filesDir, spec, canceled, progress ->
            OnDevicePackInstaller.downloadAndInstall(filesDir, spec, canceled, progress)
        }
        ModelPackBridge.cancelPack = { packId -> OnDevicePackInstaller.cancel(packId) }
        ModelPackBridge.cancelAllPacks = { OnDevicePackInstaller.cancelAll() }
        ModelPackBridge.removePack = { filesDir, spec ->
            OnDevicePackInstaller.remove(filesDir, spec)
        }
    }

    private fun installToolEngines() {
        ToolModelBridge.downloadPack =
            ToolEngineDownload { filesDir, pack, isCanceled, onProgress ->
                try {
                    OnDevicePackInstaller.downloadAndInstall(
                        filesDir,
                        pack.toOnDevicePackSpec(),
                        isCanceled,
                        onProgress,
                    )
                } catch (e: OnDevicePackException) {
                    throw LlmOnDeviceException(
                        e.status,
                        e.message ?: "引擎下载失败，请再试。",
                        e.code,
                    )
                }
            }
        ToolModelBridge.cancelPack = { packId -> OnDevicePackInstaller.cancel(packId) }
        ToolModelBridge.removePack = { filesDir, pack ->
            OnDevicePackInstaller.remove(filesDir, pack.toOnDevicePackSpec())
        }
        ToolModelBridge.tryImportPack = { context, onProgress ->
            val pack = ToolModelBridge.pack?.invoke()
            if (pack == null) false else OnDevicePackInstaller.tryImport(context, pack.toOnDevicePackSpec(), onProgress)
        }
        ChatEngine.tryImportPack = { context, onProgress ->
            val pack = ChatEngine.pack?.invoke()
            if (pack == null) false else OnDevicePackInstaller.tryImport(context, pack.toOnDevicePackSpec(), onProgress)
        }
        SpeechEngine.tryImportPack = { context, onProgress ->
            val pack = SpeechEngine.pack?.invoke()
            if (pack == null) false else OnDevicePackInstaller.tryImport(context, pack.toOnDevicePackSpec(), onProgress)
        }
        ImageEngine.tryImportPack = { context, onProgress ->
            val pack = ImageEngine.pack?.invoke()
            if (pack == null) false else OnDevicePackInstaller.tryImport(context, pack.toOnDevicePackSpec(), onProgress)
        }
    }
}

private fun AssetKitPackSpec.toInstallerSpec(): OnDevicePackSpec =
    OnDevicePackSpec(
        id = id,
        layout = OnDevicePackLayout.FILES,
        installRelDir = installRelDir,
        files =
            files.map { file ->
                OnDevicePackFile(
                    path = file.path,
                    urls = listOf(file.url),
                    sha256 = file.sha256,
                    sizeBytes = file.sizeBytes,
                )
            },
        bytes = bytes,
        minAvailMb = minAvailMb,
        shareKind = null,
        markerText = markerText,
    )
