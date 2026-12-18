package app.sepzok.runtime.bridge

import android.net.Uri
import app.sepzok.runtime.MainActivity
import app.sepzok.runtime.studio.ProjectFsCore
import org.json.JSONObject

/**
 * Body for [PocketBridge.projectFsRpc]. The `@JavascriptInterface` entry stays
 * on [PocketBridge]; this helper owns pick / handle routing only.
 */
internal object BridgeProjectFs {
    fun handle(
        activity: MainActivity,
        method: String,
        bodyJson: String?,
    ): String {
        val body =
            try {
                if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
            } catch (_: Throwable) {
                JSONObject()
            }
        if (method == "pick") {
            val uri =
                activity.pickProjectTreeBlocking()
                    ?: return JSONObject()
                        .put("ok", false)
                        .put("error", "没有选择文件夹")
                        .toString()
            return persistPickedTree(activity, uri)
        }
        return ProjectFsCore.handle(activity, method, body).toString()
    }

    private fun persistPickedTree(activity: MainActivity, uri: Uri): String {
        val doc = androidx.documentfile.provider.DocumentFile.fromTreeUri(activity, uri)
        val label =
            doc?.name?.takeIf { it.isNotBlank() }
                ?: uri.lastPathSegment
                ?: "项目"
        ProjectFsCore.persistTree(activity, uri, label)
        return JSONObject()
            .put("ok", true)
            .put("label", label)
            .toString()
    }
}
