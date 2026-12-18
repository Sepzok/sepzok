package app.sepzok.plugin.compositioninput

import android.Manifest
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.provider.Settings
import android.view.inputmethod.InputMethodManager
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject

object SpeechImeStatus {
    fun componentId(context: Context): String =
        ComponentName(context, PocketDictationIme::class.java).flattenToShortString()

    fun isEnabled(context: Context): Boolean {
        val id = componentId(context)
        val longId = ComponentName(context, PocketDictationIme::class.java).flattenToString()
        val imm = context.getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager
            ?: return false
        return imm.enabledInputMethodList.any { it.id == id || it.id == longId }
    }

    fun isCurrent(context: Context): Boolean {
        val current =
            Settings.Secure.getString(
                context.contentResolver,
                Settings.Secure.DEFAULT_INPUT_METHOD,
            )
                ?.trim()
                .orEmpty()
        if (current.isEmpty()) return false
        val shortId = componentId(context)
        val longId = ComponentName(context, PocketDictationIme::class.java).flattenToString()
        return current == shortId || current == longId
    }

    fun micGranted(context: Context): Boolean =
        ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) ==
            PackageManager.PERMISSION_GRANTED

    fun installedAsrPacks(context: Context): List<String> {
        val raw = imeAsrPacksRaw(context)
        return parseInstalledAsrPackIds(raw)
    }

    /** JVM-testable: bad / empty packs envelopes must not throw. */
    fun parseInstalledAsrPackIds(raw: String): List<String> {
        return try {
            val env = JSONObject(raw)
            if (!env.optBoolean("ok")) return emptyList()
            val arr = env.optJSONObject("body")?.optJSONArray("packs") ?: JSONArray()
            val out = ArrayList<String>(arr.length())
            for (i in 0 until arr.length()) {
                val id = arr.optString(i).trim()
                if (SpeechImePacks.isOnDeviceAsr(id)) out.add(id)
            }
            out
        } catch (_: Throwable) {
            emptyList()
        }
    }

    fun snapshot(context: Context): JSONObject {
        val app = context.applicationContext
        return try {
            val installed = installedAsrPacks(app)
            val packId = SpeechImePacks.pick(installed, SpeechImePrefs.preferredAsrPackId(app)).orEmpty()
            val hasKeyboard = SpeechImeKeyboardStore.hasKeyboard(app)
            val surface =
                if (ImeInputGate.active && hasKeyboard && !ImeInputGate.secret) {
                    "keyboard"
                } else {
                    "setup"
                }
            JSONObject()
                .put("available", true)
                .put("surface", surface)
                .put("enabled", isEnabled(app))
                .put("current", isCurrent(app))
                .put("engineInstalled", imeEngineInstalled(app))
                .put("asrPackId", packId)
                .put("asrReady", packId.isNotEmpty())
                .put("micGranted", micGranted(app))
                .put("presenceLevel", SpeechImePrefs.presenceLevel(app))
                .put("title", SpeechImePrefs.title(app))
                .put("holdLabel", SpeechImePrefs.holdLabel(app))
                .put("readyHint", SpeechImePrefs.readyHint(app))
                .put("claimedAppId", SpeechImeKeyboardStore.claimedAppId(app))
                .put("currentKeyboardAppId", SpeechImeKeyboardStore.currentAppId(app))
                .put("keyboardApps", SpeechImeKeyboardStore.claimsJson(app))
                .put("hasKeyboard", hasKeyboard)
                .put("inputViewActive", ImeInputGate.active)
                .put("secret", ImeInputGate.secret)
                .put("inputType", ImeInputGate.inputType)
                .put("keyboardHeightPx", SpeechImeKeyboardStore.keyboardHeightPx(app))
                .put("secretPad", SpeechImePrefs.secretPad(app))
                .put("keySound", SpeechImePrefs.keySound(app))
                .put("keyHaptics", SpeechImePrefs.keyHaptics(app))
        } catch (_: Throwable) {
            fun flag(block: () -> Boolean): Boolean =
                try {
                    block()
                } catch (_: Throwable) {
                    false
                }
            JSONObject()
                .put("available", true)
                .put("surface", "setup")
                .put("enabled", flag { isEnabled(app) })
                .put("current", flag { isCurrent(app) })
                .put("engineInstalled", false)
                .put("asrPackId", "")
                .put("asrReady", false)
                .put("micGranted", flag { micGranted(app) })
                .put("presenceLevel", 50)
                .put("title", "")
                .put("holdLabel", "")
                .put("readyHint", "")
                .put("claimedAppId", "")
                .put("currentKeyboardAppId", "")
                .put("keyboardApps", JSONArray())
                .put("hasKeyboard", false)
                .put("inputViewActive", ImeInputGate.active)
                .put("secret", ImeInputGate.secret)
                .put("inputType", ImeInputGate.inputType)
                .put("keyboardHeightPx", SpeechImeKeyboardStore.HEIGHT_DEFAULT)
                .put("secretPad", true)
                .put("keySound", true)
                .put("keyHaptics", true)
        }
    }
}
