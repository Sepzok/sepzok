package app.sepzok.runtime.ondevice

import android.content.ContentProvider
import android.content.ContentValues
import android.database.Cursor
import android.database.MatrixCursor
import android.net.Uri
import android.os.ParcelFileDescriptor
import app.sepzok.plugin.ChatEngine
import app.sepzok.plugin.ImageEngine
import app.sepzok.plugin.SpeechEngine
import app.sepzok.plugin.ToolModelBridge
import java.io.FileNotFoundException

/**
 * Read-only catalog + files for packed player APKs. Registered only on the
 * full flavor so the player package does not claim this authority.
 */
class OnDeviceShareProvider : ContentProvider() {
    override fun onCreate(): Boolean = true

    override fun query(
        uri: Uri,
        projection: Array<out String>?,
        selection: String?,
        selectionArgs: Array<out String>?,
        sortOrder: String?,
    ): Cursor {
        enforceCaller()
        val segs = uri.pathSegments
        if (segs.size != 1 || segs[0] != "catalog") {
            throw IllegalArgumentException("unsupported uri")
        }
        val ctx = context ?: throw IllegalStateException("no context")
        val cursor = MatrixCursor(OnDeviceShareContract.CATALOG_COLUMNS)
        val specs = mutableListOf<OnDevicePackSpec>()
        ImageEngine.pack?.invoke()?.let { specs.add(it.toOnDevicePackSpec()) }
        SpeechEngine.pack?.invoke()?.let { specs.add(it.toOnDevicePackSpec()) }
        ChatEngine.pack?.invoke()?.let { specs.add(it.toOnDevicePackSpec()) }
        ToolModelBridge.pack?.invoke()?.let { specs.add(it.toOnDevicePackSpec()) }
        specs.add(
            OnDeviceShareContract.childTreeSpec(
                OnDeviceShareContract.KIND_SPEECH,
                "speech-packs",
            ),
        )
        specs.add(
            OnDeviceShareContract.childTreeSpec(
                OnDeviceShareContract.KIND_LLM,
                "ondevice-models",
            ),
        )
        for (entry in OnDeviceShareContract.listCatalog(ctx.filesDir, specs)) {
            cursor.addRow(arrayOf(entry.kind, entry.id, entry.relPath, entry.bytes))
        }
        return cursor
    }

    override fun getType(uri: Uri): String? {
        val segs = uri.pathSegments
        return if (segs.size == 1 && segs[0] == "catalog") {
            "vnd.android.cursor.dir/vnd.pocket.ondevice"
        } else {
            null
        }
    }

    override fun insert(uri: Uri, values: ContentValues?): Uri? {
        throw UnsupportedOperationException()
    }

    override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?): Int {
        throw UnsupportedOperationException()
    }

    override fun update(
        uri: Uri,
        values: ContentValues?,
        selection: String?,
        selectionArgs: Array<out String>?,
    ): Int {
        throw UnsupportedOperationException()
    }

    override fun openFile(uri: Uri, mode: String): ParcelFileDescriptor {
        enforceCaller()
        if (mode != "r") throw SecurityException("read only")
        val rel =
            OnDeviceShareContract.relPathFromFileUriPath(uri.path)
                ?: throw FileNotFoundException()
        val ctx = context ?: throw FileNotFoundException()
        val file =
            OnDeviceShareContract.resolveSharedFile(ctx.filesDir, rel)
                ?: throw FileNotFoundException()
        return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
    }

    private fun enforceCaller() {
        if (!OnDeviceShareContract.isAllowedCallerPackage(callingPackage)) {
            throw SecurityException("forbidden")
        }
    }
}
