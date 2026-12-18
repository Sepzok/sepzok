plugins {
    id("com.android.library")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "app.sepzok.plugin.sherpa"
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

val sherpaJar = rootProject.file("app/libs/sherpa-onnx-1.13.5.jar")

tasks.register<Exec>("extractSherpaOnnxJar") {
    group = "pocket"
    description = "Fetch sherpa-onnx Java API jar when this module is built on its own"
    workingDir = rootProject.layout.projectDirectory.dir("../../..").asFile
    commandLine("bash", "scripts/extract-sherpa-onnx-jar.sh")
    onlyIf { !sherpaJar.isFile }
}

tasks.named("preBuild").configure {
    dependsOn("extractSherpaOnnxJar")
}

dependencies {
    implementation(project(":plugin-api"))
    implementation(files(sherpaJar))
    testImplementation("junit:junit:4.13.2")
}
