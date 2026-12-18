package app.sepzok.plugin

import org.json.JSONArray
import org.json.JSONObject

/** Host services an absent plugin envelope can ask for. The bridge installs this. */
interface AbsentHost {
    fun requestAlertPermissions()

    fun notificationsEnabled(): Boolean

    fun deleteRelative(path: String)

    /** Installed version. Store packages answer this when the update plugin is absent. */
    fun shellVersion(): JSONObject
}

/**
 * Registers the fallback for every plugin that did not register itself.
 * The envelopes come from each plugin's absent.json.
 */
object AbsentPlugins {
    fun catalog(): JSONObject {
        val base = JSONObject(AbsentCatalog.JSON.trim())
        val extra = ContractExtras.absentJson.trim()
        if (extra.isEmpty()) return base
        val more = JSONObject(extra)
        val keys = more.keys()
        while (keys.hasNext()) {
            val id = keys.next()
            base.put(id, more.get(id))
        }
        return base
    }

    fun register(host: AbsentHost) {
        val specs = catalog()
        val keys = specs.keys()
        while (keys.hasNext()) {
            val id = keys.next()
            if (id in PluginRegistry.ids()) continue
            PluginRegistry.register(FnPlugin(id) { method, body -> respond(id, method, body, host) })
        }
    }

    fun respondFrom(
        specs: JSONObject,
        id: String,
        method: String,
        bodyJson: String?,
        host: AbsentHost,
    ): String {
        val spec = specs.getJSONObject(id)
        return respondSpec(spec, method, bodyJson, host)
    }

    fun respond(id: String, method: String, bodyJson: String?, host: AbsentHost): String {
        val spec = catalog().getJSONObject(id)
        return respondSpec(spec, method, bodyJson, host)
    }

    private fun respondSpec(
        spec: JSONObject,
        method: String,
        bodyJson: String?,
        host: AbsentHost,
    ): String {
        if (spec.has("routes")) {
            val routes = spec.getJSONArray("routes")
            for (index in 0 until routes.length()) {
                val route = routes.getJSONObject(index)
                val prefix = route.getString("prefix")
                if (prefix.isEmpty() || method.startsWith(prefix)) {
                    val stripped = if (prefix.isEmpty()) method else method.removePrefix(prefix)
                    return dispatchBridge(route.getString("bridge"), stripped, bodyJson)
                }
            }
        }
        val methods = spec.optJSONObject("methods")
        val chosen =
            if (methods != null && methods.has(method)) methods.get(method) else spec.get("default")
        return render(chosen, method, bodyJson, host)
    }

    private fun dispatchBridge(bridge: String, method: String, bodyJson: String?): String =
        when (bridge) {
            "ocr" -> OcrBridge.callOrAbsent(method, bodyJson)
            "detect" -> DetectBridge.callOrAbsent(method, bodyJson)
            "decision" -> DecisionBridge.callOrAbsent(method, bodyJson)
            else -> throw IllegalArgumentException("未知缺席桥：$bridge")
        }

    private fun render(node: Any?, method: String, bodyJson: String?, host: AbsentHost): String {
        val obj = node as? JSONObject ?: throw IllegalArgumentException("缺席回执必须是对象")
        val require = obj.optString("@require", "")
        if (require.isNotEmpty()) {
            val body = if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
            if (body.optString(require).isBlank()) {
                return render(obj.get("@missing"), method, bodyJson, host)
            }
        }
        when (obj.optString("@action", "")) {
            "" -> Unit
            "requestAlertPermissions" -> host.requestAlertPermissions()
            "deleteRelative" -> host.deleteRelative(obj.getString("@path"))
            else -> throw IllegalArgumentException("未知缺席动作：${obj.optString("@action")}")
        }
        return renderObject(obj, method, bodyJson, host).toString()
    }

    private fun renderObject(
        node: JSONObject,
        method: String,
        bodyJson: String?,
        host: AbsentHost,
    ): JSONObject {
        val out = JSONObject()
        val keys = node.keys()
        while (keys.hasNext()) {
            val key = keys.next()
            if (key.startsWith("@")) continue
            out.put(key, renderValue(node.get(key), method, bodyJson, host))
        }
        return out
    }

    private fun renderValue(node: Any?, method: String, bodyJson: String?, host: AbsentHost): Any? {
        return when (node) {
            null, JSONObject.NULL -> JSONObject.NULL
            is JSONObject -> {
                if (node.has("@host")) {
                    when (node.getString("@host")) {
                        "notificationsEnabled" -> host.notificationsEnabled()
                        "shellVersion" -> host.shellVersion()
                        else -> throw IllegalArgumentException("未知缺席宿主字段：${node.optString("@host")}")
                    }
                } else {
                    renderObject(node, method, bodyJson, host)
                }
            }
            is JSONArray -> {
                val copy = JSONArray()
                for (index in 0 until node.length()) {
                    copy.put(renderValue(node.get(index), method, bodyJson, host))
                }
                copy
            }
            is String -> node.replace("{{method}}", method)
            else -> node
        }
    }
}
