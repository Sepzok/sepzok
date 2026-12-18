pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

val channelBuildPath =
    gradle.startParameter.projectProperties["pocket.channelBuild"]
        ?.trim()
        ?.takeIf { it.isNotEmpty() }
        ?: "generated/channel-build.json"
val channelBuildFile = file(channelBuildPath)
check(channelBuildFile.isFile) {
    "missing channel build config ${channelBuildFile.absolutePath} — run node packages/plugin-tools/write-android-modules.mjs"
}

@Suppress("UNCHECKED_CAST")
val channelBuild = groovy.json.JsonSlurper().parse(channelBuildFile) as Map<String, Any?>
gradle.extensions.extraProperties.set("pocketChannelBuild", channelBuild)

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
        val repos = channelBuild["repositories"] as? List<*> ?: emptyList<Any>()
        for (row in repos) {
            val spec = row as Map<*, *>
            val repoUrl = spec["url"]?.toString()?.trim().orEmpty()
            check(repoUrl.isNotEmpty()) { "channel build repository has no url" }
            maven { setUrl(repoUrl) }
        }
    }
}
rootProject.name = "PocketMobileShell"
include(":app")
include(":player-template")
include(":plugin-api")
include(":handover")
include(":pack-inline")
project(":handover").projectDir = file("handover")
project(":pack-inline").projectDir = file("pack-inline")

/**
 * Linked git worktrees often sit outside the sibling checkout layout that
 * channel-build*.json relative projectDir values assume (../../../../sepzok-*).
 * Resolve those external plugin dirs against the main checkout when the path
 * would otherwise leave this worktree root.
 */
fun mainCheckoutRoot(worktreeRoot: java.io.File): java.io.File {
    val gitFile = java.io.File(worktreeRoot, ".git")
    if (!gitFile.isFile) return worktreeRoot
    val text = gitFile.readText()
    val marker = "gitdir:"
    val line = text.lineSequence().firstOrNull { it.trimStart().startsWith(marker) } ?: return worktreeRoot
    var gitDir = java.io.File(line.substringAfter(marker).trim())
    if (!gitDir.isAbsolute) gitDir = java.io.File(worktreeRoot, gitDir.path)
    // …/<main>/.git/worktrees/<name> → main checkout is parent of .git
    val normalized = gitDir.canonicalFile
    val worktrees = normalized.parentFile ?: return worktreeRoot
    if (worktrees.name != "worktrees") return worktreeRoot
    val gitDirMain = worktrees.parentFile ?: return worktreeRoot
    if (gitDirMain.name != ".git") return worktreeRoot
    return gitDirMain.parentFile ?: worktreeRoot
}

// apps/mobile-shell/android → repo root (three parents).
val repoRoot =
    rootProject.projectDir.parentFile?.parentFile?.parentFile
        ?: error("android project must live at apps/mobile-shell/android")
val mainRoot = mainCheckoutRoot(repoRoot)
val androidUnderMain = java.io.File(mainRoot, "apps/mobile-shell/android")

fun resolvePluginProjectDir(name: String, raw: String): File {
    val local = file(raw).canonicalFile
    val worktreeRootCanon = repoRoot.canonicalFile
    val underWorktree =
        local == worktreeRootCanon || local.path.startsWith(worktreeRootCanon.path + java.io.File.separator)
    if (underWorktree && local.isDirectory) return local
    // Escaped the worktree (typical ../../../../sepzok-plugins… from a linked WT).
    val fromMain = java.io.File(androidUnderMain, raw).canonicalFile
    check(fromMain.isDirectory) {
        "plugin module $name projectDir $raw resolves neither under worktree ($local) nor main checkout ($fromMain)"
    }
    return fromMain
}

data class PluginInclude(val name: String, val dir: String)

val pendingIncludes = mutableListOf<PluginInclude>()
val includeErrors = mutableListOf<String>()

fun queuePlugin(id: Any?, spec: Any?) {
    val name = id.toString()
    val row = spec as Map<*, *>
    val dir = row["projectDir"]?.toString()?.trim().orEmpty()
    if (dir.isEmpty()) {
        includeErrors += "plugin module $name has no projectDir"
        return
    }
    pendingIncludes += PluginInclude(name, dir)
}

val channelPlugins = channelBuild["plugins"] as? Map<*, *> ?: emptyMap<Any, Any>()
for ((id, spec) in channelPlugins) queuePlugin(id, spec)
val testPlugins = channelBuild["testPlugins"] as? Map<*, *> ?: emptyMap<Any, Any>()
for ((id, spec) in testPlugins) queuePlugin(id, spec)

for (row in pendingIncludes) {
    try {
        val resolved = resolvePluginProjectDir(row.name, row.dir)
        include(":${row.name}")
        project(":${row.name}").projectDir = resolved
    } catch (err: Throwable) {
        includeErrors += err.message ?: err.toString()
    }
}
check(includeErrors.isEmpty()) {
    "Android plugin projectDir resolution failed (${includeErrors.size}):\n" +
        includeErrors.joinToString("\n") { "  - $it" }
}
