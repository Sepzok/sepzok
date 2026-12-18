import java.io.File

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

fun escapeBuildConfigString(value: String): String =
    value.replace("\\", "\\\\").replace("\"", "\\\"")

fun playerRuntimeText(value: String, packageName: String): String =
    value.replace("app.sepzok.runtime", packageName)

@Suppress("UNCHECKED_CAST")
val pocketRepoRoot = rootProject.layout.projectDirectory.dir("../../..")

@Suppress("UNCHECKED_CAST")
fun channelDocument(): Map<String, Any?> {
    val raw = gradle.extensions.extraProperties.get("pocketChannelBuild") as? Map<*, *>
        ?: error("missing channel build config — run node packages/plugin-tools/write-android-modules.mjs")
    return raw as Map<String, Any?>
}

@Suppress("UNCHECKED_CAST")
fun distRow(distribution: String): Map<String, Any?> {
    val rows = channelDocument()["distributions"] as? Map<*, *>
        ?: error("channel build config has no distributions")
    val row = rows[distribution] as? Map<*, *>
        ?: error("channel build config has no $distribution distribution")
    return row as Map<String, Any?>
}

fun playerRuntimeSpec(): Map<String, Any?> {
    val file = pocketRepoRoot.file("scripts/lib/player-runtime-package.json").asFile
    check(file.isFile) { "missing player-runtime-package.json" }
    return groovy.json.JsonSlurper().parse(file) as Map<String, Any?>
}

fun playerRow(): Map<String, Any?> {
    val row = distRow("player")
    val buildingPlayer =
        gradle.startParameter.taskNames.any { name ->
            name.contains("player-template") || name.contains("embedPlayerTemplate")
        }
    check(row["tier"]?.toString() == "player" || !buildingPlayer) {
        "player build cannot use profile ${row["profileId"]}"
    }
    return row
}

val runtimeSpec = playerRuntimeSpec()
val generatedRoot = layout.buildDirectory.dir("generated/player-src")

val generatePlayerSources =
    tasks.register<Exec>("generatePlayerSources") {
        group = "pocket"
        description = "Rewrite host sources into the neutral pack-template tree"
        workingDir = pocketRepoRoot.asFile
        commandLine("node", "scripts/generate-player-sources.mjs")
        inputs.file(pocketRepoRoot.file("scripts/lib/player-runtime-package.json"))
        inputs.file(pocketRepoRoot.file("scripts/generate-player-sources.mjs"))
        inputs.file(pocketRepoRoot.file("scripts/lib/player-attribution-rewrite.mjs"))
        inputs.file(pocketRepoRoot.file("scripts/lib/player-publisher-copy.mjs"))
        // Official download hosts come from the assembly's host file, named by its catalog. Open builds have neither.
        providers.environmentVariable("SEPZOK_ASSEMBLY_ROOT").orNull?.takeIf { it.isNotBlank() }?.let { root ->
            val catalog = File(root.trim(), "catalog/commercial.json")
            inputs.file(catalog).optional(true)
            if (catalog.isFile) {
                val shelfRel = (groovy.json.JsonSlurper().parse(catalog) as Map<*, *>)["shelfHostFile"] as String
                inputs.file(File(root.trim(), shelfRel)).optional(true)
            }
        }
        inputs.file(pocketRepoRoot.file("packages/plugin-tools/contract.mjs"))
        // The channel decides the plugin set; a different channel must re-run the copier.
        inputs.property("channelId", providers.environmentVariable("VITE_CHANNEL_ID").orElse(""))
        inputs.property("assemblyRoot", providers.environmentVariable("SEPZOK_ASSEMBLY_ROOT").orElse(""))
        // Open channel manifests are inputs too. Assembly ones are covered by the channelId and assemblyRoot properties.
        System.getenv("VITE_CHANNEL_ID")?.takeIf { it.isNotBlank() }?.let { id ->
            val manifest = pocketRepoRoot.file("channels/$id.json").asFile
            if (manifest.exists()) inputs.file(manifest)
        }
        outputs.dir(generatedRoot)
        dependsOn(":app:syncPocketPlayerWebAssets")
    }

tasks.named("preBuild").configure {
    // A standalone template build also needs the two Java APIs under app/libs.
    dependsOn(generatePlayerSources, ":app:extractSherpaOnnxJar", ":app:extractOnnxruntimeJar")
}

