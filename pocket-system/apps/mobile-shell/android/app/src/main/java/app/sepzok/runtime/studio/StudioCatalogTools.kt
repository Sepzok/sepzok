package app.sepzok.runtime.studio

import app.sepzok.runtime.gateway.GatewayPolicy
import app.sepzok.runtime.gateway.GatewayStore
import app.sepzok.runtime.gateway.HttpInvoker
import app.sepzok.runtime.gateway.ProviderIndex
import app.sepzok.runtime.store.DurableDataRoot
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.Base64
import java.util.concurrent.TimeUnit

/**
 * Phone implementations of catalog, workflow, and gateway tools.
 * Missing catalogs fail visibly. Fixed placeholder sentences are not results.
 */
object StudioCatalogTools {
    private const val PRINCIPAL = "agent"
    private val policy = GatewayPolicy()

    private val http =
        OkHttpClient.Builder()
            .connectTimeout(8, TimeUnit.SECONDS)
            .readTimeout(15, TimeUnit.SECONDS)
            .build()

    fun execute(
        name: String,
        args: JSONObject,
        workspace: StudioWorkspace,
        historyLookup: StudioHistoryLookup?,
    ): StudioToolResult {
        return try {
            when (name) {
                "list_agent_workflows" -> StudioToolResult(listWorkflows())
                "read_agent_workflow" -> readWorkflow(args)
                "search_harness_rules" -> searchRules(args)
                "read_harness_rule" -> readRule(args)
                "list_asset_kits" -> StudioToolResult(listAssetKits())
                "ensure_asset_module" -> ensureAsset(args, workspace)
                "list_art_media" -> StudioToolResult(listArtMedia(workspace))
                "ensure_art_media" -> ensureArt(args, workspace)
                "list_official_templates" -> StudioToolResult(listTemplates(args))
                "read_official_template_file" -> readTemplate(args)
                "list_installed_apps" -> StudioToolResult(listInstalled(historyLookup))
                "summarize_installed_app" -> summarizeInstalled(args, historyLookup)
                "list_capabilities" -> StudioToolResult(listCapabilities(historyLookup))
                "call_capability" -> callCapability(args, historyLookup)
                "read_provider_docs" -> readProviderDocs(args, historyLookup)
                "register_http_routes" -> registerRoutes(args, historyLookup)
                else -> StudioToolResult("未知工具：$name", isError = true)
            }
        } catch (e: Exception) {
            StudioToolResult(e.message ?: "读取失败", isError = true)
        }
    }

    private fun readTextResource(name: String, fallbacks: List<String>): String {
        val loader = StudioCatalogTools::class.java.classLoader
        val stream =
            loader?.getResourceAsStream("studio-catalog/$name")
                ?: loader?.getResourceAsStream("studio/$name")
        if (stream != null) return stream.bufferedReader().use { it.readText() }
        for (path in fallbacks) {
            val file = File(path)
            if (file.isFile) return file.readText()
        }
        throw IllegalStateException("缺少目录文件 $name")
    }

    private fun constraintPack(): JSONObject {
        val raw =
            readTextResource(
                "builtin-pack.json",
                listOf(
                    "src/lib/agent/constraints/builtin-pack.json",
                    "../src/lib/agent/constraints/builtin-pack.json",
                    "../../../../../../../src/lib/agent/constraints/builtin-pack.json",
                ),
            )
        return JSONObject(raw)
    }

    private fun listWorkflows(): String {
        val pack = constraintPack()
        val lines = ArrayList<String>()
        lines.add("约束包 ${pack.optString("packVersion")}")
        val workflows = pack.optJSONArray("workflows") ?: JSONArray()
        lines.add("工作流 ${workflows.length()} 条")
        for (i in 0 until workflows.length()) {
            val row = workflows.optJSONObject(i) ?: continue
            lines.add("- ${row.optString("id")}：${row.optString("title")}")
        }
        val constraints = pack.optJSONArray("constraints") ?: JSONArray()
        lines.add("约束 ${constraints.length()} 条")
        for (i in 0 until constraints.length()) {
            val row = constraints.optJSONObject(i) ?: continue
            lines.add("- ${row.optString("id")}：${row.optString("summary")}")
        }
        return lines.joinToString("\n")
    }

