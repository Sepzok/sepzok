package app.sepzok.plugin.compositioninput

import android.content.Context
import android.content.Intent
import android.provider.Settings
import android.view.inputmethod.InputMethodManager
import app.sepzok.plugin.ImeBridge
import org.json.JSONObject

object SpeechImeHost {
    fun rpc(context: Context, method: String, bodyJson: String?): String {
        val body =
            if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
        return when (method) {
            "status" -> ok(SpeechImeStatus.snapshot(context))
            "openSettings" -> {
                context.startActivity(
                    Intent(Settings.ACTION_INPUT_METHOD_SETTINGS)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                )
                ok(JSONObject().put("opened", true))
            }
            "showPicker" -> {
                if (ImeBridge.inputViewActive && SpeechImeStatus.isCurrent(context)) {
                    SpeechImeKeyboardStore.cycleCurrent(context)
                    return ok(SpeechImeStatus.snapshot(context))
                }
                val imm =
                    context.getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager
                        ?: return err(500, "无法打开输入法选择")
                imm.showInputMethodPicker()
                ok(JSONObject().put("opened", true))
            }
            "syncPrefs" -> {
                if (body.has("asrPackId")) {
                    SpeechImePrefs.savePreferredAsrPackId(
                        context,
                        body.optString("asrPackId", ""),
                    )
                }
                if (body.has("presenceLevel")) {
                    SpeechImePrefs.savePresenceLevel(
                        context,
                        body.optInt("presenceLevel", 50),
                    )
                }
                if (body.has("secretPad")) {
                    SpeechImePrefs.saveSecretPad(context, body.optBoolean("secretPad", true))
                }
                if (body.has("keySound")) {
                    SpeechImePrefs.saveKeySound(context, body.optBoolean("keySound", true))
                }
                if (body.has("keyHaptics")) {
                    SpeechImePrefs.saveKeyHaptics(context, body.optBoolean("keyHaptics", true))
                }
                ok(SpeechImeStatus.snapshot(context))
            }
            "applyProfile" -> {
                if (body.has("title")) {
                    SpeechImePrefs.saveTitle(context, body.optString("title", ""))
                }
                if (body.has("holdLabel")) {
                    SpeechImePrefs.saveHoldLabel(context, body.optString("holdLabel", ""))
                }
                if (body.has("readyHint")) {
                    SpeechImePrefs.saveReadyHint(context, body.optString("readyHint", ""))
                }
                if (body.has("asrPackId")) {
                    SpeechImePrefs.savePreferredAsrPackId(
                        context,
                        body.optString("asrPackId", ""),
                    )
                }
                if (body.has("presenceLevel")) {
                    SpeechImePrefs.savePresenceLevel(
                        context,
                        body.optInt("presenceLevel", 50),
                    )
                }
                ok(SpeechImeStatus.snapshot(context))
            }
            "clearProfile" -> {
                SpeechImePrefs.clearProfile(context)
                ok(SpeechImeStatus.snapshot(context))
            }
            "claim" -> {
                val appId = body.optString("appId", "").trim()
                val html = body.optString("documentHtml", "")
                if (appId.isEmpty() || html.isBlank()) {
                    return err(400, "claim 需要 appId 和 documentHtml", "ime_claim_invalid")
                }
                try {
                    SpeechImeKeyboardStore.claim(context, appId, html)
                } catch (e: IllegalArgumentException) {
                    return err(400, e.message ?: "无法保存输入法页面", "ime_claim_invalid")
                }
                promptSystemImeIfNeeded(context)
                ok(SpeechImeStatus.snapshot(context))
            }
            "unclaim" -> {
                SpeechImeKeyboardStore.unclaim(context, body.optString("appId", ""))
                ok(SpeechImeStatus.snapshot(context))
            }
            "setCurrent" -> {
                val appId = body.optString("appId", "").trim()
                if (!SpeechImeKeyboardStore.setCurrentAppId(context, appId)) {
                    return err(400, "没有这个键盘应用", "ime_no_such_app")
                }
                ok(SpeechImeStatus.snapshot(context))
            }
            "field" ->
                ok(
                    JSONObject()
                        .put("secret", ImeInputGate.secret)
                        .put("inputType", ImeInputGate.inputType)
                        .put("active", ImeInputGate.active),
                )
            "commit" -> {
                if (ImeInputGate.secret) {
                    return err(403, "密码框不开放给轻应用", "ime_secret")
                }
                if (!ImeInputGate.active) {
                    return err(409, "现在没有打开的输入框", "ime_not_showing")
                }
                val text = sanitizeCommit(body.optString("text", ""))
                if (text.isEmpty()) {
                    return err(400, "没有可写入的文字", "ime_empty_commit")
                }
                if (!ImeInputGate.commitText(text)) {
                    return err(500, "写入失败，请再试", "ime_commit_failed")
                }
                ok(JSONObject().put("committed", true).put("length", text.length))
            }
            "deleteBackward" -> {
                if (ImeInputGate.secret) {
                    return err(403, "密码框不开放给轻应用", "ime_secret")
                }
                if (!ImeInputGate.active) {
                    return err(409, "现在没有打开的输入框", "ime_not_showing")
                }
                val n = body.optInt("count", 1)
                if (!ImeInputGate.deleteBackward(n)) {
                    return err(500, "删除失败，请再试", "ime_delete_failed")
                }
                ok(JSONObject().put("deleted", true))
            }
            "setHeight" -> {
                val px = body.optInt("px", SpeechImeKeyboardStore.HEIGHT_DEFAULT)
                SpeechImeKeyboardStore.saveHeightPx(context, px)
                ok(SpeechImeStatus.snapshot(context))
            }
            "surrounding" -> {
                refuseSecretOrIdle()?.let { return it }
                val around =
                    ImeInputGate.surrounding(
                        body.optInt("before", 64),
                        body.optInt("after", 64),
                    ) ?: return err(500, "读不到当前文字", "ime_surrounding_failed")
                ok(
                    JSONObject()
                        .put("before", around.before)
                        .put("after", around.after)
                        .put("selected", around.selected),
                )
            }
            "setComposing" -> {
                refuseSecretOrIdle()?.let { return it }
                val text = sanitizeCommit(body.optString("text", ""))
                if (text.isEmpty()) {
                    return err(400, "没有可组的字", "ime_empty_compose")
                }
                val cursor = body.optInt("cursor", 1)
                if (!ImeInputGate.setComposingText(text, cursor)) {
                    return err(500, "组字失败，请再试", "ime_compose_failed")
                }
                ok(JSONObject().put("composing", true).put("length", text.length))
            }
            "finishComposing" -> {
                refuseSecretOrIdle()?.let { return it }
                if (!ImeInputGate.finishComposing()) {
                    return err(500, "结束组字失败，请再试", "ime_finish_failed")
                }
                ok(JSONObject().put("finished", true))
            }
            "pinyinType" -> {
                refuseSecretOrIdle()?.let { return it }
                val letter = body.optString("letter", body.optString("text", ""))
                val step =
                    ImePinyinGate.session(context).type(letter)
                        ?: return err(400, "请输入拼音字母", "ime_pinyin_letter")
                if (!ImePinyinGate.apply(step)) {
                    return err(500, "组字失败，请再试", "ime_pinyin_failed")
                }
                ok(ImePinyinGate.body(step))
            }
            "pinyinDelete" -> {
                refuseSecretOrIdle()?.let { return it }
                val step = ImePinyinGate.session(context).delete()
                if (!ImePinyinGate.apply(step)) {
                    return err(500, "删除失败，请再试", "ime_pinyin_failed")
                }
                ok(ImePinyinGate.body(step))
            }
            "pinyinPick" -> {
                refuseSecretOrIdle()?.let { return it }
                val step = ImePinyinGate.session(context).pick(body.optInt("index", 0))
                if (!ImePinyinGate.apply(step)) {
                    return err(500, "上屏失败，请再试", "ime_pinyin_failed")
                }
                ok(ImePinyinGate.body(step))
            }
            "pinyinFinish" -> {
                refuseSecretOrIdle()?.let { return it }
                val step = ImePinyinGate.session(context).finish()
                if (!ImePinyinGate.apply(step)) {
                    return err(500, "上屏失败，请再试", "ime_pinyin_failed")
                }
                ok(ImePinyinGate.body(step))
            }
            "pinyinClear" -> {
                refuseSecretOrIdle()?.let { return it }
                val step = ImePinyinGate.session(context).clear()
                if (!ImePinyinGate.apply(step)) {
                    return err(500, "清除组字失败，请再试", "ime_pinyin_failed")
                }
                ok(ImePinyinGate.body(step))
            }
            "pinyinState" -> {
                refuseSecretOrIdle()?.let { return it }
                ok(ImePinyinGate.body(ImePinyinGate.session(context).snap(updateCompose = false)))
            }
            "sendKey" -> {
                if (!ImeInputGate.active) {
                    return err(409, "现在没有打开的输入框", "ime_not_showing")
                }
                val code = ImeInputGate.resolveKeyCode(body.opt("code") ?: body.opt("keyCode"))
                if (code <= 0) {
                    return err(400, "未知按键", "ime_unknown_key")
                }
                if (ImeInputGate.secret && code != ImeInputGate.resolveKeyCode("BACK")) {
                    return err(403, "密码框不开放给轻应用", "ime_secret")
                }
                val action = body.optString("action", "press").trim().lowercase()
                if (!ImeInputGate.sendKey(code, action)) {
                    return err(500, "按键失败，请再试", "ime_key_failed")
                }
                ok(JSONObject().put("sent", true).put("code", code))
            }
            else -> err(400, "未知输入法方法：$method", "unknown_method")
        }
    }