android {
    namespace = runtimeSpec.getValue("packageName").toString()
    compileSdk = 36

    defaultConfig {
        applicationId = "app.xxxxxxxx.play.x00000000000"
        minSdk = 24
        targetSdk = 36
        versionCode = Integer.parseUnsignedInt("504C5952", 16)
        versionName = "POCKET_VER_NAME_"
        val profile = playerRow()
        val caps = groovy.json.JsonOutput.toJson(profile.getValue("capabilities"))
        val commercialKeys = profile.getOrDefault("commercialCapabilityKeys", emptyMap<String, String>())
        check(commercialKeys is Map<*, *> && commercialKeys.all { (slot, id) ->
            slot is String && slot.isNotBlank() && id is String && id.isNotBlank()
        }) { "player commercialCapabilityKeys must map slot names to capability IDs" }
        val commercialKeysJson = groovy.json.JsonOutput.toJson(commercialKeys)
        val region = channelDocument()["region"]?.toString()
            ?: error("channel build config has no region")
        val hostCert =
            (System.getenv("POCKET_ONDEVICE_HOST_CERT_SHA256") ?: "")
                .trim()
        val alarm = runtimeSpec.getValue("alarmActionPrefix").toString()
        buildConfigField("boolean", "PLAYER", "true")
        buildConfigField("boolean", "PLAY_STORE", "false")
        buildConfigField("boolean", "DEV_BUILD", "false")
        buildConfigField("String", "DISTRIBUTION", "\"player\"")
        buildConfigField("String", "APP_UPDATE_MANIFEST_URL", "\"\"")
        buildConfigField("String", "CLOUD_PROVIDER", "\"\"")
        buildConfigField(
            "String",
            "ONDEVICE_HOST_CERT_SHA256",
            "\"${escapeBuildConfigString(hostCert)}\"",
        )
        buildConfigField(
            "String",
            "EDITION_ID",
            "\"${escapeBuildConfigString(profile.getValue("profileId").toString())}\"",
        )
        buildConfigField("String", "EDITION_REGION", "\"$region\"")
        buildConfigField("String", "EDITION_CAPS_JSON", "\"${escapeBuildConfigString(caps)}\"")
        buildConfigField("String", "EDITION_COMMERCIAL_CAP_KEYS_JSON", "\"${escapeBuildConfigString(commercialKeysJson)}\"")
        buildConfigField(
            "String",
            "EDITION_LEGAL_PACK",
            "\"${escapeBuildConfigString(profile["legalPack"]?.toString().orEmpty())}\"",
        )
        buildConfigField("boolean", "ADS_OMITTED", "false")
        val embedded = profile["officialHostSuffixes"] as? List<*> ?: emptyList<Any>()
        check(embedded.isEmpty()) { "channel document must not list officialHostSuffixes" }
        val refuse = profile["officialHostRefuseProfile"]?.toString()?.trim().orEmpty()
        val profileId = profile["profileId"]?.toString()?.trim().orEmpty()
        val suffixes = if (profileId.isNotEmpty() && profileId == refuse) {
            val root = System.getenv("SEPZOK_ASSEMBLY_ROOT")?.trim().orEmpty()
            if (root.isEmpty()) {
                ""
            } else {
                val file = File(root, "android/generated/official-host-suffixes.json")
                check(file.isFile) { "missing official host suffixes ${file.path}" }
                val parsed = groovy.json.JsonSlurper().parse(file) as Map<*, *>
                check(parsed["profileId"]?.toString() == refuse) {
                    "official host suffix file is for ${parsed["profileId"]}"
                }
                val listed = parsed["suffixes"] as? List<*> ?: error("official host suffixes missing")
                listed.joinToString(",") { it.toString() }
            }
        } else {
            ""
        }
        val pkg = runtimeSpec.getValue("packageName").toString()
        buildConfigField("String", "OFFICIAL_HOST_SUFFIXES", "\"${escapeBuildConfigString(suffixes)}\"")
        buildConfigField(
            "String",
            "OFFICIAL_HOST_REFUSE_PROFILE",
            "\"${escapeBuildConfigString(profile["officialHostRefuseProfile"]?.toString().orEmpty())}\"",
        )
        buildConfigField(
            "String",
            "DEV_SESSION_FILE",
            "\"${escapeBuildConfigString(channelDocument()["devSessionFile"]?.toString().orEmpty())}\"",
        )
        buildConfigField(
            "String",
            "LLM_STOP_ACTION",
            "\"${escapeBuildConfigString(playerRuntimeText(channelDocument()["downloadStopLlm"]?.toString().orEmpty(), pkg))}\"",
        )
        buildConfigField(
            "String",
            "IMAGE_STOP_ACTION",
            "\"${escapeBuildConfigString(playerRuntimeText(channelDocument()["downloadStopImage"]?.toString().orEmpty(), pkg))}\"",
        )
        // The template is not a host identity hop. Official pairings name the publisher.
        buildConfigField("String", "HANDOVER_PAIRINGS", "\"\"")
        buildConfigField(
            "String",
            "PLAYER_RUNTIME_PACKAGE",
            "\"${escapeBuildConfigString(runtimeSpec.getValue("packageName").toString())}\"",
        )
        buildConfigField(
            "String",
            "PLAYER_ALERT_ACTION",
            "\"${escapeBuildConfigString("$alarm.alert.FIRE")}\"",
        )
        buildConfigField(
            "String",
            "PLAYER_REMIND_ACTION",
            "\"${escapeBuildConfigString("$alarm.remind.FIRE")}\"",
        )
        buildConfigField(
            "String",
            "PLAYER_JS_BRIDGE",
            "\"${escapeBuildConfigString(runtimeSpec.getValue("jsBridgeName").toString())}\"",
        )
        buildConfigField(
            "String",
            "PLAYER_BUNDLED_ENTRY",
            "\"${escapeBuildConfigString(runtimeSpec.getValue("bundledEntry").toString())}\"",
        )
        buildConfigField(
            "String",
            "PLAYER_BUNDLED_ASSET",
            "\"${escapeBuildConfigString(runtimeSpec.getValue("bundledAsset").toString())}\"",
        )
        ndk { abiFilters += listOf("arm64-v8a") }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }

    val gen = generatedRoot.get().asFile
    gen.mkdirs()
    val manifestFile = File(gen, "AndroidManifest.xml")
    if (!manifestFile.isFile) {
        manifestFile.writeText(
            """<?xml version="1.0" encoding="utf-8"?>
<manifest />
""",
        )
    }
    val overlay = File(gen, "player/AndroidManifest.xml")
    overlay.parentFile.mkdirs()
    if (!overlay.isFile) overlay.writeText(manifestFile.readText())

    sourceSets.getByName("main") {
        java.setSrcDirs(listOf(File(gen, "java")))
        res.setSrcDirs(listOf(File(gen, "res")))
        assets.setSrcDirs(listOf(File(gen, "assets")))
        manifest.srcFile(manifestFile)
    }

    signingConfigs {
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
            }
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = false
            val releaseConfig = signingConfigs.getByName("release")
            signingConfig =
                if (releaseConfig.storeFile != null) releaseConfig else signingConfigs.getByName("debug")
        }
    }
    buildFeatures { buildConfig = true }
            packaging {
                jniLibs.excludes += listOf(
                    "**/lib*_image.so",
                    "**/lib*_llm.so",
                    "**/lib*_needle.so",
                    "**/libdjl_tokenizer.so",
                )
                resources.excludes += listOf(
                    "native/lib/**",
                    "com/sun/jna/aix-*/**",
                    "com/sun/jna/darwin-*/**",
                    "com/sun/jna/freebsd-*/**",
                    "com/sun/jna/linux-*/**",
                    "com/sun/jna/openbsd-*/**",
                    "com/sun/jna/sunos-*/**",
                    "com/sun/jna/win32-*/**",
                )
            }
}