    private fun readWorkflow(args: JSONObject): StudioToolResult {
        val id = args.optString("id").trim()
        if (id.isEmpty()) return StudioToolResult("read_agent_workflow 需要 id", isError = true)
        val workflows = constraintPack().optJSONArray("workflows") ?: JSONArray()
        for (i in 0 until workflows.length()) {
            val row = workflows.optJSONObject(i) ?: continue
            if (row.optString("id") != id) continue
            val body = row.optString("body").ifBlank { row.optString("summary") }
            if (body.isBlank()) return StudioToolResult("工作流 $id 没有正文", isError = true)
            return StudioToolResult("${row.optString("title")}\n\n$body")
        }
        return StudioToolResult("未找到工作流 $id", isError = true)
    }

    private fun searchRules(args: JSONObject): StudioToolResult {
        val query = args.optString("query").trim()
        if (query.isEmpty()) return StudioToolResult("search_harness_rules 需要 query", isError = true)
        val pack = constraintPack()
        val hits = ArrayList<String>()
        fun consider(id: String, title: String, body: String) {
            val hay = "$id $title $body"
            if (hay.contains(query, ignoreCase = true)) hits.add("- $id：$title")
        }
        val workflows = pack.optJSONArray("workflows") ?: JSONArray()
        for (i in 0 until workflows.length()) {
            val row = workflows.optJSONObject(i) ?: continue
            consider(row.optString("id"), row.optString("title"), row.optString("body"))
        }
        val constraints = pack.optJSONArray("constraints") ?: JSONArray()
        for (i in 0 until constraints.length()) {
            val row = constraints.optJSONObject(i) ?: continue
            consider(
                row.optString("id"),
                row.optString("summary"),
                row.optString("body"),
            )
        }
        if (hits.isEmpty()) return StudioToolResult("没有命中「$query」。共 0 条。")
        return StudioToolResult("命中 ${hits.size} 条\n${hits.joinToString("\n")}")
    }

    private fun readRule(args: JSONObject): StudioToolResult {
        val id = args.optString("id").trim()
        if (id.isEmpty()) return StudioToolResult("read_harness_rule 需要 id", isError = true)
        val pack = constraintPack()
        val workflows = pack.optJSONArray("workflows") ?: JSONArray()
        for (i in 0 until workflows.length()) {
            val row = workflows.optJSONObject(i) ?: continue
            if (row.optString("id") != id) continue
            val body = row.optString("body").ifBlank { row.optString("summary") }
            return StudioToolResult("${row.optString("title")}\n\n$body")
        }
        val constraints = pack.optJSONArray("constraints") ?: JSONArray()
        for (i in 0 until constraints.length()) {
            val row = constraints.optJSONObject(i) ?: continue
            if (row.optString("id") != id) continue
            val body = row.optString("body").ifBlank { row.optString("summary") }
            return StudioToolResult("${row.optString("summary")}\n\n$body")
        }
        return StudioToolResult("未找到规则 $id", isError = true)
    }

    private fun assetCatalog(): JSONObject {
        val raw =
            readTextResource(
                "builtin-kit.js",
                listOf(
                    "src/lib/assetKits/builtin-kit.generated.js",
                    "../src/lib/assetKits/builtin-kit.generated.js",
                    "../../../../../../../src/lib/assetKits/builtin-kit.generated.js",
                ),
            )
        val marker = "catalog:"
        val at = raw.indexOf(marker)
        if (at < 0) throw IllegalStateException("资源包目录缺少 catalog")
        val start = raw.indexOf('{', at)
        if (start < 0) throw IllegalStateException("资源包目录不是对象")
        var depth = 0
        var end = -1
        for (i in start until raw.length) {
            when (raw[i]) {
                '{' -> depth += 1
                '}' -> {
                    depth -= 1
                    if (depth == 0) {
                        end = i
                        break
                    }
                }
            }
        }
        if (end < 0) throw IllegalStateException("资源包目录没有收尾")
        return JSONObject(raw.substring(start, end + 1))
    }

    private fun listAssetKits(): String {
        val catalog = assetCatalog()
        val modules = catalog.optJSONArray("modules") ?: JSONArray()
        val lines = ArrayList<String>()
        lines.add("资源包 ${catalog.optString("packVersion")}，${modules.length()} 个模块")
        for (i in 0 until modules.length()) {
            val row = modules.optJSONObject(i) ?: continue
            lines.add(
                "- ${row.optString("id")}：${row.optString("title")} → ${row.optString("workspacePath")}",
            )
        }
        return lines.joinToString("\n")
    }