    /** Claim only registers the app. If Sepzok is not the system IME, open the picker. */
    private fun promptSystemImeIfNeeded(context: Context) {
        if (!SpeechImeStatus.isEnabled(context)) {
            context.startActivity(
                Intent(Settings.ACTION_INPUT_METHOD_SETTINGS)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            )
            return
        }
        if (SpeechImeStatus.isCurrent(context)) return
        val imm =
            context.getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager
                ?: return
        imm.showInputMethodPicker()
    }

    private fun refuseSecretOrIdle(): String? {
        if (ImeInputGate.secret) return err(403, "密码框不开放给轻应用", "ime_secret")
        if (!ImeInputGate.active) return err(409, "现在没有打开的输入框", "ime_not_showing")
        return null
    }

    private fun sanitizeCommit(raw: String): String =
        raw.replace(Regex("[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F]"), "")
            .take(2_000)

    private fun ok(body: JSONObject): String =
        JSONObject().put("ok", true).put("status", 200).put("body", body).toString()

    private fun err(status: Int, message: String, code: String? = null): String {
        val body = JSONObject().put("error", message)
        if (!code.isNullOrBlank()) body.put("code", code)
        return JSONObject()
            .put("ok", false)
            .put("status", status)
            .put("body", body)
            .toString()
    }
}