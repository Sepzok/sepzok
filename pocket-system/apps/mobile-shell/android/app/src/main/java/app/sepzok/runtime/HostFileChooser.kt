package app.sepzok.runtime

import android.content.Intent
import android.net.Uri
import android.provider.MediaStore
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.FileProvider
import app.sepzok.plugin.HostPermissions
import java.io.File

/** WebView file input: photo picker, documents, or camera capture. */
internal object HostFileChooser {
    /**
     * WebView `<input type=file>` / capture:
     * - album (no capture): Photo Picker, else GET_CONTENT without camera extras
     * - capture: ACTION_IMAGE_CAPTURE + FileProvider only (sets the camera output URI)
     * Cancelling must call onReceiveValue(null).
     */
    fun open(
        activity: MainActivity,
        callback: ValueCallback<Array<Uri>>,
        params: WebChromeClient.FileChooserParams?,
    ) {
        // Cancel any prior chooser so the WebView is never stuck.
        activity.filePathCallback?.onReceiveValue(null)
        activity.filePathCallback = callback
        activity.cameraOutputUri = null
        activity.fileChooserExpectCamera = false

        val acceptTypes = params?.acceptTypes ?: emptyArray()
        // Explicit image/* only — do not treat empty/*/* as Photo Picker (breaks generic files).
        val wantsImages =
            acceptTypes.any {
                val t = it.trim()
                t.startsWith("image/") || t == "image/*"
            }
        val wantsCapture =
            params?.isCaptureEnabled == true ||
                acceptTypes.any { it.contains("capture", ignoreCase = true) }
        val allowMultiple =
            params?.mode == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE

        if (wantsCapture) {
            launchCameraCapture(activity, callback)
            return
        }

        if (wantsImages && ActivityResultContracts.PickVisualMedia.isPhotoPickerAvailable(activity)) {
            try {
                val request =
                    PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                if (allowMultiple) {
                    activity.pickMultipleVisualMediaLauncher.launch(request)
                } else {
                    activity.pickVisualMediaLauncher.launch(request)
                }
                return
            } catch (_: Exception) {
                // Fall through to GET_CONTENT.
            }
        }

        launchGetContentChooser(
            activity,
            isImage = wantsImages,
            allowMultiple = allowMultiple,
            callback = callback,
        )
    }

    private fun launchCameraCapture(activity: MainActivity, callback: ValueCallback<Array<Uri>>) {
        val startCamera = {
            val cameraIntent = buildCameraCaptureIntent(activity)
            if (cameraIntent == null) {
                activity.filePathCallback = null
                activity.fileChooserExpectCamera = false
                callback.onReceiveValue(null)
            } else {
                activity.fileChooserExpectCamera = true
                try {
                    activity.fileChooserLauncher.launch(cameraIntent)
                } catch (_: Exception) {
                    activity.cameraOutputUri = null
                    activity.fileChooserExpectCamera = false
                    activity.filePathCallback = null
                    callback.onReceiveValue(null)
                }
            }
        }
        val missing = HostPermissions.missingRuntime(activity.hostActivitySession, HostPermissions.Group.CAMERA)
        if (missing.isNotEmpty()) {
            activity.requestRuntimePermissions(missing) { _ ->
                if (!HostPermissions.isGroupGranted(activity.hostActivitySession, HostPermissions.Group.CAMERA)) {
                    activity.filePathCallback = null
                    activity.fileChooserExpectCamera = false
                    activity.cameraOutputUri = null
                    callback.onReceiveValue(null)
                } else {
                    startCamera()
                }
            }
            return
        }
        startCamera()
    }

    private fun launchGetContentChooser(
        activity: MainActivity,
        isImage: Boolean,
        allowMultiple: Boolean,
        callback: ValueCallback<Array<Uri>>,
    ) {
        try {
            val album =
                Intent(Intent.ACTION_GET_CONTENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = if (isImage) "image/*" else "*/*"
                    putExtra(Intent.EXTRA_ALLOW_MULTIPLE, allowMultiple)
                }
            // Never attach camera EXTRA_INITIAL_INTENTS — that used to set activity.cameraOutputUri
            // and mis-deliver an empty capture file when OEM parseResult returned empty.
            activity.fileChooserLauncher.launch(
                Intent.createChooser(album, activity.getString(android.R.string.ok)),
            )
        } catch (_: Exception) {
            activity.filePathCallback = null
            callback.onReceiveValue(null)
        }
    }

    private fun buildCameraCaptureIntent(activity: MainActivity): Intent? {
        return try {
            val dir = File(activity.cacheDir, "camera").apply { mkdirs() }
            val photo = File(dir, "capture_${System.currentTimeMillis()}.jpg")
            val uri =
                FileProvider.getUriForFile(
                    activity,
                    "${activity.applicationContext.packageName}.fileprovider",
                    photo,
                )
            activity.cameraOutputUri = uri
            Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
                putExtra(MediaStore.EXTRA_OUTPUT, uri)
                addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
        } catch (_: Exception) {
            activity.cameraOutputUri = null
            null
        }
    }
}
