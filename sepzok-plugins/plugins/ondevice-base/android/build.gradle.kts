plugins {
    id("com.android.library")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "app.sepzok.plugin.ondevice"
    compileSdk = 36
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
}

dependencies {
    implementation(project(":plugin-api"))
    implementation(project(":handover"))
    implementation("com.squareup.okhttp3:okhttp:4.12.1")
    implementation("org.apache.commons:commons-compress:1.26.0")
    testImplementation("junit:junit:4.13.2")
}
