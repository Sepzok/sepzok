plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Repo root: media/ (android → mobile-shell → apps → media)
val pocketRepoRoot = rootProject.layout.projectDirectory.dir("../../..")
// llama / Needle engines are runtime downloads. The APK never ships those libraries.
// POCKET_LLM_FROM_SOURCE only rebuilds the .so locally for packing.
val pocketLlmFromSource = System.getenv("POCKET_LLM_FROM_SOURCE") == "1"

@Suppress("UNCHECKED_CAST")
fun channelDocument(): Map<String, Any?> {
    val raw = gradle.extensions.extraProperties.get("pocketChannelBuild") as? Map<*, *>
        ?: error("missing channel build config — run node packages/plugin-tools/write-android-modules.mjs")
    return raw as Map<String, Any?>
}

// Community manifests do not include the preview distribution.
val hasPreviewDistribution = (channelDocument()["distributions"] as? Map<*, *>)?.containsKey("dev") == true

@Suppress("UNCHECKED_CAST")
fun distRow(distribution: String): Map<String, Any?> {
    val rows = channelDocument()["distributions"] as? Map<*, *>
        ?: error("channel build config has no distributions")
    val row = rows[distribution] as? Map<*, *>
        ?: error("channel build config has no $distribution distribution")
    return row as Map<String, Any?>
}

/** Flavor overlay. Asset merge stays keyed by distribution name. */
fun channelBuildFor(distribution: String): Map<String, Any?> = distRow(distribution)

fun channelBuildStrings(distribution: String, key: String): List<String> {
    val raw = channelBuildFor(distribution)[key] as? List<*> ?: return emptyList()
    return raw.map { it.toString() }
}

fun applicationIdFor(distribution: String): String {
    val id = distRow(distribution)["applicationId"]?.toString()?.trim().orEmpty()
    check(id.isNotEmpty()) { "$distribution distribution has no applicationId" }
    return id
}

@Suppress("UNCHECKED_CAST")
fun devDebugRow(): Map<String, Any?> {
    val nested = distRow("dev")["devDebug"] as? Map<*, *>
        ?: error("dev distribution has no devDebug — run node packages/plugin-tools/write-android-modules.mjs")
    return nested as Map<String, Any?>
}

fun devDebugApplicationId(): String {
    val id = devDebugRow()["applicationId"]?.toString()?.trim().orEmpty()
    check(id.isNotEmpty()) { "devDebug has no applicationId" }
    return id
}

fun devDebugVersionSuffix(): String {
    val suffix = devDebugRow()["versionSuffix"]?.toString()?.trim().orEmpty()
    check(suffix.isNotEmpty()) { "devDebug has no versionSuffix" }
    return suffix
}

fun devDebugProfileId(): String {
    val id = devDebugRow()["profileId"]?.toString()?.trim().orEmpty()
    check(id.isNotEmpty()) { "devDebug has no profileId" }
    return id
}

fun regionKey(): String {
    val region = channelDocument()["region"]?.toString()?.trim().orEmpty()
    check(region.isNotEmpty()) { "channel build config has no region" }
    return region
}

/** Preview glyph recolour palette from the dev distribution. Plate stays product #EFF6FF. */
fun launcherGlyph(): Map<String, String> {
    val raw = distRow("dev")["launcherGlyph"] as? Map<*, *>
        ?: error("dev distribution has no launcherGlyph")
    return raw.entries.associate { it.key.toString() to it.value.toString() }
}

fun versionSuffixFor(distribution: String): String {
    val base = distRow(distribution)["versionSuffix"]?.toString()?.trim().orEmpty()
    return if (distribution == "dev") "$base${pocketPreviewBuild()}" else base
}

/** Build counter for preview packages: distinct versionCode per upload on the stage channel. */
fun pocketPreviewBuild(): Int {
    val fromProp = (findProperty("pocket.previewBuild") as String?)?.trim().orEmpty()
    val raw = fromProp.ifEmpty { System.getenv("POCKET_PREVIEW_BUILD")?.trim().orEmpty() }
    if (raw.isEmpty()) return 0
    val n = raw.toIntOrNull()
    check(n != null && n in 0..999) { "pocket.previewBuild must be 0..999 (got $raw)" }
    return n
}

fun updateUrlFor(distribution: String): String {
    val row = distRow(distribution)
    if (row["updateUrlEmpty"] == true) return ""
    val prefix = row["updatePrefix"]?.toString()?.trim()?.trim('/')?.orEmpty() ?: ""
    if (prefix.isEmpty()) {
        if (distribution == "dev") error("dev distribution has no updatePrefix")
        return ""
    }
    val manifestEnv = row["manifestUrlEnv"]?.toString()?.trim().orEmpty()
    if (distribution != "dev" && manifestEnv.isNotEmpty() && row["ignoreManifestUrlEnv"] != true) {
        val fromEnv = System.getenv(manifestEnv)?.trim().orEmpty()
        if (fromEnv.isNotEmpty()) return fromEnv
    }
    var host = row["bakedHost"]?.toString()?.trim().orEmpty()
    val hostEnv = row["updateHostEnv"]?.toString()?.trim().orEmpty()
    if (hostEnv.isNotEmpty()) {
        val named = System.getenv(hostEnv)?.trim().orEmpty()
        if (named.isNotEmpty()) host = named
    }
    check(host.isNotEmpty()) { "$distribution distribution has no update host" }
    return "${host.trimEnd('/')}/$prefix/latest.json"
}

fun escapeBuildConfigString(value: String): String =
    value.replace("\\", "\\\\").replace("\"", "\\\"")

fun capsJson(distribution: String): String {
    val caps = distRow(distribution)["capabilities"] as? Map<*, *>
        ?: error("$distribution distribution has no capabilities")
    return groovy.json.JsonOutput.toJson(caps)
}