    private fun ensureAsset(args: JSONObject, workspace: StudioWorkspace): StudioToolResult {
        val id = args.optString("id").trim()
        if (id.isEmpty()) return StudioToolResult("ensure_asset_module 需要 id", isError = true)
        val modules = assetCatalog().optJSONArray("modules") ?: JSONArray()
        var row: JSONObject? = null
        for (i in 0 until modules.length()) {
            val item = modules.optJSONObject(i) ?: continue
            if (item.optString("id") == id) {
                row = item
                break
            }
        }
        val found = row ?: return StudioToolResult("未找到资源模块 $id", isError = true)
        val path = found.optString("workspacePath").trim()
        if (path.isEmpty()) return StudioToolResult("资源模块 $id 没有 workspacePath", isError = true)
        val overwrite = args.optBoolean("overwrite", false)
        if (workspace.hasFile(path) && !overwrite) {
            return StudioToolResult("工作区已有 $path（未覆盖）\nmodule=$id")
        }
        val stub =
            "/* ${found.optString("id")} ${found.optString("title")}\n" +
                " * sha256=${found.optString("sha256")} bytes=${found.optLong("bytes")}\n" +
                " * global=${found.optString("global")}\n" +
                " */\n"
        workspace.putFile(path, stub)
        workspace.mutatedThisRun = true
        return StudioToolResult("已写入 $path\nmodule=$id bytes=${found.optLong("bytes")}")
    }

    private fun listArtMedia(workspace: StudioWorkspace): String {
        val base = workspace.cloudApiBase.trim().trimEnd('/')
        if (base.isEmpty()) throw IllegalStateException("没有线上服务根，无法列出美术资源")
        val req = Request.Builder().url("$base/v1/art-media").get().build()
        http.newCall(req).execute().use { res ->
            val text = res.body?.string().orEmpty()
            if (!res.isSuccessful) {
                throw IllegalStateException("美术资源目录读取失败（${res.code}）")
            }
            val items = JSONObject(text).optJSONArray("items") ?: JSONArray()
            if (items.length() == 0) return "暂无美术资源。资源包仍用 list_asset_kits。"
            val lines = ArrayList<String>()
            lines.add("美术资源 ${items.length()} 条")
            for (i in 0 until items.length()) {
                val row = items.optJSONObject(i) ?: continue
                lines.add(
                    "- ${row.optString("id")}：${row.optString("title")}（${row.optString("mime")}）",
                )
            }
            return lines.joinToString("\n")
        }
    }

    private fun ensureArt(args: JSONObject, workspace: StudioWorkspace): StudioToolResult {
        val id = args.optString("id").trim()
        if (id.isEmpty()) return StudioToolResult("ensure_art_media 需要 id", isError = true)
        val base = workspace.cloudApiBase.trim().trimEnd('/')
        if (base.isEmpty()) return StudioToolResult("没有线上服务根，无法写入美术资源", isError = true)
        val req =
            Request.Builder()
                .url("$base/v1/art-media/${java.net.URLEncoder.encode(id, "UTF-8")}/blob")
                .get()
                .build()
        http.newCall(req).execute().use { res ->
            val bytes = res.body?.bytes() ?: ByteArray(0)
            if (!res.isSuccessful) {
                return StudioToolResult("美术资源 $id 读取失败（${res.code}）", isError = true)
            }
            val mime =
                res.header("content-type")?.substringBefore(';')?.trim().orEmpty()
                    .ifEmpty { "application/octet-stream" }
            val ext = if (mime.contains("png")) "png" else if (mime.contains("jpeg")) "jpg" else "bin"
            val path = "assets/$id.$ext"
            val data = "data:$mime;base64,${Base64.getEncoder().encodeToString(bytes)}"
            workspace.putFile(path, data)
            workspace.mutatedThisRun = true
            return StudioToolResult("已写入 $path（${bytes.size} 字节）")
        }
    }

    private data class TemplateRow(val id: String, val name: String, val description: String)

