package app.sepzok.runtime

import android.content.ContentProvider
import android.content.ContentValues
import android.database.Cursor
import android.net.Uri
import app.sepzok.plugin.OfficialHostPolicy
import app.sepzok.runtime.ondevice.IdHandoverContract

/**
 * Runs before other providers so channel pairings and host suffixes are installed
 * before handover or download checks.
 */
class ChannelBoot : ContentProvider() {
    override fun onCreate(): Boolean {
        val suffixes =
            BuildConfig.OFFICIAL_HOST_SUFFIXES
                .split(',')
                .map { it.trim() }
                .filter { it.isNotEmpty() }
        OfficialHostPolicy.install(suffixes, BuildConfig.OFFICIAL_HOST_REFUSE_PROFILE)
        val pairings =
            BuildConfig.HANDOVER_PAIRINGS
                .split('|')
                .mapNotNull { row ->
                    val parts = row.split('>')
                    if (parts.size != 2) return@mapNotNull null
                    val legacy = parts[0].trim()
                    val current = parts[1].trim()
                    if (legacy.isEmpty() || current.isEmpty()) null else legacy to current
                }
        IdHandoverContract.install(pairings)
        return true
    }

    override fun query(
        uri: Uri,
        projection: Array<out String>?,
        selection: String?,
        selectionArgs: Array<out String>?,
        sortOrder: String?,
    ): Cursor? = null

    override fun getType(uri: Uri): String? = null

    override fun insert(uri: Uri, values: ContentValues?): Uri? = null

    override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?): Int = 0

    override fun update(
        uri: Uri,
        values: ContentValues?,
        selection: String?,
        selectionArgs: Array<out String>?,
    ): Int = 0
}
