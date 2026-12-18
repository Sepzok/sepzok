package app.sepzok.runtime.ondevice

import android.content.Context
import app.sepzok.plugin.StorageRuntime
import org.json.JSONObject

/** Host RPC for Settings storage occupancy. methods: inventory */
class OnDeviceStorageCore(appContext: Context) : StorageRuntime {
    private val filesDir = appContext.applicationContext.filesDir

    override fun rpc(method: String, bodyJson: String?): String {
        return try {
            when (method) {
                "inventory" -> ok(OnDeviceStorageInventory.toJson(OnDeviceStorageInventory.listItems(filesDir)))
                else -> err(400, "未知存储方法：$method")
            }
        } catch (e: Throwable) {
            err(500, e.message ?: "存储占用统计异常，请稍后再试")
        }
    }

    private fun ok(body: JSONObject): String =
        JSONObject().put("ok", true).put("status", 200).put("body", body).toString()

    private fun err(status: Int, message: String): String =
        JSONObject()
            .put("ok", false)
            .put("status", status)
            .put("body", JSONObject().put("error", message))
            .toString()
}
