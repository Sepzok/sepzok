package app.sepzok.plugin

import app.sepzok.runtime.studio.OpenAppStorageRecords
import java.io.File
import org.json.JSONObject

/**
 * Light-app storage the replica plugin calls.
 * The application installs the hooks at startup. A missing hook is an error.
 */
object OpenAppStoreBridge {
    data class CatalogAppRow(
        val packageKey: String,
        val name: String,
        val icon: JSONObject? = null,
        val actions: List<String> = emptyList(),
        val ports: List<String> = emptyList(),
    )

    var listRecords: ((File) -> List<OpenAppStorageRecords.Record>)? = null
    var applyRecords: ((File, List<OpenAppStorageRecords.Record>) -> Int)? = null
    var setKey: ((File, String, String, String, String) -> Boolean)? = null
    var importPackage: ((File, String) -> String?)? = null
    var exportPackage: ((File, String, Boolean) -> String?)? = null
    var catalog: ((File) -> List<CatalogAppRow>)? = null
    var hasAction: ((File, String, String) -> Boolean)? = null
    var grantLinked: ((File, String) -> Unit)? = null

    private fun missing(): Nothing = throw IllegalStateException("轻应用存储未接入")

    fun listAllOpenAppStorageRecords(filesDir: File): List<OpenAppStorageRecords.Record> {
        val hook = listRecords ?: missing()
        return hook(filesDir)
    }

    fun applyOpenAppStorageRecords(
        filesDir: File,
        remote: List<OpenAppStorageRecords.Record>,
    ): Int {
        val hook = applyRecords ?: missing()
        return hook(filesDir, remote)
    }

    fun setOpenAppStorageKey(
        filesDir: File,
        packageKey: String,
        key: String,
        value: String,
        sync: String,
    ): Boolean {
        val hook = setKey ?: missing()
        return hook(filesDir, packageKey, key, value, sync)
    }

    fun importOpenAppPackageJson(filesDir: File, packJson: String): String? {
        val hook = importPackage ?: missing()
        return hook(filesDir, packJson)
    }

    fun exportOpenAppPackageJson(
        filesDir: File,
        packageKey: String,
        includeLinkedStorage: Boolean,
    ): String? {
        val hook = exportPackage ?: missing()
        return hook(filesDir, packageKey, includeLinkedStorage)
    }

    fun listCatalogApps(filesDir: File): List<CatalogAppRow> {
        val hook = catalog ?: missing()
        return hook(filesDir)
    }

    fun hasDeclaredActionOrPort(
        filesDir: File,
        packageKey: String,
        actionOrPortId: String,
    ): Boolean {
        val hook = hasAction ?: missing()
        return hook(filesDir, packageKey, actionOrPortId)
    }

    fun grantLinkedStorage(filesDir: File, packageKey: String) {
        val hook = grantLinked ?: missing()
        hook(filesDir, packageKey)
    }
}
