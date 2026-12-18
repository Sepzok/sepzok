package app.sepzok.runtime.studio

import app.sepzok.plugin.OpenAppStoreBridge

object OpenAppStoreHost {
    fun install() {
        OpenAppStoreBridge.listRecords = StudioOpenAppStorage::listAllOpenAppStorageRecords
        OpenAppStoreBridge.applyRecords = StudioOpenAppStorage::applyOpenAppStorageRecords
        OpenAppStoreBridge.setKey = StudioOpenAppStorage::setOpenAppStorageKey
        OpenAppStoreBridge.importPackage = StudioOpenAppStorage::importOpenAppPackageJson
        OpenAppStoreBridge.exportPackage = StudioOpenAppStorage::exportOpenAppPackageJson
        OpenAppStoreBridge.catalog = { filesDir ->
            StudioOpenAppStorage.listCatalogApps(filesDir).map { row ->
                OpenAppStoreBridge.CatalogAppRow(
                    row.packageKey,
                    row.name,
                    row.icon,
                    row.actions,
                    row.ports,
                )
            }
        }
        OpenAppStoreBridge.hasAction = StudioOpenAppStorage::hasDeclaredActionOrPort
        OpenAppStoreBridge.grantLinked = StudioOpenAppStorage::grantLinkedStorage
    }
}
