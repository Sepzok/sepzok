plugins {
    id("com.android.library")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "app.sepzok.plugin.ort"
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
    testOptions {
        unitTests.isReturnDefaultValues = true
    }
}

val onnxruntimeJar = rootProject.file("app/libs/onnxruntime-android-1.20.0.jar")

tasks.register<Exec>("extractOnnxruntimeJar") {
    group = "pocket"
    description = "Fetch the onnxruntime Java API jar when this module is built on its own"
    workingDir = rootProject.layout.projectDirectory.dir("../../..").asFile
    commandLine("bash", "scripts/extract-onnxruntime-jar.sh")
    onlyIf { !onnxruntimeJar.isFile }
}

tasks.named("preBuild").configure {
    dependsOn("extractOnnxruntimeJar")
}

dependencies {
    implementation(project(":plugin-api"))
    api(files(onnxruntimeJar))
    testImplementation("junit:junit:4.13.2")
}