fun commercialCapKeysJson(distribution: String): String {
    val map =
        distRow(distribution)["commercialCapabilityKeys"] as? Map<*, *>
            ?: emptyMap<String, String>()
    return groovy.json.JsonOutput.toJson(map)
}

fun profileIdFor(distribution: String): String {
    val id = distRow(distribution)["profileId"]?.toString()?.trim().orEmpty()
    check(id.isNotEmpty()) { "$distribution distribution has no profileId" }
    return id
}

fun legalPackFor(distribution: String): String {
    val pack = distRow(distribution)["legalPack"]?.toString()?.trim().orEmpty()
    check(pack.isNotEmpty()) { "$distribution distribution has no legalPack" }
    return pack
}

fun quotedList(distribution: String, key: String): String {
    val raw = distRow(distribution)[key] as? List<*> ?: emptyList<Any>()
    return "\"${escapeBuildConfigString(raw.joinToString(",") { it.toString() })}\""
}

fun quotedDoc(key: String): String =
    "\"${escapeBuildConfigString(channelDocument()[key]?.toString() ?: "")}\""

fun handoverPairingField(): String {
    val raw = channelDocument()["handoverPairings"] as? List<*> ?: emptyList<Any>()
    val text = raw.mapNotNull { it as? Map<*, *> }.joinToString("|") { row ->
        val legacy = row["legacy"]?.toString().orEmpty()
        val current = row["current"]?.toString().orEmpty()
        "$legacy>$current"
    }
    return "\"${escapeBuildConfigString(text)}\""
}

data class AndroidPluginModule(val id: String, val register: String)

/** Local installs set this to drop a channel plugin without editing the channel list. */
fun omittedPluginIds(): Set<String> =
    System.getenv("POCKET_OMIT_PLUGINS")
        ?.split(',')
        ?.map { it.trim() }
        ?.filter { it.isNotEmpty() }
        ?.toSet()
        ?: emptySet()

@Suppress("UNCHECKED_CAST")
fun pluginRows(): Map<String, Map<String, Any?>> {
    val raw = channelDocument()["plugins"] as? Map<*, *> ?: emptyMap<String, Any?>()
    return raw.entries.associate { it.key.toString() to (it.value as Map<String, Any?>) }
}

fun androidPluginModules(profileId: String): List<AndroidPluginModule> {
    val omitted = omittedPluginIds()
    val selected = mutableListOf<AndroidPluginModule>()
    for ((id, row) in pluginRows()) {
        val channels = (row["channels"] as? List<*>)?.map { it.toString() } ?: emptyList()
        if (profileId !in channels) continue
        if (id in omitted) {
            logger.lifecycle("POCKET_OMIT_PLUGINS removed $id from $profileId")
            continue
        }
        val register = row["register"]?.toString()?.trim().orEmpty()
        check(register.isNotEmpty()) { "plugin module $id has no register call" }
        selected.add(AndroidPluginModule(id, register))
    }
    return selected
}

fun adsOmitted(distribution: String): Boolean {
    val profileId = profileIdFor(distribution)
    val omitted = omittedPluginIds()
    if (omitted.isEmpty()) return false
    for ((id, row) in pluginRows()) {
        if (id !in omitted || row["adsNetwork"] != true) continue
        val channels = (row["channels"] as? List<*>)?.map { it.toString() } ?: emptyList()
        if (profileId in channels) return true
    }
    return false
}

fun installedPluginsDir(flavor: String): File {
    val profile = profileIdFor(flavor)
    val modules = androidPluginModules(profile)
    val root = layout.buildDirectory.dir("generated/plugin-index/$flavor").get().asFile
    val pkg = File(root, "app/sepzok/runtime/plugins")
    pkg.mkdirs()
    val calls = modules.joinToString("\n") { module -> "        ${module.register}" }
    val contractSources = channelDocument()["contractSources"] as? List<*> ?: emptyList<Any>()
    val prelude =
        if (contractSources.isNotEmpty()) "        app.sepzok.plugin.CommercialContracts.install()\n" else ""
    File(pkg, "InstalledPlugins.kt").writeText(
        """
        package app.sepzok.runtime.plugins

        import app.sepzok.plugin.HostContext

        /** Generated from the channel build config for $profile. Do not edit. */
        object InstalledPlugins {
            fun register(host: HostContext) {
        $prelude$calls
            }
        }
        """.trimIndent() + "\n",
    )
    return root
}

fun officialHostSuffixField(distribution: String): String {
    val row = distRow(distribution)
    val embedded = row["officialHostSuffixes"] as? List<*> ?: emptyList<Any>()
    check(embedded.isEmpty()) { "channel document must not list officialHostSuffixes" }
    val refuse = row["officialHostRefuseProfile"]?.toString()?.trim().orEmpty()
    if (refuse.isEmpty() || profileIdFor(distribution) != refuse) return "\"\""
    val root = System.getenv("SEPZOK_ASSEMBLY_ROOT")?.trim().orEmpty()
    if (root.isEmpty()) return "\"\""
    val file = File(root, "android/generated/official-host-suffixes.json")
    check(file.isFile) { "missing official host suffixes ${file.path}" }
    val parsed = groovy.json.JsonSlurper().parse(file) as Map<*, *>
    check(parsed["profileId"]?.toString() == refuse) {
        "official host suffix file is for ${parsed["profileId"]}"
    }
    val suffixes = parsed["suffixes"] as? List<*> ?: error("official host suffixes missing")
    return "\"${escapeBuildConfigString(suffixes.joinToString(",") { it.toString() })}\""
}

