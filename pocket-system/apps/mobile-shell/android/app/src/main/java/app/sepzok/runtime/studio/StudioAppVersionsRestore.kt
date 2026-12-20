package app.sepzok.runtime.studio
import app.sepzok.runtime.studio.StudioAppVersions

import java.io.File

/** Version capture / restore entry points, split from StudioAppVersions.kt. */

fun StudioAppVersions.restoreVersion(
    lookup: StudioHistoryLookup,
    workspace: StudioWorkspace,
    versionIdRaw: String,
    migrator: StudioAppVersions.StorageMigrator? = null,
): String {
    if (!shouldCapture(lookup.appId)) throw IllegalStateException("当前应用不能换回以前的版本")
    val versionId = StudioOpenAppStorage.sanitizeVersionId(versionIdRaw) ?: throw IllegalStateException("需要 versionId（来自 list_app_versions）")
    val record = StudioOpenAppStorage.readRecord(lookup, versionId) ?: throw IllegalStateException("找不到这个版本")
    val files = StudioOpenAppStorage.filesFrom(record)
    if (files.isEmpty()) throw IllegalStateException("找不到这个版本")
    val live = readStorage(lookup)
    val previous = StudioAppDisk.readAllAppFiles(lookup.filesDir, lookup.appId)
    if (previous.containsKey(StudioAppDb.DB_SCHEMA_FILE) || files.containsKey(StudioAppDb.DB_SCHEMA_FILE))
        checkRecordHistory(lookup, files)
    val settings = record.optJSONObject("recordSettings") ?: recordSettings(lookup).apply {
        remove("recordContractVersion")
    }.takeIf { workspace.recordContractVersion != null || readMetaJson(lookup)?.has("recordContractVersion") == true }
    require(settings == null || !settings.has("recordContractVersion") || settings.optInt("recordContractVersion") == 1) { "请先更新应用" }
    if (previous.isNotEmpty()) {
        capturePrevious(
            lookup,
            previous,
            files,
            live,
            entry = workspace.entry,
            createPlan = parseJsonObject(workspace.createPlanJson) ?: readMetaObject(lookup, "createPlan"),
            appSpec = parseJsonObject(workspace.appSpecJson) ?: readMetaObject(lookup, "appSpec"),
        )
    }
    val storageToApply =
        if (record.has("appStorage") && record.optJSONObject("appStorage") != null) {
            StudioOpenAppStorage.cloneBag(record.getJSONObject("appStorage"))
        } else {
            val from = readStoredSchema(live)
            val target = record.optInt("dataSchema", 1)
            val scriptFiles = if (target > from) files else workspace.allFiles().ifEmpty { previous }
            applyToward(scriptFiles, live, target, lookup, migrator)
        }
    val restoredFiles = LinkedHashMap(files)
    val createPlan = restoreCreatePlan(record, restoredFiles)
    val appSpec = restoreAppSpec(record, restoredFiles)
    if (createPlan != null) {
        restoredFiles[StudioPlanFiles.runPath(StudioCreatePlan.edition(createPlan))] =
            StudioPlanFiles.serializeTaskPlan(createPlan)
    }
    if (appSpec != null) {
        restoredFiles[StudioPlanFiles.SPEC_PATH] = StudioPlanFiles.serializeSpec(appSpec)
    }
    StudioAppDisk.writeAllAppFiles(lookup.filesDir, lookup.appId, restoredFiles)
    writeStorage(lookup, storageToApply)
    val entry = record.optString("entry").ifBlank { workspace.entry }
    writeRestorePointSidecar(lookup, previous.ifEmpty { workspace.allFiles() }, workspace.entry, live)
    patchAppMeta(
        lookup,
        entry,
        record.optString("packageVersion"),
        createPlan = createPlan,
        appSpec = appSpec,
        writeDocs = true,
        settings = settings,
    )
    if (settings != null) {
        workspace.recordDeclaration = settings.optString("recordDeclaration").takeIf { it.isNotEmpty() }
        workspace.recordContractVersion = settings.optInt("recordContractVersion").takeIf { it == 1 }
        workspace.requestedCapabilitiesJson = settings.optJSONArray("requestedCapabilities")?.toString()
    }
    workspace.replaceAllFiles(restoredFiles)
    if (entry.isNotEmpty()) workspace.entry = entry
    workspace.createPlanJson = createPlan?.toString()
    workspace.appSpecJson = appSpec?.toString()
    workspace.mutatedThisRun = true
    return "已换回 $versionId"
}

fun StudioAppVersions.captureOnPersist(
    filesDir: File,
    appId: String,
    patch: Map<String, String>,
    deleted: List<String>,
) {
    if (!shouldCapture(appId)) return
    val previous = StudioAppDisk.readAllAppFiles(filesDir, appId)
    if (previous.isEmpty()) return
    val next = LinkedHashMap(previous)
    for ((path, body) in patch) next[path] = body
    for (path in deleted) next.remove(path)
    val lookup = StudioHistoryLookup(filesDir, appId)
    capturePrevious(lookup, previous, next, readStorage(lookup))
}