androidComponents {
    onVariants { variant ->
        val overlay = File(generatedRoot.get().asFile, "player/AndroidManifest.xml")
        variant.sources.manifests.addStaticManifestFile(overlay.absolutePath)
    }
}

dependencies {
    implementation(files("../app/libs/sherpa-onnx-1.13.5.jar"))
    implementation(files("../app/libs/onnxruntime-android-1.20.0.jar"))
    implementation("ai.djl:api:0.37.0")
    implementation("ai.djl.huggingface:tokenizers:0.37.0")
    implementation("org.slf4j:slf4j-api:2.0.16")
    implementation("org.slf4j:slf4j-nop:2.0.16")
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.8.0")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("androidx.documentfile:documentfile:1.0.1")
    implementation("com.squareup.okhttp3:okhttp:4.12.1")
    implementation("org.apache.commons:commons-compress:1.26.0")
}

tasks.configureEach {
    if (name == "assembleRelease" || name == "assembleDebug") {
        doLast {
            val apkDir =
                layout.buildDirectory
                    .dir("outputs/apk/${if (name.endsWith("Debug")) "debug" else "release"}")
                    .get()
                    .asFile
            val apk =
                apkDir.listFiles()?.filter { it.extension == "apk" }?.maxByOrNull { it.lastModified() }
                    ?: throw GradleException("pack template apk missing under $apkDir")
            val proc =
                ProcessBuilder(
                    listOf("bash", "scripts/check-pack-template-clean.sh", apk.absolutePath),
                )
                    .directory(pocketRepoRoot.asFile)
                    .inheritIO()
                    .start()
            if (proc.waitFor() != 0) {
                throw GradleException("pack template attribution scan failed")
            }
        }
    }
}