fun stageExtraManifest(flavor: String, index: Int, rel: String): String {
    val src = rootProject.file(rel)
    check(src.isFile) { "channel build extra manifest missing: $rel" }
    val dir = layout.buildDirectory.dir("generated/extra-manifests/$flavor").get().asFile
    dir.mkdirs()
    val dest = File(dir, "extra-$index.xml")
    dest.writeText(src.readText())
    return project.projectDir.toPath().relativize(dest.toPath()).toString()
}

val previewLauncherResDir =
    layout.buildDirectory.dir("generated/res/previewLauncher/${regionKey()}")

if (hasPreviewDistribution) tasks.register("generatePreviewLauncherRes") {
    group = "pocket"
    description =
        "Write preview launcher mipmaps: product plate kept, glyph recoloured (Ops palette)."
    val outDir = previewLauncherResDir
    val master = pocketRepoRoot.file("branding/host-icon-source.png").asFile
    val script = pocketRepoRoot.file("scripts/preview-launcher-glyph.py").asFile
    inputs.property("region", regionKey())
    inputs.property("glyph", launcherGlyph().toString())
    inputs.file(master)
    inputs.file(script)
    outputs.dir(outDir)
    doLast {
        val glyph = launcherGlyph()
        val palette =
            glyph.entries.joinToString(",", "{", "}") { "\"${it.key}\":\"${it.value}\"" }
        val root = outDir.get().asFile
        root.deleteRecursively()
        root.mkdirs()
        val proc =
            ProcessBuilder(
                "python3",
                script.absolutePath,
                "--master", master.absolutePath,
                "--plate", "#eff6ff",
                "--palette", palette,
                "--out-res", root.absolutePath,
            ).redirectErrorStream(true).start()
        val log = proc.inputStream.bufferedReader().readText()
        check(proc.waitFor() == 0) { "preview launcher glyph failed:\n$log" }
    }
}

tasks.register<Exec>("syncPocketWebAssets") {
    group = "pocket"
    description = "Build web SPA (android mode) and copy into app/src/full/assets"
    workingDir = pocketRepoRoot.asFile
    environment("VITE_CHANNEL_ID", profileIdFor("full"))
    val supabaseEnvFile = (findProperty("pocket.supabaseEnvFile") as String?)?.trim().orEmpty()
    if (supabaseEnvFile.isNotEmpty()) {
        environment("POCKET_CLOUD_SUPABASE_ENV", supabaseEnvFile)
    }
    commandLine("bash", "scripts/sync-mobile-shell-assets.sh")
    onlyIf {
        // CI workflow runs sync explicitly before Gradle; skip duplicate work.
        // A pack-template assemble must not also build the full SPA.
        val names = gradle.startParameter.taskNames
        val playerOnly =
            names.isNotEmpty() &&
                names.all { it.contains("Player", ignoreCase = true) }
        val storeOnly =
            names.isNotEmpty() &&
                names.all { it.contains("Store", ignoreCase = true) }
        System.getenv("CI") != "true" &&
            pocketRepoRoot.file("package.json").asFile.exists() &&
            !playerOnly &&
            !storeOnly &&
            System.getenv("POCKET_SKIP_FULL_WEB_SYNC") != "1"
    }
}

tasks.register<Exec>("syncPocketStoreWebAssets") {
    group = "pocket"
    description = "Build web SPA (store profile) and copy into app/src/store/assets"
    workingDir = pocketRepoRoot.asFile
    environment("ASSETS_KIND", "store")
    environment("VITE_CHANNEL_ID", profileIdFor("store"))
    val supabaseEnvFile = (findProperty("pocket.supabaseEnvFile") as String?)?.trim().orEmpty()
    if (supabaseEnvFile.isNotEmpty()) {
        environment("POCKET_CLOUD_SUPABASE_ENV", supabaseEnvFile)
    }
    commandLine("bash", "scripts/sync-mobile-shell-assets.sh")
    onlyIf {
        val storeProfile = profileIdFor("store")
        if (storeProfile.isEmpty()) return@onlyIf false
        val storeIndex = file("src/store/assets/index.html")
        val wantsStore =
            gradle.startParameter.taskNames.any { it.contains("Store", ignoreCase = true) }
        System.getenv("CI") != "true" &&
            pocketRepoRoot.file("package.json").asFile.exists() &&
            (wantsStore || !storeIndex.isFile) &&
            System.getenv("POCKET_SKIP_STORE_WEB_SYNC") != "1"
    }
}

tasks.register<Exec>("syncPocketPlayerWebAssets") {
    group = "pocket"
    description = "Build player SPA and copy into app/src/player/assets"
    workingDir = pocketRepoRoot.asFile
    val playerAssetsKind =
        System.getenv("ASSETS_KIND")?.takeIf { it == "player" } ?: "player"
    environment("ASSETS_KIND", playerAssetsKind)
    environment("VITE_CHANNEL_ID", profileIdFor("player"))
    commandLine("bash", "scripts/sync-mobile-shell-assets.sh")
    onlyIf {
        val playerTier = distRow("player")["tier"]?.toString() == "player"
        val playerIndex = file("src/player/assets/index.html")
        val wantsPlayer =
            gradle.startParameter.taskNames.any { it.contains("Player", ignoreCase = true) }
        System.getenv("CI") != "true" &&
            pocketRepoRoot.file("package.json").asFile.exists() &&
            playerTier &&
            (wantsPlayer || !playerIndex.isFile)
    }
}

tasks.register<Exec>("extractSherpaOnnxJar") {
    group = "pocket"
    description = "Fetch sherpa-onnx AAR and extract Java API jar (native libs download at runtime)"
    workingDir = pocketRepoRoot.asFile
    commandLine("bash", "scripts/extract-sherpa-onnx-jar.sh")
}

