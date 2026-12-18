plugins {
    id("com.android.library")
    id("org.jetbrains.kotlin.android")
}

@Suppress("UNCHECKED_CAST")
val contractSources =
    (gradle.extensions.extraProperties.get("pocketChannelBuild") as? Map<*, *>)
        ?.get("contractSources") as? List<*>
        ?: emptyList<Any>()

android {
    namespace = "app.sepzok.plugin"
    compileSdk = 36
    sourceSets.getByName("main") {
        for (rel in contractSources) {
            val path = rel.toString().trim()
            if (path.isNotEmpty()) java.srcDir(rootProject.file(path))
        }
    }
    defaultConfig {
        minSdk = 24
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
    implementation("com.squareup.okhttp3:okhttp:4.12.1")
    testImplementation("junit:junit:4.13.2")
    // android.jar org.json is a stub under unit tests; JSONObject chains need the real impl.
    testImplementation("org.json:json:20240303")
}
