package app.sepzok.plugin

import android.net.Uri
import org.json.JSONObject

/** OCR session calls. A missing call means this build has no OCR plugin. */
object OcrBridge {
    var call: ((String, String?) -> String)? = null
    var onPicked: ((Uri?) -> Unit)? = null
    var requestPick: ((String) -> Unit)? = null
    var emit: ((JSONObject) -> Unit)? = null

    fun callOrAbsent(method: String, bodyJson: String?): String =
        call?.invoke(method, bodyJson) ?: absent("还没有识字引擎", "ocr_native_not_installed")

    fun resetForTests() {
        call = null
        onPicked = null
        requestPick = null
        emit = null
    }
}

/** Face and object session calls. A missing call means this build has no detect plugin. */
object DetectBridge {
    var call: ((String, String?) -> String)? = null
    var onPicked: ((Uri?) -> Unit)? = null
    var requestPick: ((String) -> Unit)? = null
    var emit: ((JSONObject) -> Unit)? = null

    fun callOrAbsent(method: String, bodyJson: String?): String =
        call?.invoke(method, bodyJson) ?: absent("还没有识字引擎", "need_engine")

    fun resetForTests() {
        call = null
        onPicked = null
        requestPick = null
        emit = null
    }
}

/** Decision decision calls. A missing call means this build has no Decision plugin. */
object DecisionBridge {
    var call: ((String, String?) -> String)? = null
    var emit: ((JSONObject) -> Unit)? = null

    fun callOrAbsent(method: String, bodyJson: String?): String =
        call?.invoke(method, bodyJson) ?: absent("还没有识字引擎（决策共用推理库）", "need_engine")

    fun resetForTests() {
        call = null
        emit = null
    }
}

private fun absent(message: String, code: String): String =
    JSONObject()
        .put("ok", false)
        .put("status", 404)
        .put(
            "body",
            JSONObject().put("error", message).put("code", code),
        )
        .toString()