tasks.register<Exec>("extractOnnxruntimeJar") {
    group = "pocket"
    description = "Fetch onnxruntime-android AAR and extract Java API jar (native libs download at runtime)"
    workingDir = pocketRepoRoot.asFile
    commandLine("bash", "scripts/extract-onnxruntime-jar.sh")
}

// Plugin builds have their own onlyIf-missing extractors for the same files.
// In a combined build let the app verify and finish writing each artifact first.
val sharedExtractors = setOf("extractSherpaOnnxJar", "extractOnnxruntimeJar")
rootProject.subprojects.filter { it != project }.forEach { module ->
    module.tasks.matching { it.name in sharedExtractors }.configureEach {
        mustRunAfter(":app:$name")
    }
}

val createReplayLabOut = layout.buildDirectory.dir("generated/createReplayLab")
tasks.register<Copy>("syncCreateReplayLab") {
    group = "pocket"
    description = "Copy create-expense loop JSON for debug create e2e"
    from(pocketRepoRoot.file("src/lib/studio/fixtures/create-expense-loop.json"))
    into(layout.buildDirectory.dir("generated/createReplayLab/studio"))
}

val studioCatalogOut = layout.buildDirectory.dir("generated/studioCatalog")
// Sync drops packaged examples that are no longer in the source tree.
val previewStoreOut = layout.buildDirectory.dir("generated/studioPreviewStore")
val buildStudioPreviewStore = tasks.register<Exec>("buildStudioPreviewStore") {
    workingDir(pocketRepoRoot.asFile)
    inputs.file(pocketRepoRoot.file("scripts/build-studio-preview-store.mjs"))
    inputs.file(pocketRepoRoot.file("src/lib/agent/nativePreviewStore.ts"))
    inputs.dir(pocketRepoRoot.dir("src/lib/durableStore"))
    inputs.dir(pocketRepoRoot.dir("src/lib/runtime"))
    outputs.dir(previewStoreOut)
    commandLine("node", "--experimental-strip-types", "scripts/build-studio-preview-store.mjs",
        previewStoreOut.get().asFile.absolutePath)
}

tasks.register<Sync>("syncStudioCatalog") {
    dependsOn(buildStudioPreviewStore)
    from(previewStoreOut) { into("studio-agent-harness") }
    group = "pocket"
    description = "Sync platform-example snippets for the native Studio loop"
    from(pocketRepoRoot.dir("src/lib/agent/platform-examples")) {
        include("*.js")
        into("studio-catalog/examples")
    }
    from(file("src/test/resources/studio/platform-examples-index.json")) {
        into("studio-catalog")
        rename { "platform-examples-index.json" }
    }
    from(pocketRepoRoot.dir("src/lib/runtime/agentHarness")) {
        include("helpers.js", "interact.js", "test.js")
        into("studio-agent-harness")
    }
    from(pocketRepoRoot.file("src/lib/createGuide/directionTaxonomy/catalog.json")) {
        into("studio")
        rename { "direction-taxonomy.json" }
    }
    from(pocketRepoRoot.file("src/lib/agent/constraints/builtin-pack.json")) {
        into("studio-catalog")
        rename { "builtin-pack.json" }
    }
    from(pocketRepoRoot.file("src/lib/assetKits/builtin-kit.generated.js")) {
        into("studio-catalog")
        rename { "builtin-kit.js" }
    }
    from(pocketRepoRoot.file("src/lib/officialTemplates/catalog.ts")) {
        into("studio-catalog")
        rename { "official-templates.ts" }
    }
    into(studioCatalogOut)
}

tasks.named("preBuild").configure {
    dependsOn(
        "syncPocketWebAssets",
        "syncPocketStoreWebAssets",
        "syncPocketPlayerWebAssets",
        "extractSherpaOnnxJar",
        "extractOnnxruntimeJar",
        "syncStudioCatalog",
        "syncCreateReplayLab",
    )
}

val committedPlayerTemplate =
    rootProject.layout.projectDirectory
        .file("../../../plugins/pack-apk/android/src/main/assets/player-template.apk")
        .asFile
val generatedPlayerTemplateDir = layout.buildDirectory.dir("generated/pocketPlayerTemplate")
val generatedPlayerTemplate =
    generatedPlayerTemplateDir.map { it.file("player-template.apk") }

fun purgeStalePackTemplateFromFlavorAssets() {
    val dir = file("src/full/assets")
    for (name in listOf("player-template.apk", "player-template-cloud.apk")) {
        val victim = dir.resolve(name)
        if (victim.isFile && !victim.delete()) {
            throw GradleException("Could not remove $name from flavor assets before packaging")
        }
    }
}

// Do not hang this on shared preBuild (player + full share it; that cycles).
// onlyIf + dependsOn still runs assemblePlayerDebug — gate the dependency
// at configuration time instead.
val embedPlayerTemplateDebug = tasks.register<Copy>("embedPlayerTemplateDebug") {
    group = "pocket"
    description = "Copy the neutral template debug APK when no committed template exists"
    dependsOn(":player-template:assembleDebug")
    from(
        rootProject.project(":player-template").layout.buildDirectory.file(
            "outputs/apk/debug/player-template-debug.apk",
        ),
    )
    into(generatedPlayerTemplateDir)
    rename { "player-template.apk" }
}

tasks.configureEach {
    if (
        name == "mergeFullDebugAssets" &&
        channelBuildFor("full")["embedPackTemplate"] == true &&
        !committedPlayerTemplate.isFile
    ) {
        if (!generatedPlayerTemplate.get().asFile.isFile) {
            dependsOn(embedPlayerTemplateDebug)
        }
    }
    if (name in listOf(
            "mergeFullDebugAssets",
            "mergeStoreDebugAssets",
            "mergeDevDebugAssets",
            "mergeFullReleaseAssets",
            "mergeStoreReleaseAssets",
            "mergeDevReleaseAssets",
        )
    ) {
        doFirst { purgeStalePackTemplateFromFlavorAssets() }
    }
    if (name == "mergeFullReleaseAssets" && channelBuildFor("full")["embedPackTemplate"] == true) {
        doFirst {
            if (!committedPlayerTemplate.isFile) {
                throw GradleException(
                    "Missing player-template.apk. Run bash scripts/embed-player-template.sh",
                )
            }
        }
    }
}