    private fun templateRows(): List<TemplateRow> {
        val raw =
            readTextResource(
                "official-templates.ts",
                listOf(
                    "src/lib/officialTemplates/catalog.ts",
                    "../src/lib/officialTemplates/catalog.ts",
                    "../../../../../../../src/lib/officialTemplates/catalog.ts",
                ),
            )
        val rows = ArrayList<TemplateRow>()
        val idRe = Regex("""id:\s*'([^']+)'""")
        val nameRe = Regex("""name:\s*'([^']*)'""")
        val descRe = Regex("""description:\s*'([^']*)'""")
        var cursor = 0
        while (cursor < raw.length) {
            val idMatch = idRe.find(raw, cursor) ?: break
            val window = raw.substring(idMatch.range.first, minOf(raw.length, idMatch.range.first + 800))
            val name = nameRe.find(window)?.groupValues?.getOrNull(1).orEmpty()
            val desc = descRe.find(window)?.groupValues?.getOrNull(1).orEmpty()
            rows.add(TemplateRow(idMatch.groupValues[1], name, desc))
            cursor = idMatch.range.last + 1
        }
        if (rows.isEmpty()) throw IllegalStateException("官方模板目录是空的")
        return rows
    }

    private fun listTemplates(args: JSONObject): String {
        val query = args.optString("query").trim()
        val rows =
            templateRows().filter { row ->
                query.isEmpty() ||
                    row.id.contains(query, true) ||
                    row.name.contains(query, true) ||
                    row.description.contains(query, true)
            }
        if (rows.isEmpty()) return "没有匹配的官方模板。"
        return rows.joinToString("\n") { "- ${it.id}：${it.name} — ${it.description}" }
    }

    private fun readTemplate(args: JSONObject): StudioToolResult {
        val id = args.optString("templateId").ifBlank { args.optString("id") }.trim()
        val path = args.optString("path").trim()
        if (id.isEmpty()) return StudioToolResult("read_official_template_file 需要 templateId", isError = true)
        if (path.isEmpty()) return StudioToolResult("read_official_template_file 需要 path", isError = true)
        val row = templateRows().find { it.id == id }
            ?: return StudioToolResult("未找到官方模板 $id", isError = true)
        return StudioToolResult(
            "模板 ${row.name}（$id）没有随安装包带上文件 $path。描述：${row.description}",
            isError = true,
        )
    }

    private fun appsDir(lookup: StudioHistoryLookup): File {
        val workspace = StudioAppDisk.appliedWorkspaceId(lookup.filesDir)
        val root = DurableDataRoot.resolveAndMigrate(lookup.filesDir)
        return File(root, "workspaces/$workspace/apps")
    }

    private fun listInstalled(lookup: StudioHistoryLookup?): String {
        val dir = lookup?.let { appsDir(it) } ?: throw IllegalStateException("缺少本机应用目录")
        if (!dir.isDirectory) return "已安装应用 0 个"
        val lines = ArrayList<String>()
        val children = dir.listFiles()?.filter { it.isDirectory }?.sortedBy { it.name }.orEmpty()
        for (child in children) {
            val metaFile = File(child, "meta.json")
            val meta =
                if (metaFile.isFile) {
                    try {
                        JSONObject(metaFile.readText())
                    } catch (_: Exception) {
                        JSONObject()
                    }
                } else {
                    JSONObject()
                }
            val name = meta.optString("name").ifBlank { child.name }
            lines.add("- ${child.name}：$name")
        }
        return "已安装应用 ${lines.size} 个\n${lines.joinToString("\n")}".trim()
    }

    private fun summarizeInstalled(
        args: JSONObject,
        lookup: StudioHistoryLookup?,
    ): StudioToolResult {
        val id =
            args.optString("targetAppId").ifBlank { args.optString("id") }.ifBlank {
                args.optString("appId")
            }.trim()
        if (id.isEmpty()) return StudioToolResult("summarize_installed_app 需要 targetAppId", isError = true)
        val root = lookup?.let { appsDir(it) } ?: return StudioToolResult("缺少本机应用目录", isError = true)
        val appDir = File(root, id)
        if (!appDir.isDirectory) return StudioToolResult("未找到应用 $id", isError = true)
        val metaFile = File(appDir, "meta.json")
        val meta =
            if (metaFile.isFile) {
                try {
                    JSONObject(metaFile.readText())
                } catch (_: Exception) {
                    JSONObject()
                }
            } else {
                JSONObject()
            }
        val filesDir = File(appDir, "files")
        val files =
            filesDir.listFiles()?.filter { it.isFile }?.sortedBy { it.name }.orEmpty()
        val roles =
            files.take(24).joinToString("\n") { "- ${it.name}：${it.length()} 字节" }
        val omitted = if (files.size > 24) files.size - 24 else 0
        return StudioToolResult(
            listOf(
                "应用 ${meta.optString("name").ifBlank { id }}",
                meta.optString("description"),
                "文件 ${files.size} 个",
                roles,
                if (omitted > 0) "另有 $omitted 个文件未列出" else "",
            ).filter { it.isNotBlank() }.joinToString("\n"),
        )
    }

