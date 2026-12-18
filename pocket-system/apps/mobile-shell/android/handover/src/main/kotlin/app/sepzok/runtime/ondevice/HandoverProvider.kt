package app.sepzok.runtime.ondevice

import android.content.ContentProvider
import android.content.ContentValues
import android.database.Cursor
import android.database.MatrixCursor
import android.net.Uri
import android.os.ParcelFileDescriptor
import java.io.FileNotFoundException

/**
 * Read-only gzip for the new full package. Registered as
 * `${applicationId}.handover` on full/dev so the new id never claims the old
 * authority.
 */
class HandoverProvider : ContentProvider() {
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
        if (segs.size != 1 || segs[0] != "meta") {
            throw IllegalArgumentException("unsupported uri")
        }
        val ctx = context ?: throw IllegalStateException("no context")
        val file = IdHandoverContract.resolveOutgoingFile(ctx.filesDir)
        val cursor = MatrixCursor(arrayOf("bytes", "ready"))
        cursor.addRow(arrayOf(file?.length() ?: 0L, if (file != null) 1 else 0))
        return cursor
    }

    override fun getType(uri: Uri): String? {
        val segs = uri.pathSegments
        return when {
            segs.size == 1 && segs[0] == "meta" -> "vnd.android.cursor.item/vnd.sepzok.handover"
            segs.size == 1 && segs[0] == "file" -> "application/gzip"
            else -> null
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
        val segs = uri.pathSegments
        if (segs.size != 1 || segs[0] != "file") {
            throw FileNotFoundException()
        }
        val ctx = context ?: throw FileNotFoundException()
        val file =
            IdHandoverContract.resolveOutgoingFile(ctx.filesDir)
                ?: throw FileNotFoundException()
        return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
    }

    private fun enforceCaller() {
        val ctx = context ?: throw SecurityException("forbidden")
        val caller = callingPackage
        if (!IdHandoverContract.isAllowedHandoverCaller(ctx.packageName, caller)) {
            throw SecurityException("forbidden")
        }
        val hostCerts = OnDeviceHostTrust.signingCertSha256(ctx, ctx.packageName)
        val callerCerts = OnDeviceHostTrust.signingCertSha256(ctx, caller.orEmpty())
        if (!OnDeviceHostTrust.certMatches(callerCerts, hostCerts)) {
            throw SecurityException("forbidden")
        }
    }
}
