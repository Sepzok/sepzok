plugins {
    id("com.android.library")
    id("org.jetbrains.kotlin.android")
}

val pocketRepoRoot = rootProject.layout.projectDirectory.dir("../../..")
val playerRuntimeFile = pocketRepoRoot.file("scripts/lib/player-runtime-package.json").asFile
check(playerRuntimeFile.isFile) { "missing player-runtime-package.json" }

@Suppress("UNCHECKED_CAST")
val playerRuntime = groovy.json.JsonSlurper().parse(playerRuntimeFile) as Map<String, Any?>
val playerAlarm = playerRuntime.getValue("alarmActionPrefix").toString()

fun escapeBuildConfigString(value: String): String =
    value.replace("\\", "\\\\").replace("\"", "\\\"")

android {
    namespace = "app.sepzok.plugin.pack"
    compileSdk = 36
    buildFeatures {
        buildConfig = true
    }
    defaultConfig {
        minSdk = 24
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
            "PLAYER_BUNDLED_ENTRY",
            "\"${escapeBuildConfigString(playerRuntime.getValue("bundledEntry").toString())}\"",
        )
    }
    androidResources {
        noCompress += "apk"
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
}

dependencies {
    implementation(project(":plugin-api"))
    implementation(project(":pack-inline"))
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("com.android.tools.build:apksig:8.7.2")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
}