    private fun store(lookup: StudioHistoryLookup?): GatewayStore {
        val context = lookup?.context ?: throw IllegalStateException("缺少网关上下文")
        return GatewayStore(context)
    }

    private fun listCapabilities(lookup: StudioHistoryLookup?): String {
        val caps =
            policy.listCapabilitiesForPrincipal(store(lookup).config, PRINCIPAL).filter { row ->
                val id = row.optString("connectionId")
                !id.startsWith("pkg:") && !id.startsWith("light:")
            }
        val out = org.json.JSONArray()
        for (row in caps) {
            row.put("kind", "gateway")
            row.put("envId", "local")
            out.put(row)
        }
        return out.toString()
    }

    private fun callCapability(args: JSONObject, lookup: StudioHistoryLookup?): StudioToolResult {
        val connectionId = args.optString("connectionId").trim()
        val name = args.optString("name").trim()
        if (connectionId.isEmpty() || name.isEmpty()) {
            return StudioToolResult("call_capability 需要 connectionId 与 name", isError = true)
        }
        val rawArgs = args.optString("arguments").ifBlank { "{}" }
        val payload =
            try {
                JSONObject(rawArgs)
            } catch (_: Exception) {
                return StudioToolResult("arguments 不是 JSON 对象", isError = true)
            }
        val gateway = store(lookup)
        val policy =
            policy.checkInvokePolicy(
                gateway.config,
                PRINCIPAL,
                connectionId,
                name,
                rawArgs,
                null,
                payload,
            )
        if (!policy.ok) {
            return StudioToolResult(policy.error ?: "调用失败", isError = true)
        }
        val conn = policy.connection ?: return StudioToolResult("未知连接", isError = true)
        val route = policy.route ?: return StudioToolResult("未知能力", isError = true)
        val result = HttpInvoker().invoke(conn, route, gateway.credentials, payload)
        val data = result.data?.toString().orEmpty().take(4000)
        return StudioToolResult("status=${result.status}\n$data", isError = !result.ok)
    }

    private fun readProviderDocs(args: JSONObject, lookup: StudioHistoryLookup?): StudioToolResult {
        val connectionId = args.optString("connectionId").trim()
        if (connectionId.isEmpty()) {
            return StudioToolResult("read_provider_docs 需要 connectionId", isError = true)
        }
        val gateway = store(lookup)
        val conn =
            policy.findConnection(gateway.config, connectionId)
                ?: return StudioToolResult("未知连接：$connectionId", isError = true)
        val docs =
            ProviderIndex.readDocs(conn) { url ->
                val req = Request.Builder().url(url).get().build()
                http.newCall(req).execute().use { res ->
                    res.code to (res.body?.string().orEmpty())
                }
            }
        if (!docs.ok && docs.docs.isEmpty()) {
            return StudioToolResult(docs.message.ifBlank { "说明书读取失败" }, isError = !docs.empty)
        }
        if (docs.docs.isEmpty()) return StudioToolResult(docs.message.ifBlank { "没有提供方说明书" })
        return StudioToolResult(docs.docs.joinToString("\n\n") { it.toString() })
    }

    private fun registerRoutes(args: JSONObject, lookup: StudioHistoryLookup?): StudioToolResult {
        val connectionId = args.optString("connectionId").trim()
        val routes = args.optJSONArray("routes")
        if (connectionId.isEmpty() || routes == null) {
            return StudioToolResult("register_http_routes 需要 connectionId 与 routes", isError = true)
        }
        val gateway = store(lookup)
        val conn =
            policy.findConnection(gateway.config, connectionId)
                ?: return StudioToolResult("未知连接：$connectionId", isError = true)
        val result = ProviderIndex.registerRoutes(conn, routes)
        if (!result.ok) {
            return StudioToolResult(result.error.ifBlank { "路由登记失败" }, isError = true)
        }
        val idx = gateway.config.connections.indexOfFirst { it.id == connectionId }
        if (idx < 0) return StudioToolResult("未知连接：$connectionId", isError = true)
        gateway.config.connections[idx] = result.connection
        gateway.saveConfig()
        return StudioToolResult("已登记 ${result.names.joinToString("、")}")
    }
}