android {
    namespace = "app.sepzok.runtime"
    compileSdk = 36

    buildFeatures {
        buildConfig = true
    }

    androidResources {
        noCompress += "apk"
    }

    flavorDimensions += "distribution"
    productFlavors {
        create("full") {
            dimension = "distribution"
            isDefault = true
            // Application id comes from the channel build config.
            // Share / handover authorities are ${applicationId}.* so two packages can stay installed.
            applicationId = applicationIdFor("full")
            versionNameSuffix = versionSuffixFor("full")
            buildConfigField("boolean", "PLAYER", "false")
            buildConfigField(
                "boolean",
                "ADS_OMITTED",
                adsOmitted("full").toString(),
            )
            // Deprecated: use EditionCaps. Prefer false on full even when intl disables on-device.
            buildConfigField("boolean", "PLAY_STORE", "false")
            buildConfigField("boolean", "DEV_BUILD", "false")
            buildConfigField("String", "DISTRIBUTION", "\"geek\"")
            buildConfigField(
                "String",
                "EDITION_ID",
                "\"${escapeBuildConfigString(profileIdFor("full"))}\"",
            )
            buildConfigField(
                "String",
                "EDITION_REGION",
                "\"${escapeBuildConfigString(regionKey())}\"",
            )
            buildConfigField(
                "String",
                "EDITION_CAPS_JSON",
                "\"${escapeBuildConfigString(capsJson("full"))}\"",
            )
            buildConfigField(
                "String",
                "EDITION_COMMERCIAL_CAP_KEYS_JSON",
                "\"${escapeBuildConfigString(commercialCapKeysJson("full"))}\"",
            )
            buildConfigField(
                "String",
                "EDITION_LEGAL_PACK",
                "\"${escapeBuildConfigString(legalPackFor("full"))}\"",
            )
            buildConfigField("String", "OFFICIAL_HOST_SUFFIXES", officialHostSuffixField("full"))
            buildConfigField(
                "String",
                "OFFICIAL_HOST_REFUSE_PROFILE",
                "\"${escapeBuildConfigString(distRow("full")["officialHostRefuseProfile"]?.toString() ?: "")}\"",
            )
        }
        create("store") {
            dimension = "distribution"
            applicationId = applicationIdFor("store")
            versionNameSuffix = versionSuffixFor("store")
            buildConfigField("boolean", "PLAYER", "false")
            buildConfigField("boolean", "PLAY_STORE", "true")
            buildConfigField("boolean", "DEV_BUILD", "false")
            buildConfigField("String", "DISTRIBUTION", "\"store\"")
            buildConfigField("String", "APP_UPDATE_MANIFEST_URL", "\"\"")
            buildConfigField(
                "String",
                "EDITION_ID",
                "\"${escapeBuildConfigString(profileIdFor("store"))}\"",
            )
            buildConfigField(
                "String",
                "EDITION_REGION",
                "\"${escapeBuildConfigString(regionKey())}\"",
            )
            buildConfigField(
                "String",
                "EDITION_CAPS_JSON",
                "\"${escapeBuildConfigString(capsJson("store"))}\"",
            )
            buildConfigField(
                "String",
                "EDITION_COMMERCIAL_CAP_KEYS_JSON",
                "\"${escapeBuildConfigString(commercialCapKeysJson("store"))}\"",
            )
            buildConfigField(
                "String",
                "EDITION_LEGAL_PACK",
                "\"${escapeBuildConfigString(legalPackFor("store"))}\"",
            )
            buildConfigField("String", "OFFICIAL_HOST_SUFFIXES", officialHostSuffixField("store"))
            buildConfigField(
                "String",
                "OFFICIAL_HOST_REFUSE_PROFILE",
                "\"${escapeBuildConfigString(distRow("store")["officialHostRefuseProfile"]?.toString() ?: "")}\"",
            )
            // CN store consoles warn on pure 64-bit; deps ship armeabi-v7a .so.
            // Keep defaultConfig arm64-only so POCKET_LLM_FROM_SOURCE never builds armv8.2 for v7a.
            ndk {
                abiFilters += "armeabi-v7a"
            }
        }
        if (hasPreviewDistribution) create("dev") {
            dimension = "distribution"
            applicationId = applicationIdFor("dev")
            versionNameSuffix = versionSuffixFor("dev")
            buildConfigField(
                "String",
                "APP_UPDATE_MANIFEST_URL",
                "\"${escapeBuildConfigString(updateUrlFor("dev"))}\"",
            )
            buildConfigField("boolean", "PLAYER", "false")
            buildConfigField("boolean", "PLAY_STORE", "false")
            buildConfigField("boolean", "DEV_BUILD", "true")
            buildConfigField("String", "DISTRIBUTION", "\"dev\"")
            buildConfigField(
                "String",
                "EDITION_ID",
                "\"${escapeBuildConfigString(profileIdFor("dev"))}\"",
            )
            buildConfigField(
                "String",
                "EDITION_REGION",
                "\"${escapeBuildConfigString(regionKey())}\"",
            )
            buildConfigField(
                "String",
                "EDITION_CAPS_JSON",
                "\"${escapeBuildConfigString(capsJson("dev"))}\"",
            )
            buildConfigField(
                "String",
                "EDITION_COMMERCIAL_CAP_KEYS_JSON",
                "\"${escapeBuildConfigString(commercialCapKeysJson("dev"))}\"",
            )
            buildConfigField(
                "String",
                "EDITION_LEGAL_PACK",
                "\"${escapeBuildConfigString(legalPackFor("dev"))}\"",
            )
            buildConfigField("String", "OFFICIAL_HOST_SUFFIXES", officialHostSuffixField("dev"))
            buildConfigField(
                "String",
                "OFFICIAL_HOST_REFUSE_PROFILE",
                "\"${escapeBuildConfigString(distRow("dev")["officialHostRefuseProfile"]?.toString() ?: "")}\"",
            )
        }
    }

    defaultConfig {
        applicationId = applicationIdFor("full")
        minSdk = 24
        targetSdk = 36
        versionCode = 366
        versionName = "1.0.366"
        val updateManifestUrl =
            updateUrlFor("full")
                .trim()
                .replace("\\", "\\\\")
                .replace("\"", "\\\"")
        val cloudProvider =
            (System.getenv("VITE_CLOUD_PROVIDER") ?: "")
                .trim()
                .replace("\\", "\\\\")
                .replace("\"", "\\\"")
        val hostCertSha256 =
            (System.getenv("POCKET_ONDEVICE_HOST_CERT_SHA256") ?: "")
                .trim()
                .replace("\\", "\\\\")
                .replace("\"", "\\\"")
        buildConfigField("String", "APP_UPDATE_MANIFEST_URL", "\"$updateManifestUrl\"")
        buildConfigField("String", "CLOUD_PROVIDER", "\"$cloudProvider\"")
        buildConfigField("String", "ONDEVICE_HOST_CERT_SHA256", "\"$hostCertSha256\"")
        val playerRuntimeFile = pocketRepoRoot.file("scripts/lib/player-runtime-package.json").asFile
        check(playerRuntimeFile.isFile) { "missing player-runtime-package.json" }
        @Suppress("UNCHECKED_CAST")
        val playerRuntime =
            groovy.json.JsonSlurper().parse(playerRuntimeFile) as Map<String, Any?>
        val playerAlarm = playerRuntime.getValue("alarmActionPrefix").toString()
        buildConfigField(
            "String",
            "PLAYER_RUNTIME_PACKAGE",
            "\"${escapeBuildConfigString(playerRuntime.getValue("packageName").toString())}\"",
        )
        buildConfigField(
            "String",
            "PLAYER_ALERT_ACTION",
            "\"${escapeBuildConfigString("$playerAlarm.alert.FIRE")}\"",
        )
        buildConfigField(
            "String",
            "PLAYER_REMIND_ACTION",
            "\"${escapeBuildConfigString("$playerAlarm.remind.FIRE")}\"",
        )
        buildConfigField(
            "String",
            "PLAYER_JS_BRIDGE",
            "\"${escapeBuildConfigString(playerRuntime.getValue("jsBridgeName").toString())}\"",
        )
        buildConfigField(
            "String",
            "PLAYER_BUNDLED_ENTRY",
            "\"${escapeBuildConfigString(playerRuntime.getValue("bundledEntry").toString())}\"",
        )
        buildConfigField(
            "String",
            "PLAYER_BUNDLED_ASSET",
            "\"${escapeBuildConfigString(playerRuntime.getValue("bundledAsset").toString())}\"",
        )
        buildConfigField("boolean", "ADS_OMITTED", "false")
        buildConfigField("String", "DEV_SESSION_FILE", quotedDoc("devSessionFile"))
        buildConfigField("String", "LLM_STOP_ACTION", quotedDoc("downloadStopLlm"))
        buildConfigField("String", "IMAGE_STOP_ACTION", quotedDoc("downloadStopImage"))
        buildConfigField("String", "HANDOVER_PAIRINGS", handoverPairingField())
        ndk {
            abiFilters += listOf("arm64-v8a")
        }
        if (pocketLlmFromSource) {
            externalNativeBuild {
                cmake {
                    arguments += listOf(
                        "-DANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON",
                        "-DGGML_OPENMP=OFF",
                        "-DLLAMA_BUILD_TESTS=OFF",
                        "-DLLAMA_BUILD_EXAMPLES=OFF",
                        "-DLLAMA_BUILD_SERVER=OFF",
                        "-DGGML_NATIVE=OFF",
                        "-DGGML_CPU_ARM_ARCH=armv8.2-a+dotprod+fp16",
                        "-DBUILD_SHARED_LIBS=OFF",
                        "-DPOCKET_LLAMA_DIR=${pocketRepoRoot.dir("vendor/llama.cpp").asFile.absolutePath}",
                    )
                }
            }
        }
    }

    if (pocketLlmFromSource) {
        ndkVersion = "27.2.12479018"
        externalNativeBuild {
            cmake {
                path = file("src/main/cpp/CMakeLists.txt")
                version = "3.22.1"
            }
        }
    }

    signingConfigs {
        getByName("debug") {
            enableV1Signing = true
            enableV2Signing = true
            enableV3Signing = true
            enableV4Signing = true
        }

        // Fixed release keystore via env (CI / local with secrets). Never commit the keystore.
        create("release") {
            val storePath = System.getenv("POCKET_KEYSTORE_PATH")
            val storePasswordEnv = System.getenv("POCKET_KEYSTORE_PASSWORD")
            val keyAliasEnv = System.getenv("POCKET_KEY_ALIAS")
            val keyPasswordEnv = System.getenv("POCKET_KEY_PASSWORD")
            if (
                !storePath.isNullOrBlank() &&
                !storePasswordEnv.isNullOrBlank() &&
                !keyAliasEnv.isNullOrBlank() &&
                !keyPasswordEnv.isNullOrBlank()
            ) {
                storeFile = file(storePath)
                storePassword = storePasswordEnv
                keyAlias = keyAliasEnv
                keyPassword = keyPasswordEnv
                enableV1Signing = true
                enableV2Signing = true
                enableV3Signing = true
                enableV4Signing = true
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            val releaseConfig = signingConfigs.getByName("release")
            val hasReleaseKey = releaseConfig.storeFile != null
            val onCi = System.getenv("CI") == "true"
            val identityBridge = distRow("full")["identityBridge"] == true
            when {
                hasReleaseKey -> signingConfig = releaseConfig
                onCi || identityBridge -> throw GradleException(
                    "Release builds require POCKET_KEYSTORE_PATH, POCKET_KEYSTORE_PASSWORD, " +
                        "POCKET_KEY_ALIAS, and POCKET_KEY_PASSWORD.",
                )
                else -> {
                    logger.warn(
                        "Release signing env not set; using debug keystore for local builds only.",
                    )
                    signingConfig = signingConfigs.getByName("debug")
                }
            }
        }
        debug {
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    testOptions {
        unitTests.isReturnDefaultValues = true
    }

    sourceSets {
        // Flavor dirs only. main/assets leftovers (old SPA hashes) must not merge in.
        getByName("main") {
            assets.setSrcDirs(emptyList<Any>())
            resources.srcDir(studioCatalogOut)
            res.srcDir(rootProject.file("generated/backup-rules"))
        }
        // Keep the international task notification in English on every device locale.
        if (regionKey() == "intl") {
            matching { it.name in setOf("full", "store", "dev") }.configureEach {
                res.srcDir("src/intlTask/res")
            }
        }
        getByName("full") {
            java.srcDir(installedPluginsDir("full"))
            assets.setSrcDirs(listOf("src/full/assets"))
            res.srcDirs("src/full/res")
            val fullBuild = channelBuildFor("full")
            val fullManifest = fullBuild["fullManifest"]?.toString()?.trim().orEmpty()
            if (fullManifest.isNotEmpty()) manifest.srcFile(fullManifest)
            for (dir in channelBuildStrings("full", "fullExtraRes")) res.srcDirs(dir)
        }
        getByName("store") {
            java.srcDir(installedPluginsDir("store"))
            assets.setSrcDirs(listOf("src/store/assets"))
            res.srcDirs("src/store/res")
            for (dir in channelBuildStrings("store", "storeExtraRes")) res.srcDirs(dir)
        }
        if (hasPreviewDistribution) getByName("dev") {
            java.srcDir(installedPluginsDir("dev"))
            assets.setSrcDirs(listOf("src/full/assets"))
            // full/res for shared chrome; generated preview mipmaps recolour the glyph only (plate unchanged).
            val devResFirst = channelBuildFor("dev")["devResFirst"]?.toString()?.trim().orEmpty()
            if (devResFirst.isNotEmpty()) {
                res.setSrcDirs(
                    listOf(
                        devResFirst,
                        "src/full/res",
                        previewLauncherResDir.get().asFile,
                    ),
                )
            } else {
                res.srcDirs("src/full/res", previewLauncherResDir.get().asFile)
            }
        }
    }
}

if (hasPreviewDistribution) tasks.named("preBuild").configure { dependsOn("generatePreviewLauncherRes") }

androidComponents {
    beforeVariants(selector().withFlavor("distribution" to "store").withBuildType("release")) { variant ->
        variant.isMinifyEnabled = profileIdFor("store") == "android-intl-store"
    }
    // 开发包：dev 风味 + debug 构建。可调试（run-as / WebView 调试），不查更新。
    // applicationId / versionSuffix / EDITION_ID 来自 channel 文档 dev.devDebug（catalog 开发轨）。
    onVariants(selector().withFlavor("distribution" to "dev").withBuildType("debug")) { variant ->
        variant.applicationId.set(devDebugApplicationId())
        val suffix = devDebugVersionSuffix()
        val baseName = android.defaultConfig.versionName ?: ""
        variant.outputs.forEach { output ->
            output.versionName.set("$baseName$suffix")
        }
        variant.buildConfigFields.put(
            "APP_UPDATE_MANIFEST_URL",
            com.android.build.api.variant.BuildConfigField("String", "\"\"", "dev-debug: no update channel"),
        )
        variant.buildConfigFields.put(
            "EDITION_ID",
            com.android.build.api.variant.BuildConfigField(
                "String",
                "\"${escapeBuildConfigString(devDebugProfileId())}\"",
                "dev-debug profile from catalog devDebug",
            ),
        )
    }
    // Release-track preview packages get their own versionCode line (base * 1000 + build) so a
    // newer upload on the release-track channel always updates, independent of formal bumps.
    onVariants(selector().withFlavor("distribution" to "dev").withBuildType("release")) { variant ->
        val build = pocketPreviewBuild()
        variant.outputs.forEach { output ->
            output.versionCode.set((output.versionCode.get() ?: 0) * 1000 + build)
        }
    }
    onVariants { variant ->
        if (variant.buildType == "debug") {
            val genDir = createReplayLabOut.get().asFile
            genDir.mkdirs()
            variant.sources.assets?.addStaticSourceDirectory(genDir.absolutePath)
        }
        // OSS preview: same on-device share provider as android-oss-sideload (merge, keep dev handover).
        if (variant.flavorName == "dev") {
            val devShare = channelBuildFor("dev")["devShareManifest"]?.toString()?.trim().orEmpty()
            if (devShare.isNotEmpty()) variant.sources.manifests.addStaticManifestFile(devShare)
        }
        val flavor = variant.flavorName.orEmpty()
        if (flavor.isNotEmpty()) {
            channelBuildStrings(flavor, "extraManifests").forEachIndexed { index, rel ->
                variant.sources.manifests.addStaticManifestFile(stageExtraManifest(flavor, index, rel))
            }
        }
        if (
            variant.flavorName == "full" &&
            variant.buildType == "debug" &&
            channelBuildFor("full")["embedPackTemplate"] == true &&
            !committedPlayerTemplate.isFile
        ) {
            val genDir = generatedPlayerTemplateDir.get().asFile
            genDir.mkdirs()
            variant.sources.assets?.addStaticSourceDirectory(genDir.absolutePath)
        }
        // Runtime-download engines. Keep local jniLibs for pack-*-engine.sh;
        // never ship them in APK/AAB (brand-agnostic glob; tip only packs libsepzok_*).
        listOf("image", "llm", "needle").forEach { kind ->
            variant.packaging.jniLibs.excludes.add("**/lib*_${kind}.so")
        }
        variant.packaging.jniLibs.excludes.add("**/libdjl_tokenizer.so")
        // DJL HuggingFace tokenizers JAR ships desktop natives; Android so is hosted.
        variant.packaging.resources.excludes.add("native/lib/**")
        listOf(
            "aix",
            "darwin",
            "freebsd",
            "linux",
            "openbsd",
            "sunos",
            "win32",
        ).forEach { os ->
            variant.packaging.resources.excludes.add("com/sun/jna/${os}-*/**")
        }
    }
}

afterEvaluate {
    tasks.register<Exec>("pushEmuDevSession") {
        group = "pocket"
        description = "Copy the dev session file onto the debug emulator"
        workingDir = pocketRepoRoot.asFile
        val adb =
            (System.getenv("ANDROID_HOME") ?: "${System.getProperty("user.home")}/Library/Android/sdk") +
                "/platform-tools/adb"
        val pkg =
            when {
                gradle.startParameter.taskNames.any { it.contains("StoreDebug", ignoreCase = true) } ->
                    applicationIdFor("store")
                gradle.startParameter.taskNames.any { it.contains("DevDebug", ignoreCase = true) } ->
                    devDebugApplicationId()
                else -> applicationIdFor("full")
            }
        commandLine("node", "scripts/sync-emu-dev-session.mjs", "--adb", adb, "--package", pkg)
        isIgnoreExitValue = true
    }
    val sessionFlavors = channelDocument()["installSessionTasks"] as? List<*> ?: emptyList<Any>()
    sessionFlavors.forEach { flavor ->
        val name = "install${flavor.toString().replaceFirstChar { it.uppercase() }}Debug"
        tasks.findByName(name)?.finalizedBy("pushEmuDevSession")
    }
    fun runPocketApkGuard(
        scriptRel: String,
        archive: java.io.File,
        label: String,
        extraArgs: List<String> = emptyList(),
    ) {
        val proc =
            ProcessBuilder(listOf("bash", scriptRel) + extraArgs + archive.absolutePath)
                .directory(pocketRepoRoot.asFile)
                .inheritIO()
                .start()
        val code = proc.waitFor()
        if (code != 0) {
            throw GradleException("$label failed for ${archive.name}")
        }
    }

    val guards = channelDocument()["archiveGuards"] as? List<*> ?: emptyList<Any>()
    guards.forEach { row ->
        val spec = row as Map<*, *>
        val action = spec["action"]?.toString().orEmpty()
        val flavor = spec["flavor"]?.toString().orEmpty()
        val buildType = spec["buildType"]?.toString().orEmpty()
        check(action == "assemble" || action == "bundle") { "archive guard action is $action" }
        check(flavor.isNotEmpty() && buildType.isNotEmpty()) { "archive guard is missing flavor or build type" }
        val taskName =
            action +
                flavor.replaceFirstChar { it.uppercase() } +
                buildType.replaceFirstChar { it.uppercase() }
        val glob = spec["glob"]?.toString().orEmpty()
        tasks.findByName(taskName)?.doLast {
            val matches =
                fileTree(layout.buildDirectory).matching { include(glob) }.files
            val archive =
                matches.maxByOrNull { it.lastModified() }
                    ?: throw GradleException("No artifact matching $glob")
            if (spec["elf16k"] == true) {
                runPocketApkGuard(
                    "scripts/check-apk-elf-16kb.sh",
                    archive,
                    "16 KB ELF check",
                )
            }
            if (spec["engines"] == true) {
                runPocketApkGuard(
                    "scripts/check-apk-no-ondevice-engines.sh",
                    archive,
                    "on-device engine packaging check",
                )
            }
            if (spec["absence"] == true) {
                val extra = buildList {
                    if (spec["noPackTemplate"] == true) add("--no-pack-template")
                    if (spec["noExternalFileImport"] == true) add("--no-external-file-import")
                }
                runPocketApkGuard(
                    "scripts/check-apk-shipping-absence.sh",
                    archive,
                    "channel absence check",
                    extra,
                )
            }
        }
    }
}

dependencies {
    implementation(project(":plugin-api"))
    implementation(project(":handover"))
    implementation(project(":pack-inline"))
    listOfNotNull("full", "store", "dev".takeIf { hasPreviewDistribution }).forEach { flavor ->
        for (module in androidPluginModules(profileIdFor(flavor))) {
            add("${flavor}Implementation", project(":${module.id}"))
        }
    }
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.8.0")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("androidx.documentfile:documentfile:1.0.1")
    implementation("com.squareup.okhttp3:okhttp:4.12.1")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
  for (testOnlyModule in listOf(
      "pack-apk",
      "ondevice-engine-sherpa",
      "ondevice-engine-ort",
      "ondevice-engine-laya",
      "ondevice-engine-sdcpp",
      "create-video",
      "ondevice-base",
      "ai-protocol-openai",
      "ai-protocol-anthropic",
      "ai-preset-deepseek",
  )) {
    findProject(":$testOnlyModule")?.let { testImplementation(it) }
  }
}
